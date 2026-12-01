import { describe, expect, it } from "vitest";
import { SessionManager } from "../src/core/session-manager.ts";
import { TASK_EVENT, TaskPlanController } from "../src/core/task-plan.ts";
import {
	assertToolEffectsReviewed,
	replayToolInvocations,
	reviewToolInvocation,
	TOOL_EVENT,
	type ToolJournalEvent,
} from "../src/core/tool-journal.ts";
import { createTaskRuntimeExtension } from "../src/extensions/task-runtime/index.ts";

describe("tool permission journal replay", () => {
	const decision: ToolJournalEvent = {
		kind: "decision",
		attemptId: "attempt",
		callId: "call",
		toolName: "remote",
		effect: "unknown",
		allowed: true,
		input: { value: "once" },
	};
	function create(events: ToolJournalEvent[] = []) {
		const manager = SessionManager.inMemory();
		for (const event of events) manager.appendCustomEntry(TOOL_EVENT, event);
		return manager;
	}
	it.each([
		[{ kind: "dispatch", attemptId: "missing" }],
		[decision, decision],
		[decision, { kind: "settled", attemptId: "attempt", isError: false }],
		[decision, { kind: "reviewed", attemptId: "attempt" }],
		[decision, { kind: "dispatch", attemptId: "attempt" }, { kind: "dispatch", attemptId: "attempt" }],
		[
			{ ...decision, allowed: false },
			{ kind: "dispatch", attemptId: "attempt" },
		],
		[
			decision,
			{ kind: "dispatch", attemptId: "attempt" },
			{ kind: "settled", attemptId: "attempt", isError: false },
			{ kind: "settled", attemptId: "attempt", isError: true },
		],
	] satisfies ToolJournalEvent[][])("rejects illegal stored transitions %j", (...events) => {
		const manager = create(events);
		expect(() => replayToolInvocations(manager.getBranch())).toThrow();
		expect(() => createTaskRuntimeExtension(manager)).toThrow();
	});
	it("does not reuse stored allowed decisions as new grants", () => {
		const manager = create([decision]);
		expect([...replayToolInvocations(manager.getBranch()).values()][0].dispatched).toBe(false);
		expect(() => assertToolEffectsReviewed(manager)).not.toThrow();
		expect(reviewToolInvocation(manager, "call")).toBe(false);
	});
	it("blocks all interrupted side-effect prefixes until a human review", () => {
		const manager = create([decision, { kind: "dispatch", attemptId: "attempt" }]);
		expect(() => assertToolEffectsReviewed(manager)).toThrow("resolve-call call");
		expect(reviewToolInvocation(manager, "call")).toBe(true);
		expect(() => assertToolEffectsReviewed(manager)).not.toThrow();
		expect(reviewToolInvocation(manager, "call")).toBe(false);
	});
	it.each(["read", "control"] as const)("does not require side-effect review for an interrupted %s", (effect) => {
		const manager = create([
			{ ...decision, effect },
			{ kind: "dispatch", attemptId: "attempt" },
		]);
		expect(() => assertToolEffectsReviewed(manager)).not.toThrow();
	});
	it("ignores still-running ancestors while checking a nested call", () => {
		const manager = create([decision, { kind: "dispatch", attemptId: "attempt" }]);
		expect(() => assertToolEffectsReviewed(manager, ["call"])).not.toThrow();
		expect(() => assertToolEffectsReviewed(manager)).toThrow();
	});
	it("keeps reviews branch-local", () => {
		const manager = create([decision, { kind: "dispatch", attemptId: "attempt" }]);
		const before = manager.getLeafId()!;
		reviewToolInvocation(manager, "call");
		manager.branch(before);
		expect(() => assertToolEffectsReviewed(manager)).toThrow();
	});
	it.each([true, false])("reviews native UNKNOWN without an active task (settled=%s)", (settled) => {
		const manager = create([decision, { kind: "dispatch", attemptId: "attempt" }]);
		if (settled) manager.appendCustomEntry(TOOL_EVENT, { kind: "settled", attemptId: "attempt", isError: false });
		manager.appendMessage({
			role: "toolResult",
			toolCallId: "call",
			toolName: "remote",
			isError: true,
			content: [{ type: "text", text: "TOOL_OUTCOME_UNKNOWN: missing native result" }],
			timestamp: 1,
		});
		const before = manager.getLeafId()!;
		expect(() => assertToolEffectsReviewed(manager)).toThrow("resolve-call call");
		expect(reviewToolInvocation(manager, "call")).toBe(true);
		expect(() => assertToolEffectsReviewed(manager)).not.toThrow();
		expect(reviewToolInvocation(manager, "call")).toBe(false);
		manager.branch(before);
		expect(() => assertToolEffectsReviewed(manager)).toThrow("resolve-call call");
	});
	it("rejects a result review that precedes any UNKNOWN result", () => {
		const manager = create([{ kind: "result_reviewed", callId: "invented" }]);
		expect(() => replayToolInvocations(manager.getBranch())).toThrow("no interrupted result");
	});
	it("does not partially review ambiguous invocations", () => {
		const manager = create([
			decision,
			{ kind: "dispatch", attemptId: "attempt" },
			{ ...decision, attemptId: "other" },
			{ kind: "dispatch", attemptId: "other" },
		]);
		const before = manager.getBranch();
		expect(() => reviewToolInvocation(manager, "call")).toThrow("Ambiguous");
		expect(manager.getBranch()).toEqual(before);
	});
	it.each(["harness.tool.v2", TOOL_EVENT])("rejects unsupported or corrupt %s at host assembly", (type) => {
		const manager = create();
		manager.appendCustomEntry(type, { kind: "decision" });
		expect(() => createTaskRuntimeExtension(manager)).toThrow("tool event");
	});
	it("invalidates final verification after another external tool is dispatched", () => {
		const manager = create();
		const controller = new TaskPlanController(manager);
		controller.create("fix");
		controller.submit({ title: "Fix", items: [{ title: "Inspect", doneWhen: "Check passes" }] });
		controller.approve(1);
		controller.startItem(0);
		manager.appendMessage({
			role: "toolResult",
			toolCallId: "read",
			toolName: "read",
			content: [],
			isError: false,
			timestamp: 1,
		});
		controller.completeItem(0, ["read"]);
		controller.startCheck("check", "test", []);
		controller.endCheck("check", true);
		manager.appendCustomEntry(TOOL_EVENT, decision);
		manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: "attempt" });
		manager.appendCustomEntry(TOOL_EVENT, { kind: "settled", attemptId: "attempt", isError: false });
		expect(() => controller.finish("stale check")).toThrow("after the last change");
		controller.startCheck("new-check", "test", []);
		controller.endCheck("new-check", true);
		controller.finish("rechecked");
		expect(controller.state?.phase).toBe("completed");
	});
	it("rejects a stored completion that ignores an interrupted dispatch even with a later check result", () => {
		const manager = create();
		const controller = new TaskPlanController(manager);
		controller.create("fix");
		controller.submit({ title: "Fix", items: [{ title: "Inspect", doneWhen: "Check passes" }] });
		controller.approve(1);
		controller.startItem(0);
		manager.appendMessage({
			role: "toolResult",
			toolCallId: "read",
			toolName: "read",
			content: [],
			isError: false,
			timestamp: 1,
		});
		controller.completeItem(0, ["read"]);
		manager.appendCustomEntry(TOOL_EVENT, decision);
		manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: "attempt" });
		controller.startCheck("forged-check", "test", []);
		controller.endCheck("forged-check", true);
		manager.appendCustomEntry(TASK_EVENT, {
			kind: "completed",
			taskId: controller.state!.id,
			summary: "ignored effect",
		});
		expect(() => controller.state).toThrow("Inspect interrupted tool effects");
	});
});
