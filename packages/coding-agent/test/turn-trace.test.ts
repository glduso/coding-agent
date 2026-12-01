import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionExecution } from "../src/core/session-execution.ts";
import { SessionManager } from "../src/core/session-manager.ts";
import { TOOL_EVENT } from "../src/core/tool-journal.ts";
import { buildTurnTraces, renderTurnTrace, writeTurnTrace } from "../src/core/turn-trace.ts";

describe("per-turn behavior traces", () => {
	const directories: string[] = [],
		managers: SessionManager[] = [];
	afterEach(() => {
		vi.restoreAllMocks();
		for (const m of managers.splice(0)) m.close();
		for (const d of directories.splice(0)) rmSync(d, { recursive: true, force: true });
	});
	function create() {
		const directory = mkdtempSync(join(tmpdir(), "pi-trace-"));
		directories.push(directory);
		const manager = SessionManager.create(directory, directory);
		managers.push(manager);
		return { manager, execution: new SessionExecution(manager) };
	}
	it("correlates nested tools, permissions, usage and pre-turn state without changing history", () => {
		const { manager, execution } = create();
		manager.appendCustomEntry("harness.intent.v1", { kind: "change", clear: true, reason: "implement" });
		execution.startTurn();
		execution.startStep();
		const id = manager.appendMessage(fauxAssistantMessage([fauxToolCall("codemode", {}, { id: "parent" })]));
		execution.observeMessage(manager.getEntry(id)!);
		for (const [callId, allowed, parentToolCallId] of [
			["parent", true, undefined],
			["nested", false, "parent"],
		] as const) {
			manager.appendCustomEntry(TOOL_EVENT, {
				kind: "decision",
				attemptId: callId,
				callId,
				parentToolCallId,
				toolName: callId,
				effect: "unknown",
				allowed,
				input: { path: "a.ts" },
			});
		}
		manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: "parent" });
		execution.beforeTool("parent");
		manager.appendCustomEntry(TOOL_EVENT, { kind: "settled", attemptId: "parent", isError: true });
		const resultId = manager.appendMessage({
			role: "toolResult",
			toolCallId: "parent",
			toolName: "codemode",
			isError: true,
			content: [{ type: "text", text: "nested tool denied" }],
			timestamp: Date.now(),
		});
		execution.observeMessage(manager.getEntry(resultId)!);
		execution.endStep();
		execution.startStep();
		const done = fauxAssistantMessage("Reported failure");
		done.usage = { ...done.usage, input: 42, output: 3, cost: { ...done.usage.cost, total: 0.01 } };
		const doneId = manager.appendMessage(done);
		execution.observeMessage(manager.getEntry(doneId)!);
		execution.endTurn("error");
		const before = manager.getEntries(),
			traces = buildTurnTraces(manager);
		expect(manager.getEntries()).toEqual(before);
		expect(traces).toHaveLength(1);
		expect(traces[0]).toMatchObject({
			turn: 0,
			status: "error",
			stepCount: 2,
			usage: { input: 42, output: 3, costUsd: 0.01 },
		});
		expect(traces[0].tools).toMatchObject([
			{ callId: "parent", status: "error" },
			{ callId: "nested", parentToolCallId: "parent", status: "denied" },
		]);
		expect(traces[0].context.filter((item) => item.label === "harness.intent.v1")).toHaveLength(1);
		expect(traces[0].events.some((item) => item.entryId === resultId && item.preview === "nested tool denied")).toBe(
			true,
		);
		expect(renderTurnTrace(traces[0])).toContain("行为时间线");
	});
	it("automatically replaces live files with final JSON and Markdown", () => {
		const { manager, execution } = create();
		execution.startTurn();
		execution.startStep();
		const directory = `${manager.getSessionFile()}.traces`;
		expect(readdirSync(directory).filter((f) => f.endsWith("-running.json"))).toHaveLength(1);
		execution.endTurn("completed");
		const files = readdirSync(directory);
		expect(files.some((f) => f.includes("running"))).toBe(false);
		expect(JSON.parse(readFileSync(join(directory, files.find((f) => f.endsWith(".json"))!), "utf8"))).toMatchObject({
			status: "completed",
			turn: 0,
		});
		expect(files.filter((f) => f.endsWith(".md"))).toHaveLength(1);
	});
	it("keeps alternate completed branches and rebuilds interrupted history after reopen", () => {
		const { manager, execution } = create();
		execution.startTurn();
		execution.startStep();
		const branch = manager.getLeafId()!;
		execution.endTurn("completed");
		const original = buildTurnTraces(manager)[0],
			file = writeTurnTrace(original)!;
		manager.branch(branch);
		new SessionExecution(manager).recover();
		const recovered = buildTurnTraces(manager)[0];
		expect(recovered.status).toBe("forked");
		expect(recovered.startEntryId).toBe(original.startEntryId);
		expect(recovered.endEntryId).not.toBe(original.endEntryId);
		expect(existsSync(file)).toBe(true);
		manager.close();
		const reopened = SessionManager.open(manager.getSessionFile()!);
		managers.push(reopened);
		expect(buildTurnTraces(reopened)).toEqual([recovered]);
	});
	it("does not block execution when trace storage fails", () => {
		const { manager, execution } = create();
		writeFileSync(`${manager.getSessionFile()}.traces`, "not a directory");
		const warning = vi.spyOn(process, "emitWarning").mockImplementation(() => {});
		execution.startTurn();
		execution.startStep();
		execution.endTurn("completed");
		expect(warning).toHaveBeenCalled();
		expect(buildTurnTraces(manager)[0].status).toBe("completed");
	});
	it("rebuilds an interrupted tool from the reopened canonical session", () => {
		const { manager, execution } = create();
		execution.startTurn();
		execution.startStep();
		const id = manager.appendMessage(fauxAssistantMessage([fauxToolCall("echo", {}, { id: "pending" })]));
		execution.observeMessage(manager.getEntry(id)!);
		execution.beforeTool("pending");
		manager.close();
		const reopened = SessionManager.open(manager.getSessionFile()!);
		managers.push(reopened);
		new SessionExecution(reopened).recover();
		const trace = buildTurnTraces(reopened)[0];
		expect(trace.status).toBe("interrupted");
		expect(trace.tools).toMatchObject([{ callId: "pending", status: "interrupted" }]);
		expect(trace.events.some((item) => item.preview?.startsWith("TOOL_OUTCOME_UNKNOWN:"))).toBe(true);
	});
	it("keeps in-memory traces available without exporting a file", () => {
		const manager = SessionManager.inMemory();
		managers.push(manager);
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		execution.endTurn("completed");
		const trace = buildTurnTraces(manager)[0];
		expect(trace.status).toBe("completed");
		expect(writeTurnTrace(trace)).toBeUndefined();
	});
	it("separates turns and leaves unfinished turns running without inventing a result", () => {
		const { manager, execution } = create();
		execution.startTurn();
		execution.startStep();
		execution.endTurn("aborted");
		execution.startTurn();
		execution.startStep();
		expect(buildTurnTraces(manager).map((t) => [t.turn, t.status])).toEqual([
			[0, "aborted"],
			[1, "running"],
		]);
	});
});
