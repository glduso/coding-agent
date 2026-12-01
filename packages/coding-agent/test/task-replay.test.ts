import { describe, expect, it } from "vitest";
import { SessionManager } from "../src/core/session-manager.ts";
import { collectTaskEvidence, TASK_EVENT, TaskPlanController } from "../src/core/task-plan.ts";
import { TOOL_EVENT } from "../src/core/tool-journal.ts";
import { createTaskRuntimeExtension } from "../src/extensions/task-runtime/index.ts";

describe("stored task transition validation", () => {
	function create() {
		const manager = SessionManager.inMemory();
		const controller = new TaskPlanController(manager);
		controller.create("fix login");
		return { manager, controller, id: controller.state!.id };
	}
	const plan = { title: "Fix", items: [{ title: "Read and fix", doneWhen: "Regression passes" }] };
	it("lists exactly the current item's usable evidence and excludes old, failed and control calls", () => {
		const { manager, controller } = create();
		controller.submit({ title: "Fix", items: [plan.items[0], plan.items[0]] });
		controller.approve(1);
		const result = (callId: string, toolName: string, isError = false) =>
			manager.appendMessage({
				role: "toolResult",
				toolCallId: callId,
				toolName,
				isError,
				content: [{ type: "text", text: "result" }],
				timestamp: 1,
			});
		result("before-start", "read");
		controller.startItem(0);
		result("source-read", "read");
		result("failed-read", "read", true);
		result("untracked-remote", "remote");
		for (const [callId, effect] of [
			["remote-ok", "unknown"],
			["control-ok", "control"],
		] as const) {
			manager.appendCustomEntry(TOOL_EVENT, {
				kind: "decision",
				attemptId: callId,
				callId,
				toolName: "remote",
				effect,
				allowed: true,
				input: {},
			});
			manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: callId });
			manager.appendCustomEntry(TOOL_EVENT, { kind: "settled", attemptId: callId, isError: false });
			result(callId, "remote");
		}
		const available = collectTaskEvidence(controller.state, manager.getBranch());
		expect(available).toEqual([
			{ callId: "source-read", toolName: "read" },
			{ callId: "remote-ok", toolName: "remote" },
		]);
		expect(() => controller.completeItem(0, ["before-start"])).toThrow("No successful evidence");
		controller.completeItem(
			0,
			available.map((entry) => entry.callId),
		);
		expect(collectTaskEvidence(controller.state, manager.getBranch())).toEqual([]);
		controller.startItem(1);
		expect(collectTaskEvidence(controller.state, manager.getBranch())).toEqual([]);
		expect(() => controller.completeItem(1, ["source-read"])).toThrow("No successful evidence");
	});
	it("rejects invalid SDK task values before mutating the branch", () => {
		const manager = SessionManager.inMemory();
		const controller = new TaskPlanController(manager);
		expect(() => controller.create("")).toThrow("Invalid task event");
		expect(manager.getBranch()).toEqual([]);
		controller.create("fix");
		const before = manager.getBranch();
		for (const invalid of [
			{ title: "", items: plan.items },
			{ title: "Fix", items: [] },
			{ title: "Fix", items: [{ title: "Fix", doneWhen: "" }] },
			{ title: "Fix", items: Array.from({ length: 31 }, () => plan.items[0]) },
		]) {
			expect(() => controller.submit(invalid)).toThrow("Invalid task event");
			expect(manager.getBranch()).toEqual(before);
			expect(controller.state?.phase).toBe("planning");
		}
		controller.submit(plan);
		expect(controller.state?.phase).toBe("awaiting_approval");
	});
	it.each([
		{ kind: "completed", summary: "fabricated completion" },
		{ kind: "item_started", index: 0 },
		{ kind: "item_completed", index: 99, evidence: ["invented"] },
		{ kind: "check_finished", callId: "never-started", passed: true },
		{ kind: "plan", revision: 4, plan },
		{ kind: "approved", revision: 1 },
	])("rejects an illegal $kind event after creation", (event) => {
		const { manager, controller, id } = create();
		manager.appendCustomEntry(TASK_EVENT, { ...event, taskId: id });
		expect(() => controller.state).toThrow();
	});
	it("rejects another task replacing an active one during replay", () => {
		const { manager, controller } = create();
		manager.appendCustomEntry(TASK_EVENT, { kind: "created", taskId: "other", request: "unrelated" });
		expect(() => controller.state).toThrow("already active");
	});
	it("rejects an invalid task before host extension assembly can isolate the failure and omit the gate", () => {
		const { manager, id } = create();
		manager.appendCustomEntry(TASK_EVENT, { kind: "completed", taskId: id, summary: "invalid" });
		expect(() => createTaskRuntimeExtension(manager)).toThrow("approved plan");
	});
	it("checks item bounds and evidence even when a plan is approved", () => {
		const { manager, controller, id } = create();
		controller.submit(plan);
		controller.approve(1);
		const approved = manager.getLeafId()!;
		manager.appendCustomEntry(TASK_EVENT, { kind: "item_started", taskId: id, index: 9 });
		expect(() => controller.state).toThrow("first pending");
		manager.branch(approved);
		controller.startItem(0);
		manager.appendCustomEntry(TASK_EVENT, { kind: "item_completed", taskId: id, index: 0, evidence: ["invented"] });
		expect(() => controller.state).toThrow("No successful evidence");
	});
	it("validates the same check pairing in live commands and replay", () => {
		const { manager, controller, id } = create();
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		controller.startCheck("actual", process.execPath, []);
		expect(() => controller.endCheck("other", true)).toThrow("matching start");
		manager.appendCustomEntry(TASK_EVENT, { kind: "check_finished", taskId: id, callId: "other", passed: true });
		expect(() => controller.state).toThrow("matching start");
	});
	it("rejects duplicate results and completed events without final verification", () => {
		const { manager, controller, id } = create();
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		manager.appendMessage({
			role: "toolResult",
			toolCallId: "read",
			toolName: "read",
			isError: false,
			content: [{ type: "text", text: "verified source" }],
			timestamp: 1,
		});
		controller.completeItem(0, ["read"]);
		const verifying = manager.getLeafId()!;
		manager.appendCustomEntry(TASK_EVENT, { kind: "completed", taskId: id, summary: "without final check" });
		expect(() => controller.state).toThrow("successful check");
		manager.branch(verifying);
		controller.startCheck("check", process.execPath, []);
		controller.endCheck("check", true);
		manager.appendCustomEntry(TASK_EVENT, { kind: "check_finished", taskId: id, callId: "check", passed: true });
		expect(() => controller.state).toThrow("matching start");
	});
	it("rejects transitions after cancellation", () => {
		const { manager, controller, id } = create();
		controller.cancel();
		manager.appendCustomEntry(TASK_EVENT, { kind: "revise", taskId: id });
		expect(() => controller.state).toThrow("terminal task");
	});
	it("requires unknown-effect review during replay just as it does for live execution", () => {
		const { manager, controller, id } = create();
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		manager.appendMessage({
			role: "toolResult",
			toolCallId: "unknown",
			toolName: "run_check",
			isError: true,
			content: [{ type: "text", text: "TOOL_OUTCOME_UNKNOWN: interrupted" }],
			timestamp: 1,
		});
		expect(() => controller.startCheck("new", process.execPath, [])).toThrow("resolve-call unknown");
		const before = manager.getLeafId()!;
		manager.appendCustomEntry(TASK_EVENT, {
			kind: "check_started",
			taskId: id,
			callId: "new",
			executable: process.execPath,
			args: [],
		});
		expect(() => controller.state).toThrow("resolve-call unknown");
		manager.branch(before);
		controller.reviewCall("unknown");
		controller.startCheck("new", process.execPath, []);
		expect(controller.state?.check?.callId).toBe("new");
	});
});
