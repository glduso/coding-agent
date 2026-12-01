import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtensionUIContext } from "../../src/core/extensions/types.ts";
import { SessionExecution } from "../../src/core/session-execution.ts";
import { SessionManager } from "../../src/core/session-manager.ts";
import { TaskPlanController } from "../../src/core/task-plan.ts";
import { replayToolInvocations, TOOL_EVENT } from "../../src/core/tool-journal.ts";
import { createTaskRuntimeExtension } from "../../src/extensions/task-runtime/index.ts";
import { createHarness, createTestUiContext, getToolResult, type Harness } from "./harness.ts";

describe("task commands through Pi's existing tool pipeline", () => {
	const harnesses: Harness[] = [];
	const dirs: string[] = [];
	afterEach(() => {
		for (const harness of harnesses.splice(0)) harness.cleanup();
		for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
	});
	function task() {
		const cwd = mkdtempSync(join(tmpdir(), "pi-task-command-"));
		dirs.push(cwd);
		const manager = SessionManager.inMemory(cwd);
		const controller = new TaskPlanController(manager);
		controller.create("fix");
		controller.submit({ title: "Fix", items: [{ title: "Inspect", doneWhen: "Check passes" }] });
		controller.approve(1);
		controller.startItem(0);
		return { cwd, manager, controller };
	}
	async function create(manager: SessionManager, headless = false) {
		const confirm = vi.fn<ExtensionUIContext["confirm"]>(async () => true);
		const harness = await createHarness({
			sessionManager: manager,
			extensionFactories: [
				createTaskRuntimeExtension(manager, {
					classifyIntent: async () => ({ kind: "continue_task", clear: true, reason: "fixture continuation" }),
				}),
			],
		});
		harnesses.push(harness);
		await harness.session.bindExtensions(
			headless ? {} : { mode: "tui", uiContext: createTestUiContext({ confirm }) },
		);
		return { harness, confirm };
	}
	it.each(process.platform === "win32" ? (["bash", "powershell"] as const) : (["bash"] as const))(
		"runs native %s with exact-call approval and durable lifecycle records",
		async (name) => {
			const { manager } = task();
			const { harness, confirm } = await create(manager);
			const command = name === "powershell" ? "Write-Output 'native-command-ok'" : "printf native-command-ok";
			harness.setResponses([
				fauxAssistantMessage([fauxToolCall(name, { command }, { id: "native" })]),
				fauxAssistantMessage("done"),
			]);
			await harness.session.prompt("continue");
			const result = getToolResult(harness, name);
			expect(result.isError).toBe(false);
			expect(result.content).toMatchObject([{ text: expect.stringContaining("native-command-ok") }]);
			expect(confirm).toHaveBeenCalledOnce();
			expect(confirm.mock.calls[0]?.[1]).toContain(command);
			expect([...replayToolInvocations(manager.getBranch()).values()][0]).toMatchObject({
				decision: { allowed: true, input: { command } },
				dispatched: true,
				settled: true,
				isError: false,
			});
		},
	);
	it("refuses a native shell without an approval channel", async () => {
		const { manager } = task();
		const { harness } = await create(manager, true);
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("bash", { command: "printf forbidden" }, { id: "denied" })]),
			fauxAssistantMessage("blocked"),
		]);
		await harness.session.prompt("continue");
		expect(getToolResult(harness, "bash").isError).toBe(true);
		expect([...replayToolInvocations(manager.getBranch()).values()][0]).toMatchObject({
			decision: { allowed: false },
			dispatched: false,
		});
	});
	it("records a failed real check without marking the plan or verification successful", async () => {
		const { manager, controller } = task();
		const { harness } = await create(manager);
		harness.setResponses([
			fauxAssistantMessage([
				fauxToolCall(
					"run_check",
					{ executable: process.execPath, args: ["-e", "process.exit(5)"] },
					{ id: "failed" },
				),
			]),
			fauxAssistantMessage("check failed"),
		]);
		await harness.session.prompt("continue");
		expect(controller.state?.check).toEqual({ callId: "failed", passed: false, finished: true });
		expect(controller.state?.items[0].status).toBe("running");
		expect(getToolResult(harness, "run_check").isError).toBe(true);
	});
	it("settles cancellation only after the real verification process has exited", async () => {
		const { cwd, manager, controller } = task();
		const { harness } = await create(manager);
		const ready = join(cwd, "ready.txt");
		harness.setResponses([
			fauxAssistantMessage([
				fauxToolCall(
					"run_check",
					{
						executable: process.execPath,
						args: [
							"-e",
							"require('fs').writeFileSync(process.argv[1],String(process.pid));setInterval(()=>{},1000)",
							ready,
						],
					},
					{ id: "cancelled" },
				),
			]),
		]);
		const prompt = harness.session.prompt("continue");
		try {
			await vi.waitFor(() => expect(existsSync(ready)).toBe(true), { timeout: 10_000 });
			const pid = Number(readFileSync(ready, "utf8"));
			await harness.session.abort();
			await prompt;
			expect(() => process.kill(pid, 0)).toThrow();
			expect(controller.state?.check).toEqual({ callId: "cancelled", passed: false, finished: true });
			expect([...replayToolInvocations(manager.getBranch()).values()][0]).toMatchObject({
				dispatched: true,
				settled: true,
				isError: true,
			});
		} finally {
			await harness.session.abort();
			await prompt;
		}
	});
	it("does not rerun an interrupted shell or grant a replacement command before human review", async () => {
		const { cwd, manager } = task();
		const marker = join(cwd, "effect.txt");
		writeFileSync(marker, "once");
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		const assistant = manager.appendMessage(
			fauxAssistantMessage([fauxToolCall("bash", { command: "original side effect" }, { id: "interrupted" })]),
		);
		execution.observeMessage(manager.getEntry(assistant)!);
		execution.beforeTool("interrupted");
		manager.appendCustomEntry(TOOL_EVENT, {
			kind: "decision",
			attemptId: "attempt",
			callId: "interrupted",
			toolName: "bash",
			effect: "unknown",
			allowed: true,
			input: { command: "original side effect" },
		});
		manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: "attempt" });
		const { harness, confirm } = await create(manager);
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("bash", { command: "printf replacement" }, { id: "replacement" })]),
			fauxAssistantMessage("review required"),
		]);
		await harness.session.prompt("continue");
		expect(confirm).not.toHaveBeenCalled();
		expect(getToolResult(harness, "bash").isError).toBe(true);
		expect(readFileSync(marker, "utf8")).toBe("once");
		await harness.session.prompt("/task resolve-call interrupted");
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("bash", { command: "printf reviewed" }, { id: "after-review" })]),
			fauxAssistantMessage("done"),
		]);
		await harness.session.prompt("continue");
		expect(getToolResult(harness, "bash").isError).toBe(false);
		expect(confirm).toHaveBeenCalledOnce();
		expect(readFileSync(marker, "utf8")).toBe("once");
	});
});
