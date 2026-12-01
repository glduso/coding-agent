import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXECUTION_EVENT, SessionExecution } from "../../src/core/session-execution.ts";
import { SessionManager } from "../../src/core/session-manager.ts";
import { createHarness, type Harness } from "./harness.ts";

describe("agent session execution journal", () => {
	const harnesses: Harness[] = [];
	afterEach(() => {
		vi.restoreAllMocks();
		for (const harness of harnesses.splice(0)) harness.cleanup();
	});

	it("journals two iterations as one run without duplicating native messages", async () => {
		const harness = await createHarness({
			extensionFactories: [
				(pi) => {
					pi.registerTool({
						name: "echo",
						label: "Echo",
						description: "Echo",
						parameters: { type: "object", properties: {} },
						execute: async () => ({ content: [{ type: "text", text: "ok" }], details: {} }),
					});
				},
			],
		});
		harnesses.push(harness);
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("echo", {}, { id: "echo-1" })]),
			fauxAssistantMessage("done"),
		]);
		await harness.session.prompt("run echo");
		const events = harness.sessionManager
			.getBranch()
			.flatMap((entry) => (entry.type === "custom" && entry.customType === EXECUTION_EVENT ? [entry.data] : []));
		expect(events).toEqual([
			{ type: "turn/start", turn: 0 },
			{ type: "step/start", turn: 0, step: 0 },
			{ type: "tool/call", turn: 0, step: 0, callId: "echo-1" },
			{ type: "step/end", turn: 0, step: 0 },
			{ type: "step/start", turn: 0, step: 1 },
			{ type: "step/end", turn: 0, step: 1 },
			{ type: "turn/end", turn: 0, reason: "completed" },
		]);
		expect(harness.session.messages.filter((message) => message.role === "toolResult")).toHaveLength(1);
	});

	it("repairs an interrupted session before its first model request", async () => {
		const manager = SessionManager.inMemory();
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		manager.appendMessage({ role: "user", content: "fix", timestamp: 1 });
		const id = manager.appendMessage(fauxAssistantMessage([fauxToolCall("write", {}, { id: "pending" })]));
		execution.observeMessage(manager.getEntry(id)!);
		execution.beforeTool("pending");
		const harness = await createHarness({ sessionManager: manager });
		harnesses.push(harness);
		expect(harness.session.messages.at(-1)).toMatchObject({
			role: "toolResult",
			toolCallId: "pending",
			isError: true,
		});
		harness.setResponses([
			(context) => {
				expect(context.messages.filter((message) => message.role === "toolResult")).toHaveLength(1);
				return fauxAssistantMessage("verified");
			},
		]);
		await harness.session.prompt("inspect before continuing");
		expect(manager.getLeafEntry()).toMatchObject({ data: { type: "turn/end", turn: 1 } });
	});

	it("does not execute a tool when the durability checkpoint fails, and releases busy state", async () => {
		let executions = 0;
		const harness = await createHarness({
			extensionFactories: [
				(pi) => {
					pi.registerTool({
						name: "effect",
						label: "Effect",
						description: "Effect",
						parameters: { type: "object", properties: {} },
						execute: async () => {
							executions++;
							return { content: [{ type: "text", text: "changed" }], details: {} };
						},
					});
				},
			],
		});
		harnesses.push(harness);
		const originalFlush = harness.sessionManager.flush.bind(harness.sessionManager);
		let failed = false;
		vi.spyOn(harness.sessionManager, "flush").mockImplementation(() => {
			const leaf = harness.sessionManager.getLeafEntry();
			if (
				leaf?.type === "custom" &&
				leaf.customType === EXECUTION_EVENT &&
				(leaf.data as { type: string }).type === "tool/call"
			)
				failed = true;
			if (failed) throw new Error("disk unavailable");
			originalFlush();
		});
		harness.setResponses([fauxAssistantMessage([fauxToolCall("effect", {}, { id: "blocked" })])]);
		await expect(harness.session.prompt("change")).rejects.toThrow("disk unavailable");
		expect(executions).toBe(0);
		expect(harness.session.isIdle).toBe(true);
	});
});
