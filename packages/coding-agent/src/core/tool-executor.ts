/** Final tool dispatch gate, adapted from Harness's snapshot / approval / guard / dispatch ordering. */
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";
import { type JsonObject, validateToolArguments } from "@earendil-works/pi-ai";
import type { RegisteredTool, ToolPermissionEvent, ToolPermissionEventResult } from "./extensions/types.ts";
import type { SessionManager } from "./session-manager.ts";
import { TOOL_EVENT, type ToolJournalEvent } from "./tool-journal.ts";

export interface ToolExecutorHost {
	manager: SessionManager;
	hasPolicy(): boolean;
	authorize(event: ToolPermissionEvent): Promise<ToolPermissionEventResult>;
	isCurrent(tool: RegisteredTool): boolean;
	beforeDispatch(callId: string): void;
}

/** Wrap Pi's resolved tools once; its own loop retains scheduling, result hooks and message persistence. */
export class ToolExecutor {
	private readonly host: ToolExecutorHost;
	private readonly scope = new AsyncLocalStorage<readonly string[]>();
	constructor(host: ToolExecutorHost) {
		this.host = host;
	}

	wrap(tool: AgentTool, registered: RegisteredTool): AgentTool {
		return {
			...tool,
			execute: async (callId, args, signal, onUpdate) => {
				signal?.throwIfAborted();
				const ancestors = this.scope.getStore() ?? [];
				const tracked = this.host.hasPolicy();
				let input = args;
				const attemptId = randomUUID();
				if (tracked) {
					// The extension-mutable input is a trust boundary. Reuse Pi's schema validation and detached copy.
					input = validateToolArguments(tool, {
						type: "toolCall",
						id: callId,
						name: tool.name,
						arguments: args as JsonObject,
					});
					const decision = await this.host
						.authorize({
							type: "tool_permission",
							toolCallId: callId,
							toolName: tool.name,
							parentToolCallId: ancestors.at(-1),
							ancestors,
							// Pi's tool schema requires an object; validation above owns this narrowing.
							input: structuredClone(input) as Record<string, unknown>,
							definition: registered.definition,
							sourceInfo: registered.sourceInfo,
							signal,
						})
						.catch(
							(error: unknown): ToolPermissionEventResult => ({
								block: true,
								effect: "unknown",
								reason: error instanceof Error ? error.message : String(error),
							}),
						);
					this.append({
						kind: "decision",
						attemptId,
						callId,
						toolName: tool.name,
						source: registered.sourceInfo.path,
						parentToolCallId: ancestors.at(-1),
						effect: decision.effect ?? "unknown",
						allowed: !decision.block,
						reason: decision.reason,
						input,
					});
					if (decision.block) throw new Error(decision.reason || "Tool permission denied");
				}
				signal?.throwIfAborted();
				if (!this.host.isCurrent(registered))
					throw new Error("Tool changed during permission evaluation; retry the current definition");
				if (tracked) this.append({ kind: "dispatch", attemptId });
				if (ancestors.length === 0) this.host.beforeDispatch(callId);
				let result: AgentToolResult<unknown>;
				try {
					result = await this.scope.run([...ancestors, callId], () =>
						tool.execute(callId, input, signal, onUpdate),
					);
				} catch (error) {
					if (tracked) this.append({ kind: "settled", attemptId, isError: true });
					throw error;
				}
				if (tracked) this.append({ kind: "settled", attemptId, isError: result.isError === true });
				return result;
			},
		};
	}

	private append(event: ToolJournalEvent): void {
		this.host.manager.appendCustomEntry(TOOL_EVENT, event);
		this.host.manager.flush();
	}
}
