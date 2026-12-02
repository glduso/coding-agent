import { fork } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionManager } from "../../src/core/session-manager.ts";
import { TaskPlanController } from "../../src/core/task-plan.ts";
import { createTaskRuntimeExtension } from "../../src/extensions/task-runtime/index.ts";
import type { IntentClassifier } from "../../src/extensions/task-runtime/intent.ts";
import { createHarness, createTestUiContext, type Harness } from "./harness.ts";

describe("plan-and-execute task runtime", () => {
	const harnesses: Harness[] = [];
	const directories: string[] = [];
	afterEach(() => {
		for (const harness of harnesses.splice(0)) harness.cleanup();
		for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true });
	});
	async function create(
		manager?: SessionManager,
		classifier: IntentClassifier = async ({ task }) => ({
			kind: task && task.phase !== "completed" && task.phase !== "cancelled" ? "continue_task" : "change",
			clear: true,
			reason: "Explicit coding request in this execution fixture",
		}),
	) {
		const cwd = mkdtempSync(join(tmpdir(), "pi-task-flow-"));
		directories.push(cwd);
		manager ??= SessionManager.create(cwd, cwd);
		const harness = await createHarness({
			sessionManager: manager,
			extensionFactories: [createTaskRuntimeExtension(manager, { classifyIntent: classifier })],
		});
		harnesses.push(harness);
		await harness.session.bindExtensions({
			mode: "tui",
			uiContext: createTestUiContext({ confirm: async () => true }),
		});
		return { harness, manager, controller: new TaskPlanController(manager), cwd: manager.getCwd() };
	}
	const plan = {
		title: "Fix bug",
		checks: [
			{ id: "regression", title: "Regression", executable: process.execPath, args: ["-e", "process.exit(0)"] },
		],
		items: [
			{
				title: "Fix implementation",
				doneWhen: "The source contains the requested content; final regression validation follows",
			},
		],
	};

	it("blocks writes and shell tools before approval and persists the structured plan", async () => {
		const { harness, cwd, controller } = await create();
		const target = join(cwd, "a.txt");
		harness.setResponses([
			fauxAssistantMessage([
				fauxToolCall("write", { path: target, content: "bad" }, { id: "denied" }),
				fauxToolCall("bash", { command: "echo bad" }, { id: "shell" }),
			]),
			fauxAssistantMessage([fauxToolCall("submit_plan", plan, { id: "plan" })]),
			fauxAssistantMessage("Please approve plan version 1."),
		]);
		await harness.session.prompt("fix bug");
		expect(existsSync(target)).toBe(false);
		expect(controller.state?.phase).toBe("awaiting_approval");
		expect(controller.state?.approvedRevision).toBeUndefined();
		expect(
			harness.session.messages.filter((message) => message.role === "toolResult" && message.isError),
		).toHaveLength(2);
	});

	it("executes an approved plan through native files, a real check, and an evidence-backed finish", async () => {
		const { harness, cwd, controller, manager } = await create();
		const target = join(cwd, "a.txt");
		const check = {
			...plan.checks[0],
			args: ["-e", "if(require('fs').readFileSync(process.argv[1],'utf8')!=='fixed')process.exit(1)", target],
		};
		const existingCheck = {
			id: "existing",
			title: "File remains readable",
			executable: process.execPath,
			args: ["-e", "require('fs').accessSync(process.argv[1])", target],
		};
		const checkedPlan = { ...plan, checks: [check, existingCheck] };
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("submit_plan", checkedPlan, { id: "plan" })]),
			fauxAssistantMessage("Awaiting approval."),
		]);
		await harness.session.prompt("fix bug");
		controller.approve(1);
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("start_plan_item", { index: 0 }, { id: "start" })]),
			fauxAssistantMessage([fauxToolCall("write", { path: target, content: "fixed" }, { id: "write" })]),
			fauxAssistantMessage([
				fauxToolCall(
					"complete_plan_item",
					{ index: 0, evidence: ["write"], assessment: "Source written; final regression check follows." },
					{ id: "complete" },
				),
			]),
			fauxAssistantMessage([
				fauxToolCall(
					"run_check",
					{
						executable: process.execPath,
						args: check.args,
						checkId: check.id,
					},
					{ id: "check" },
				),
			]),
			fauxAssistantMessage([
				fauxToolCall(
					"run_check",
					{ executable: existingCheck.executable, args: existingCheck.args, checkId: existingCheck.id },
					{ id: "existing-check" },
				),
			]),
			fauxAssistantMessage([
				fauxToolCall(
					"finish_task",
					{ summary: "Fixed implementation; regression check passed." },
					{ id: "finish" },
				),
			]),
			fauxAssistantMessage("Fixed and verified."),
		]);
		await harness.session.prompt("execute approved plan");
		expect(controller.state?.phase).toBe("completed");
		expect(readFileSync(target, "utf8")).toBe("fixed");
		expect(controller.state?.items[0].evidence).toEqual(["write"]);
		expect(controller.state?.items[0].assessment).toBe("Source written; final regression check follows.");
		manager.flush();
		const reopened = SessionManager.open(manager.getSessionFile()!);
		expect(new TaskPlanController(reopened).state?.items[0].assessment).toBe(
			"Source written; final regression check follows.",
		);
		reopened.close();
		expect(controller.state?.check?.passed).toBe(true);
		expect(controller.state?.checks.map((check) => check.result?.passed)).toEqual([true, true]);
		expect(harness.session.messages.filter((message) => message.role === "toolResult" && message.isError)).toEqual(
			[],
		);
	});

	// Regression: Seaborn-3069 could not revise its plan after final verification failed.
	it("replans from verification, persists revoked approval, and resumes only after the new version is approved", async () => {
		const { harness, cwd, controller, manager } = await create();
		const target = join(cwd, "replanned.txt");
		const revisedCheck = {
			...plan.checks[0],
			args: ["-e", "if(require('fs').readFileSync(process.argv[1],'utf8')!=='fixed')process.exit(1)", target],
		};
		const revisedPlan = { ...plan, title: "Fix remaining verification failure", checks: [revisedCheck] };
		const failedCheck = { ...plan.checks[0], args: ["-e", "process.exit(1)"] };
		controller.create("fix");
		controller.submit({ ...plan, checks: [failedCheck] });
		controller.approve(1);
		controller.startItem(0);
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("write", { path: target, content: "first attempt" }, { id: "old-write" })]),
			fauxAssistantMessage([
				fauxToolCall("complete_plan_item", {
					index: 0,
					evidence: ["old-write"],
					assessment: "First attempt written",
				}),
			]),
			fauxAssistantMessage([
				fauxToolCall(
					"run_check",
					{ executable: failedCheck.executable, args: failedCheck.args, checkId: failedCheck.id },
					{ id: "failed-check" },
				),
			]),
			fauxAssistantMessage([fauxToolCall("submit_plan", revisedPlan, { id: "replan" })]),
			fauxAssistantMessage([fauxToolCall("write", { path: target, content: "unapproved" }, { id: "denied-write" })]),
			fauxAssistantMessage([
				fauxToolCall(
					"run_check",
					{ executable: revisedCheck.executable, args: revisedCheck.args, checkId: revisedCheck.id },
					{ id: "denied-check" },
				),
			]),
			fauxAssistantMessage([
				fauxToolCall("finish_task", { summary: "Must not finish without new approval" }, { id: "denied-finish" }),
			]),
			fauxAssistantMessage("Review plan version 2."),
		]);
		await harness.session.prompt("continue");
		expect(controller.state).toMatchObject({
			phase: "awaiting_approval",
			revision: 2,
			approvedRevision: undefined,
			items: [{ status: "pending", evidence: [] }],
			check: undefined,
			checks: [revisedCheck],
		});
		expect(controller.state?.checks[0].result).toBeUndefined();
		expect(readFileSync(target, "utf8")).toBe("first attempt");
		for (const id of ["denied-write", "denied-check", "denied-finish"])
			expect(harness.session.messages).toContainEqual(
				expect.objectContaining({ role: "toolResult", toolCallId: id, isError: true }),
			);
		manager.flush();
		const reopened = SessionManager.open(manager.getSessionFile()!);
		const restored = new TaskPlanController(reopened);
		expect(restored.state).toMatchObject({ phase: "awaiting_approval", revision: 2, approvedRevision: undefined });
		expect(() => restored.approve(1)).toThrow("Plan changed");
		expect(() => restored.startItem(0)).toThrow("approved plan");
		reopened.close();
		controller.approve(2);
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("start_plan_item", { index: 0 })]),
			fauxAssistantMessage([fauxToolCall("write", { path: target, content: "fixed" }, { id: "new-write" })]),
			fauxAssistantMessage([
				fauxToolCall("complete_plan_item", {
					index: 0,
					evidence: ["new-write"],
					assessment: "Remaining failure fixed",
				}),
			]),
			fauxAssistantMessage([
				fauxToolCall("finish_task", { summary: "Old checks cannot finish the new plan" }, { id: "stale-finish" }),
			]),
			fauxAssistantMessage([
				fauxToolCall(
					"run_check",
					{ executable: revisedCheck.executable, args: revisedCheck.args, checkId: revisedCheck.id },
					{ id: "new-check" },
				),
			]),
			fauxAssistantMessage([fauxToolCall("finish_task", { summary: "Revised fix verified" })]),
			fauxAssistantMessage("Done."),
		]);
		await harness.session.prompt("execute approved version 2");
		expect(controller.state).toMatchObject({
			phase: "completed",
			revision: 2,
			approvedRevision: 2,
			checks: [{ result: { callId: "new-check", passed: true } }],
		});
		expect(harness.session.messages).toContainEqual(
			expect.objectContaining({ role: "toolResult", toolCallId: "stale-finish", isError: true }),
		);
		expect(manager.getBranch()).toContainEqual(
			expect.objectContaining({
				type: "custom",
				data: expect.objectContaining({ kind: "check_finished", callId: "failed-check", passed: false }),
			}),
		);
	});

	it("keeps an item running when completion omits its acceptance assessment", async () => {
		const { harness, cwd, controller } = await create();
		controller.create("fix source");
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("write", { path: join(cwd, "a.txt"), content: "fixed" }, { id: "write" })]),
			fauxAssistantMessage([
				fauxToolCall("complete_plan_item", { index: 0, evidence: ["write"] }, { id: "missing" }),
			]),
			fauxAssistantMessage([
				fauxToolCall("complete_plan_item", { index: 0, evidence: ["write"], assessment: "  " }, { id: "blank" }),
			]),
			fauxAssistantMessage("Acceptance explanation still required."),
		]);
		await harness.session.prompt("continue");
		expect(controller.state?.items[0].status).toBe("running");
		expect(controller.state?.items[0].assessment).toBeUndefined();
		expect(
			harness.session.messages.filter((message) => message.role === "toolResult" && message.isError),
		).toHaveLength(2);
	});

	it("treats terminal plan approval as a human action and queues execution after settlement", async () => {
		const { harness, controller } = await create();
		const select = vi.fn(async () => "Approve this plan");
		await harness.session.bindExtensions({ mode: "tui", uiContext: createTestUiContext({ select }) });
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("submit_plan", plan, { id: "plan" })]),
			fauxAssistantMessage("Plan ready."),
			fauxAssistantMessage("Approved; ready to execute."),
		]);
		await harness.session.prompt("fix bug");
		expect(select).toHaveBeenCalledOnce();
		expect(controller.state?.phase).toBe("executing");
		expect(controller.state?.approvedRevision).toBe(1);
		expect(harness.getPendingResponseCount()).toBe(0);
	});

	it("surfaces scripted approval validation errors before executing a check", async () => {
		const { harness, controller } = await create();
		controller.create("fix");
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		await harness.session.bindExtensions({
			mode: "tui",
			uiContext: createTestUiContext({
				confirm: async () => {
					throw new Error("Invalid wrapper arguments; supply check.mjs then python");
				},
			}),
		});
		harness.setResponses([
			fauxAssistantMessage([
				fauxToolCall("run_check", { executable: process.execPath, args: ["-c", "import pandas"] }, { id: "bad" }),
			]),
			fauxAssistantMessage("Correct parameters before retrying."),
		]);
		await harness.session.prompt("continue");
		const result = harness.session.messages.find(
			(message) => message.role === "toolResult" && message.toolCallId === "bad",
		);
		expect(result).toMatchObject({
			isError: true,
			content: [expect.objectContaining({ text: expect.stringContaining("Invalid wrapper arguments") })],
		});
		expect(controller.state?.check).toBeUndefined();
	});

	it("rebuilds progress after reopening and blocks changed files until explicit review", async () => {
		const first = await create();
		first.controller.create("fix");
		first.controller.submit(plan);
		first.controller.approve(1);
		first.controller.startItem(0);
		const target = join(first.cwd, "changed.txt");
		first.controller.fileIntent({
			id: "uncertain",
			callId: "write",
			path: target,
			before: null,
			expected: "a".repeat(64),
		});
		writeFileSync(target, "unexpected contents");
		first.harness.session.dispose();
		const next = await create(SessionManager.open(first.manager.getSessionFile()!));
		await next.harness.session.bindExtensions({});
		expect(next.controller.state?.items[0].status).toBe("running");
		expect(next.controller.state?.files[0].outcome).toBe("conflict");
		expect(() => next.controller.assertExecutable()).toThrow("Resolve uncertain file");
		await next.harness.session.prompt("/task resolve uncertain");
		expect(next.controller.assertExecutable().phase).toBe("executing");
		expect(readFileSync(target, "utf8")).toBe("unexpected contents");
	});

	it("supports explicit versioned approval and cancellation commands", async () => {
		const { harness, controller } = await create();
		controller.create("fix");
		controller.submit(plan);
		harness.setResponses([fauxAssistantMessage("Execution remains pending.")]);
		await harness.session.prompt("/task approve 1");
		await vi.waitFor(() => expect(harness.getPendingResponseCount()).toBe(0));
		await harness.session.waitForIdle();
		expect(controller.state?.approvedRevision).toBe(1);
		await harness.session.prompt("/task cancel");
		expect(controller.state?.phase).toBe("cancelled");
	});

	it("continues a killed task from its running item after reconciling its actual file effect", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "pi-task-kill-"));
		directories.push(cwd);
		const child = fork(fileURLToPath(new URL("../fixtures/task-crash.ts", import.meta.url)), [cwd], {
			execArgv: ["--import", new URL("../../src/experimental/source-resolver.ts", import.meta.url).href],
			silent: true,
		});
		let errors = "";
		child.stderr?.on("data", (chunk) => {
			errors += chunk;
		});
		try {
			const ready = await new Promise<{ file: string; path: string }>((resolve, reject) => {
				child.once("message", (message: { file: string; path: string }) => resolve(message));
				child.once("error", reject);
				child.once("exit", () => reject(new Error(errors || "Child exited before the file effect")));
			});
			const exit = new Promise<void>((resolve) => child.once("exit", () => resolve()));
			child.kill("SIGKILL");
			await exit;
			const { harness, controller } = await create(SessionManager.open(ready.file));
			await harness.session.bindExtensions({});
			expect(controller.state?.items[0].status).toBe("running");
			expect(controller.state?.files[0].outcome).toBe("applied");
			harness.setResponses([
				fauxAssistantMessage([
					fauxToolCall(
						"complete_plan_item",
						{
							index: 0,
							evidence: ["interrupted-write"],
							assessment: "Recovered file effect; final file-content check follows.",
						},
						{ id: "complete" },
					),
				]),
				fauxAssistantMessage([
					fauxToolCall(
						"run_check",
						{
							executable: process.execPath,
							args: [
								"-e",
								"if(require('fs').readFileSync(process.argv[1],'utf8')!=='fixed')process.exit(1)",
								ready.path,
							],
						},
						{ id: "check" },
					),
				]),
				fauxAssistantMessage([
					fauxToolCall(
						"finish_task",
						{ summary: "Recovered effect verified without repeating write." },
						{ id: "finish" },
					),
				]),
				fauxAssistantMessage("Recovered and verified."),
			]);
			await harness.session.prompt("Continue after inspecting the recovered file");
			expect(controller.state?.phase).toBe("completed");
			expect(controller.state?.files).toHaveLength(1);
			expect(readFileSync(ready.path, "utf8")).toBe("fixed");
		} finally {
			if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
		}
	});
	it("warns on unchanged reads and stops a persistent loop without completing the task", async () => {
		const { harness, controller, manager, cwd } = await create();
		controller.create("fix");
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		writeFileSync(join(cwd, "source.txt"), "unchanged source");
		harness.setResponses([
			...Array.from({ length: 7 }, (_, index) =>
				fauxAssistantMessage([
					fauxToolCall("read", { path: join(cwd, "source.txt"), offset: 1, limit: 10 }, { id: `repeat-${index}` }),
				]),
			),
			fauxAssistantMessage("This response should remain unused."),
		]);
		await harness.session.prompt("continue");
		const notices = manager
			.getBranch()
			.filter((entry) => entry.type === "custom" && entry.customType === "harness.progress.v1");
		expect(notices).toMatchObject([{ data: { kind: "warning" } }, { data: { kind: "stopped" } }]);
		expect(controller.state?.phase).toBe("executing");
		expect(harness.getPendingResponseCount()).toBeGreaterThan(0);
	});
});
