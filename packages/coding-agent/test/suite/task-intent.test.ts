import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionManager } from "../../src/core/session-manager.ts";
import { TaskPlanController } from "../../src/core/task-plan.ts";
import { createTaskRuntimeExtension } from "../../src/extensions/task-runtime/index.ts";
import {
	classifyIntent,
	type IntentClassifier,
	type IntentDecision,
	intentInput,
} from "../../src/extensions/task-runtime/intent.ts";
import { createHarness, createTestUiContext, type Harness } from "./harness.ts";

describe("user intent and task transitions", () => {
	const harnesses: Harness[] = [];
	const dirs: string[] = [];
	afterEach(() => {
		for (const harness of harnesses.splice(0)) harness.cleanup();
		for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
	});
	const plan = {
		checks: [
			{ id: "regression", title: "Regression", executable: process.execPath, args: ["-e", "process.exit(0)"] },
		],
		title: "Fix login",
		items: [{ title: "Fix validation", doneWhen: "Login regression passes" }],
	};
	const decision = (kind: IntentDecision["kind"]): IntentDecision => ({
		kind,
		clear: kind !== "clarify",
		reason: `Fixture intent: ${kind}`,
	});
	async function create(classifier?: IntentClassifier) {
		const cwd = mkdtempSync(join(tmpdir(), "pi-intent-"));
		dirs.push(cwd);
		const manager = SessionManager.create(cwd, cwd);
		const harness = await createHarness({
			sessionManager: manager,
			extensionFactories: [createTaskRuntimeExtension(manager, { classifyIntent: classifier })],
		});
		harnesses.push(harness);
		await harness.session.bindExtensions({
			mode: "tui",
			uiContext: createTestUiContext({ confirm: async () => true }),
		});
		return { cwd, manager, harness, controller: new TaskPlanController(manager) };
	}

	it.each(["general", "discuss", "explain", "review", "diagnose", "clarify"] as const)(
		"%s does not create a coding task or allow writes",
		async (kind) => {
			const { cwd, harness, controller } = await create(async () => decision(kind));
			const path = join(cwd, "must-not-exist");
			harness.setResponses([
				fauxAssistantMessage([fauxToolCall("write", { path, content: "bad" }, { id: "write" })]),
				fauxAssistantMessage("Answer or clarification."),
			]);
			await harness.session.prompt("讨论一下怎么修改，不要动代码");
			expect(controller.state).toBeNull();
			expect(existsSync(path)).toBe(false);
		},
	);

	it("explaining a pending plan neither invalidates it nor opens an approval dialog", async () => {
		const { harness, controller } = await create(async () => decision("explain"));
		controller.create("fix login");
		controller.submit(plan);
		const before = controller.state;
		const select = vi.fn(async () => "Approve this plan");
		await harness.session.bindExtensions({ mode: "tui", uiContext: createTestUiContext({ select }) });
		harness.setResponses([fauxAssistantMessage("The second step checks regressions.")]);
		await harness.session.prompt("解释一下第二步，为什么这样设计？");
		expect(controller.state).toEqual(before);
		expect(select).not.toHaveBeenCalled();
	});

	it("preserves running progress during a side question and resumes only on a later continuation", async () => {
		const kinds: IntentDecision["kind"][] = ["explain", "continue_task"];
		const { harness, controller } = await create(async () => decision(kinds.shift()!));
		controller.create("fix");
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		const before = controller.state;
		harness.setResponses([fauxAssistantMessage("Here is why.")]);
		await harness.session.prompt("为什么采用这个方案？");
		expect(controller.state).toEqual(before);
		expect(harness.session.getActiveToolNames()).not.toContain("write");
		harness.setResponses([fauxAssistantMessage("Continuing the running item.")]);
		await harness.session.prompt("继续刚才的任务");
		expect(controller.state).toEqual(before);
		expect(harness.session.getActiveToolNames()).toContain("write");
	});

	it("an explicit plan revision revokes approval and submits a new version", async () => {
		const { harness, controller } = await create(async () => decision("revise_plan"));
		controller.create("fix");
		controller.submit(plan);
		controller.approve(1);
		harness.setResponses([
			fauxAssistantMessage([
				fauxToolCall("submit_plan", { ...plan, title: "Changed approach" }, { id: "new-plan" }),
			]),
			fauxAssistantMessage("Please review version 2."),
		]);
		await harness.session.prompt("把第二步换成集成测试");
		expect(controller.state).toMatchObject({ phase: "awaiting_approval", revision: 2, approvedRevision: undefined });
		expect(() => controller.approve(1)).toThrow("Plan changed");
	});

	it("continuing a pending plan does not approve it or authorize writes", async () => {
		const { harness, controller, cwd } = await create(async () => decision("continue_task"));
		controller.create("fix");
		controller.submit(plan);
		const before = controller.state;
		const path = join(cwd, "unapproved.txt");
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("write", { path, content: "bad" }, { id: "unapproved" })]),
			fauxAssistantMessage("Please approve the displayed version first."),
		]);
		await harness.session.prompt("继续");
		expect(controller.state).toEqual(before);
		expect(existsSync(path)).toBe(false);
	});

	it("a new coding request cannot replace an active task or reuse its approval", async () => {
		const { harness, controller } = await create(async () => decision("change"));
		controller.create("fix login");
		controller.submit(plan);
		controller.approve(1);
		const before = controller.state;
		harness.setResponses([fauxAssistantMessage("Should this replace the current task?")]);
		await harness.session.prompt("再实现一个支付服务");
		expect(controller.state).toEqual(before);
		expect(harness.session.getActiveToolNames()).not.toContain("write");
	});

	it("runs standalone verification without creating or changing a plan", async () => {
		const { harness, controller, manager } = await create(async () => decision("verify"));
		harness.setResponses([
			fauxAssistantMessage([
				fauxToolCall(
					"run_check",
					{ executable: process.execPath, args: ["-e", "console.log('passed')"] },
					{ id: "check" },
				),
			]),
			fauxAssistantMessage("Verification passed."),
		]);
		await harness.session.prompt("只运行测试，不要改源码");
		expect(controller.state).toBeNull();
		expect(
			manager.getBranch().some((entry) => entry.type === "custom" && entry.customType === "harness.verification.v1"),
		).toBe(true);
	});

	it("does not reuse a task check ID for standalone verification", async () => {
		const { harness, controller } = await create(async () => decision("verify"));
		controller.create("fix");
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		harness.setResponses([
			fauxAssistantMessage([
				fauxToolCall("run_check", { ...plan.checks[0], checkId: "regression" }, { id: "standalone-id" }),
			]),
			fauxAssistantMessage("Retry without a task check ID."),
		]);
		await harness.session.prompt("只验证，不推进任务");
		expect(controller.state?.checks[0].result).toBeUndefined();
		expect(harness.session.messages).toContainEqual(
			expect.objectContaining({ role: "toolResult", toolCallId: "standalone-id", isError: true }),
		);
	});

	it("a classifier failure falls back to clarification without changing approval", async () => {
		const { harness, controller } = await create(async () => {
			throw new Error("classifier unavailable");
		});
		controller.create("fix");
		controller.submit(plan);
		controller.approve(1);
		const before = controller.state;
		harness.setResponses([fauxAssistantMessage("Do you want discussion or implementation?")]);
		await harness.session.prompt("处理一下");
		expect(controller.state).toEqual(before);
		expect(harness.session.getActiveToolNames()).not.toContain("write");
	});

	it("standalone verification preserves an existing approved task and its progress", async () => {
		const { harness, controller } = await create(async () => decision("verify"));
		controller.create("fix");
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		const before = controller.state;
		harness.setResponses([
			fauxAssistantMessage([
				fauxToolCall(
					"run_check",
					{ executable: process.execPath, args: ["-e", "process.exit(0)"] },
					{ id: "standalone-check" },
				),
			]),
			fauxAssistantMessage("The requested check passed."),
		]);
		await harness.session.prompt("先单独运行测试");
		expect(controller.state).toMatchObject({
			phase: before!.phase,
			items: before!.items,
			approvedRevision: before!.approvedRevision,
		});
		expect(controller.state!.changedAt).toBeGreaterThan(before!.changedAt);
		expect(harness.session.getActiveToolNames()).not.toContain("finish_task");
	});

	it("uses Pi's actual model pipeline with history for a contextual implementation request", async () => {
		const { harness, controller, manager } = await create();
		manager.appendMessage({ role: "user", content: "讨论登录修复方案", timestamp: 1 });
		manager.appendMessage(fauxAssistantMessage("I propose changing the validator and adding a regression test."));
		harness.setResponses([
			(context) => {
				const request = context.messages.find((message) => message.role === "user");
				expect(JSON.stringify(request)).toContain("validator");
				return fauxAssistantMessage([
					fauxToolCall("classify_intent", decision("change"), { id: "classification" }),
				]);
			},
			fauxAssistantMessage("I will inspect the code and submit a plan."),
		]);
		await harness.session.prompt("你来进行");
		expect(controller.state).toMatchObject({ request: "你来进行", phase: "planning" });
	});

	it("validates model classification and accepts structured JSON without tool execution", async () => {
		const { harness, manager } = await create();
		const ctx = harness.session.extensionRunner.createContext();
		harness.setResponses([fauxAssistantMessage(JSON.stringify(decision("review")))]);
		expect(await classifyIntent(intentInput(manager, "审查这段代码", null), ctx)).toMatchObject({ kind: "review" });
		harness.setResponses([fauxAssistantMessage('{"kind":"change"}')]);
		await expect(classifyIntent(intentInput(manager, "怎么改？", null), ctx)).rejects.toThrow("Invalid intent");
	});

	it("routes a queued side question when Pi delivers it, before any further modification", async () => {
		const kinds: IntentDecision["kind"][] = ["continue_task", "explain"];
		const { harness, controller } = await create(async () => decision(kinds.shift()!));
		controller.create("fix");
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		const before = controller.state;
		harness.setResponses([
			async () => {
				await harness.session.steer("先解释一下为什么这么改");
				return fauxAssistantMessage("Pausing to address your question.");
			},
			fauxAssistantMessage("Here is the explanation."),
		]);
		await harness.session.prompt("继续修复");
		expect(kinds).toEqual([]);
		expect(controller.state).toEqual(before);
		expect(harness.session.getActiveToolNames()).not.toContain("write");
	});
});
