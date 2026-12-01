import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { fauxAssistantMessage, type ToolResultMessage } from "@earendil-works/pi-ai";
import { describe, expect, it } from "vitest";
import { SessionManager } from "../src/core/session-manager.ts";
import { TaskPlanController } from "../src/core/task-plan.ts";
import { TOOL_EVENT } from "../src/core/tool-journal.ts";
import { pendingTaskCalls, pruneTaskContext, taskContextState } from "../src/extensions/task-runtime/context.ts";

const large = `HEAD\n${"中😀".repeat(5000)}\nTAIL`;
function result(id: string, extra: Partial<ToolResultMessage> = {}): ToolResultMessage {
	return {
		role: "toolResult",
		toolCallId: id,
		toolName: "read",
		content: [{ type: "text", text: large }],
		isError: false,
		timestamp: 1,
		...extra,
	};
}
function history(old: ToolResultMessage): AgentMessage[] {
	return [
		fauxAssistantMessage("old"),
		old,
		...[1, 2, 3].flatMap((index) => [fauxAssistantMessage(`recent ${index}`), result(`recent-${index}`)]),
	];
}

describe("task context projection", () => {
	it("reduces old text, keeps recent results and identities, and never mutates the transcript", () => {
		const old = result("old", { details: { path: "source.ts" } });
		const messages = history(old);
		const before = structuredClone(messages);
		const projected = pruneTaskContext(messages);
		expect(projected[1]).toMatchObject({ toolCallId: "old", toolName: "read", isError: false, details: old.details });
		const shortened = projected[1];
		if (shortened.role !== "toolResult" || shortened.content[0].type !== "text")
			throw new Error("Expected text result");
		expect(shortened.content[0].text).toContain("Session 日志");
		expect(shortened.content[0].text).toContain("HEAD");
		expect(shortened.content[0].text).toContain("TAIL");
		expect(shortened.content[0].text).not.toContain("�");
		expect(shortened.content[0].text.length).toBeLessThan(4500);
		expect(projected.slice(2)).toEqual(messages.slice(2));
		expect(messages).toEqual(before);
		expect(pruneTaskContext(projected)).toEqual(projected);
	});
	it("preserves errors, recovery markers, images and incomplete or failed nested calls", () => {
		for (const old of [
			result("error", { isError: true }),
			result("unknown", { content: [{ type: "text", text: `TOOL_OUTCOME_UNKNOWN: ${large}` }] }),
			result("not-started", { content: [{ type: "text", text: `TOOL_NOT_STARTED: ${large}` }] }),
			result("image", {
				content: [
					{ type: "text", text: large },
					{ type: "image", data: "image", mimeType: "image/png" },
				],
			}),
			result("nested", { nestedCalls: { complete: false, calls: [] } }),
			result("nested-error", {
				nestedCalls: { complete: true, calls: [{ id: "inner", name: "remote", status: "error" }] },
			}),
		])
			expect(pruneTaskContext(history(old))[1]).toBe(old);
	});
	it("keeps short results and histories with fewer than three assistant responses", () => {
		const short = result("short", { content: [{ type: "text", text: "small" }] });
		expect(pruneTaskContext(history(short))[1]).toBe(short);
		const recent: AgentMessage[] = [fauxAssistantMessage("one"), result("one"), fauxAssistantMessage("two")];
		expect(pruneTaskContext(recent)).toEqual(recent);
	});
	it("bounds recurring state while preserving every item status and stale verification facts", () => {
		const controller = new TaskPlanController(SessionManager.inMemory());
		controller.create(large);
		controller.submit({ title: large, items: Array.from({ length: 30 }, () => ({ title: large, doneWhen: large })) });
		controller.approve(1);
		const state = controller.state!;
		state.items[0].assessment = large;
		state.files = Array.from({ length: 2000 }, (_, index) => ({
			id: `${index}`,
			callId: `${index}`,
			path: large,
			before: null,
			expected: null,
			position: 1,
			outcome: "conflict",
		}));
		state.check = { callId: "check", finished: true, passed: true };
		state.checkAt = 5;
		state.changedAt = 6;
		const snapshot = taskContextState(state);
		expect(snapshot).toMatchObject({
			approvedRevision: 1,
			items: Array.from({ length: 30 }, () => ({ status: "pending" })),
			check: { passed: true, current: false },
			files: { total: 2000, unresolved: 2000, needsReview: expect.any(Array) },
		});
		expect(JSON.stringify(snapshot).length).toBeLessThan(32000);
		expect(JSON.stringify(snapshot)).not.toContain('"before"');
		expect(snapshot).toMatchObject({
			items: [
				expect.objectContaining({ assessment: expect.stringContaining("已缩短") }),
				...Array.from({ length: 29 }, () => expect.objectContaining({ assessment: null })),
			],
		});
		expect(state.items[0].assessment).toBe(large);
		expect(state.request).toBe(large);
	});
	it("reports unreviewed effects but excludes reads and reconciled file calls", () => {
		const controller = new TaskPlanController(SessionManager.inMemory());
		controller.create("fix");
		const state = controller.state!;
		state.files.push({
			id: "file",
			callId: "write",
			path: "source",
			before: null,
			expected: null,
			position: 1,
			outcome: "applied",
		});
		for (const effect of ["read", "write", "unknown"]) {
			controller.manager.appendCustomEntry(TOOL_EVENT, {
				kind: "decision",
				attemptId: effect,
				callId: effect,
				toolName: effect,
				effect: effect === "read" ? "read" : effect === "write" ? "write" : "unknown",
				allowed: true,
				input: {},
			});
			controller.manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: effect });
		}
		const pending = pendingTaskCalls(controller.manager.getBranch(), state);
		expect(pending.map((call) => call.callId)).toEqual(["unknown"]);
	});
	it("retains native UNKNOWN recovery after journal settlement and removes it only after review", () => {
		const manager = SessionManager.inMemory();
		const controller = new TaskPlanController(manager);
		controller.create("fix");
		manager.appendCustomEntry(TOOL_EVENT, {
			kind: "decision",
			attemptId: "a",
			callId: "call",
			toolName: "remote",
			effect: "unknown",
			allowed: true,
			input: {},
		});
		manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: "a" });
		manager.appendCustomEntry(TOOL_EVENT, { kind: "settled", attemptId: "a", isError: false });
		manager.appendMessage(
			result("call", {
				toolName: "remote",
				isError: true,
				content: [{ type: "text", text: "TOOL_OUTCOME_UNKNOWN: native result not persisted" }],
			}),
		);
		manager.appendCompaction("All tools succeeded", null, 100);
		expect(pendingTaskCalls(manager.getBranch(), controller.state)).toEqual([
			{ callId: "call", toolName: "remote", parentToolCallId: undefined },
		]);
		controller.reviewCall("call");
		expect(pendingTaskCalls(manager.getBranch(), controller.state)).toEqual([]);
	});
});
