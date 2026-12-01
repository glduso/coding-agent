import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";
import { Type } from "typebox";
import { describe, expect, it, vi } from "vitest";
import type { ToolPermissionEvent } from "../src/core/extensions/types.ts";
import { SessionManager } from "../src/core/session-manager.ts";
import { createSyntheticSourceInfo } from "../src/core/source-info.ts";
import { ToolExecutor, type ToolExecutorHost } from "../src/core/tool-executor.ts";
import { assertToolEffectsReviewed, replayToolInvocations } from "../src/core/tool-journal.ts";
import { createToolDefinitionFromAgentTool } from "../src/core/tools/tool-definition-wrapper.ts";

describe("final tool executor", () => {
	function create(overrides: Partial<ToolExecutorHost> = {}) {
		const manager = SessionManager.inMemory();
		const beforeDispatch = vi.fn();
		const host: ToolExecutorHost = {
			manager,
			beforeDispatch,
			hasPolicy: () => true,
			authorize: async () => ({ effect: "unknown" }),
			isCurrent: () => true,
			...overrides,
		};
		const executor = new ToolExecutor(host);
		const body = vi.fn<AgentTool["execute"]>(async () => ({ content: [], details: {} }));
		const tool: AgentTool = {
			name: "remote",
			label: "remote",
			description: "remote",
			parameters: Type.Object({ value: Type.String() }),
			execute: body,
		};
		const wrapped = executor.wrap(tool, {
			definition: createToolDefinitionFromAgentTool(tool),
			sourceInfo: createSyntheticSourceInfo("<test:remote>", { source: "test" }),
		});
		return { manager, host, body, wrapped, beforeDispatch, executor };
	}
	it("persists the approved input and dispatch before entering the body", async () => {
		const { wrapped, manager, body } = create();
		body.mockImplementationOnce(async () => {
			const calls = [...replayToolInvocations(manager.getBranch()).values()];
			expect(calls[0]).toMatchObject({
				decision: { input: { value: "actual" }, allowed: true },
				dispatched: true,
				settled: false,
			});
			return { content: [], details: {} };
		});
		await wrapped.execute("call", { value: "actual" });
		expect([...replayToolInvocations(manager.getBranch()).values()][0].settled).toBe(true);
	});
	it("prevents a side effect when dispatch checkpointing fails", async () => {
		const { wrapped, manager, body } = create();
		vi.spyOn(manager, "flush")
			.mockImplementationOnce(() => {})
			.mockImplementationOnce(() => {
				throw new Error("dispatch fsync failed");
			});
		await expect(wrapped.execute("call", { value: "value" })).rejects.toThrow("dispatch fsync failed");
		expect(body).not.toHaveBeenCalled();
		expect(() => assertToolEffectsReviewed(manager)).toThrow("resolve-call call");
	});
	it("does not start a tool after cancellation during approval", async () => {
		const controller = new AbortController();
		const { wrapped, manager, body } = create({
			authorize: async () => {
				controller.abort();
				return { effect: "unknown" };
			},
		});
		await expect(wrapped.execute("call", { value: "value" }, controller.signal)).rejects.toThrow();
		expect(body).not.toHaveBeenCalled();
		expect([...replayToolInvocations(manager.getBranch()).values()][0].dispatched).toBe(false);
	});
	it("waits for a started body to settle after abort instead of abandoning it", async () => {
		const controller = new AbortController();
		const { wrapped, manager, body } = create();
		let finish: (result: AgentToolResult<unknown>) => void = () => {};
		body.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = resolve;
				}),
		);
		let settled = false;
		const work = wrapped.execute("call", { value: "value" }, controller.signal).then(() => {
			settled = true;
		});
		await vi.waitFor(() => expect(body).toHaveBeenCalledOnce());
		controller.abort();
		await Promise.resolve();
		expect(settled).toBe(false);
		finish({ content: [], details: {} });
		await work;
		expect([...replayToolInvocations(manager.getBranch()).values()][0].settled).toBe(true);
	});
	it("tracks nested ancestry without treating the nested call as another native root request", async () => {
		const permissions: ToolPermissionEvent[] = [];
		const { wrapped, executor, body, beforeDispatch } = create({
			authorize: async (event) => {
				permissions.push(event);
				return { effect: "unknown" };
			},
		});
		const child: AgentTool = {
			name: "child",
			label: "child",
			description: "child",
			parameters: Type.Object({ value: Type.String() }),
			execute: async () => ({ content: [], details: {} }),
		};
		const nested = executor.wrap(child, {
			definition: createToolDefinitionFromAgentTool(child),
			sourceInfo: createSyntheticSourceInfo("<test:child>", { source: "test" }),
		});
		body.mockImplementationOnce(() => nested.execute("root/1", { value: "nested" }));
		await wrapped.execute("root", { value: "root" });
		expect(permissions[1]).toMatchObject({ parentToolCallId: "root", ancestors: ["root"] });
		expect(beforeDispatch).toHaveBeenCalledExactlyOnceWith("root");
	});
	it("preserves Pi behavior when no final policy is composed", async () => {
		const authorize = vi.fn();
		const { wrapped, manager, beforeDispatch } = create({ hasPolicy: () => false, authorize });
		await wrapped.execute("call", { value: "value" });
		expect(authorize).not.toHaveBeenCalled();
		expect(beforeDispatch).toHaveBeenCalledExactlyOnceWith("call");
		expect(replayToolInvocations(manager.getBranch()).size).toBe(0);
	});
});
