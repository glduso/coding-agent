import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall, type JsonObject } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionExecution } from "../../src/core/session-execution.ts";
import { SessionManager } from "../../src/core/session-manager.ts";
import { TaskPlanController } from "../../src/core/task-plan.ts";
import { TOOL_EVENT } from "../../src/core/tool-journal.ts";
import { pendingTaskCalls } from "../../src/extensions/task-runtime/context.ts";
import { createTaskRuntimeExtension } from "../../src/extensions/task-runtime/index.ts";
import { createHarness, createTestUiContext, getToolResult, type Harness } from "./harness.ts";

describe("recovery across task and standalone operations", () => {
	const harnesses: Harness[] = [];
	const roots: string[] = [];
	afterEach(() => {
		for (const harness of harnesses.splice(0)) harness.cleanup();
		for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
	});
	function interrupted(activeTask: boolean, settled = true) {
		const cwd = mkdtempSync(join(tmpdir(), "pi-task-recovery-"));
		roots.push(cwd);
		const manager = SessionManager.inMemory(cwd);
		const controller = new TaskPlanController(manager);
		if (activeTask) controller.create("Original code task");
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		const id = manager.appendMessage(fauxAssistantMessage([fauxToolCall("run_check", {}, { id: "old" })]));
		execution.observeMessage(manager.getEntry(id)!);
		execution.beforeTool("old");
		manager.appendCustomEntry(TOOL_EVENT, {
			kind: "decision",
			attemptId: "old-attempt",
			callId: "old",
			toolName: "run_check",
			effect: "execute",
			allowed: true,
			input: {},
		});
		manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: "old-attempt" });
		if (settled) manager.appendCustomEntry(TOOL_EVENT, { kind: "settled", attemptId: "old-attempt", isError: false });
		// The process stopped after settlement but before Pi persisted its tool result.
		execution.recover();
		return { cwd, manager, controller };
	}
	async function host(manager: SessionManager, kind: "general" | "verify" | "continue_task") {
		const harness = await createHarness({
			sessionManager: manager,
			extensionFactories: [
				createTaskRuntimeExtension(manager, {
					memoryDir: join(manager.getCwd(), "memory"),
					classifyIntent: async () => ({ kind, clear: true, reason: "fixture" }),
				}),
			],
		});
		harnesses.push(harness);
		const confirm = vi.fn(async () => true);
		await harness.session.bindExtensions({ mode: "tui", uiContext: createTestUiContext({ confirm }) });
		return { harness, confirm };
	}
	async function call(harness: Harness, name: string, input: JsonObject, id: string) {
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall(name, input, { id })]),
			fauxAssistantMessage("settled"),
		]);
		await harness.session.prompt("perform the requested operation");
		return getToolResult(harness, name);
	}
	it.each([
		["memory_write", false],
		["memory_write", true],
		["run_check", false],
		["run_check", true],
	] as const)("blocks %s after a settled call loses its native result (active task=%s)", async (name, activeTask) => {
		const { cwd, manager, controller } = interrupted(activeTask);
		const before = controller.state;
		const marker = join(cwd, "executed");
		const input: JsonObject =
			name === "memory_write"
				? {
						action: "upsert",
						name: "Fact",
						entityType: "fact",
						observations: ["Confirmed"],
						expectedRevision: null,
					}
				: {
						executable: process.execPath,
						args: ["-e", "require('fs').writeFileSync(process.argv[1],'once')", marker],
					};
		const { harness, confirm } = await host(manager, name === "run_check" ? "verify" : "general");
		expect(pendingTaskCalls(manager.getBranch(), controller.state).map((call) => call.callId)).toEqual(["old"]);
		expect((await call(harness, name, input, "blocked")).isError).toBe(true);
		expect(confirm).not.toHaveBeenCalled();
		expect(existsSync(marker)).toBe(false);
		await harness.session.prompt("/task resolve-call old");
		expect(pendingTaskCalls(manager.getBranch(), controller.state)).toEqual([]);
		expect(controller.state?.phase).toBe(before?.phase);
		expect((await call(harness, name, input, "reviewed")).isError).toBe(false);
		expect(confirm).toHaveBeenCalledOnce();
		if (name === "run_check") expect(existsSync(marker)).toBe(true);
	});
	it("reviews a cancelled task's call without changing its successor's plan or approval", async () => {
		const { manager, controller } = interrupted(true, false);
		controller.cancel();
		controller.create("Next task");
		const before = controller.state;
		const { harness } = await host(manager, "general");
		await harness.session.prompt("/task resolve-call old");
		const after = controller.state!;
		expect(after).toEqual({ ...before, changedAt: after.changedAt, codeChangedAt: after.codeChangedAt });
		expect(after.changedAt).toBeGreaterThan(before!.changedAt);
		expect(pendingTaskCalls(manager.getBranch(), controller.state)).toEqual([]);
		expect(() => createTaskRuntimeExtension(manager)).not.toThrow();
	});
	it("blocks a replacement write behind a forked NOT_STARTED result until explicit review", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "pi-task-fork-"));
		roots.push(cwd);
		const manager = SessionManager.inMemory(cwd);
		const controller = new TaskPlanController(manager);
		controller.create("Fix");
		controller.submit({ title: "Fix", items: [{ title: "Write", doneWhen: "Verified" }] });
		controller.approve(1);
		controller.startItem(0);
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		const cut = manager.appendMessage(fauxAssistantMessage([fauxToolCall("write", {}, { id: "inherited" })]));
		execution.observeMessage(manager.getEntry(cut)!);
		execution.beforeTool("inherited");
		manager.branch(cut);
		const { harness } = await host(manager, "continue_task");
		const path = join(cwd, "replacement");
		expect((await call(harness, "write", { path, content: "fixed" }, "blocked")).isError).toBe(true);
		expect(existsSync(path)).toBe(false);
		await harness.session.prompt("/task resolve-call inherited");
		expect((await call(harness, "write", { path, content: "fixed" }, "reviewed")).isError).toBe(false);
		expect(existsSync(path)).toBe(true);
	});
});
