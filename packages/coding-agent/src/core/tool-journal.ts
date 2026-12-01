/** Durable permission, dispatch and settlement facts for direct and nested tool invocations. */

import type { ToolResultMessage } from "@earendil-works/pi-ai";
import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import type { SessionEntry, SessionManager } from "./session-manager.ts";

export const TOOL_EVENT = "harness.tool.v1";
const text = Type.String({ minLength: 1 });
const effectSchema = Type.Union([
	Type.Literal("read"),
	Type.Literal("write"),
	Type.Literal("execute"),
	Type.Literal("control"),
	Type.Literal("unknown"),
]);
export type ToolEffect = Static<typeof effectSchema>;
const schema = Type.Union([
	Type.Object({
		kind: Type.Literal("decision"),
		attemptId: text,
		callId: text,
		toolName: text,
		source: Type.Optional(text),
		parentToolCallId: Type.Optional(text),
		effect: effectSchema,
		allowed: Type.Boolean(),
		reason: Type.Optional(Type.String()),
		input: Type.Unknown(),
	}),
	Type.Object({ kind: Type.Literal("dispatch"), attemptId: text }),
	Type.Object({ kind: Type.Literal("settled"), attemptId: text, isError: Type.Boolean() }),
	Type.Object({ kind: Type.Literal("reviewed"), attemptId: text }),
	Type.Object({ kind: Type.Literal("result_reviewed"), callId: text }),
]);
export type ToolJournalEvent = Static<typeof schema>;
export interface ToolInvocation {
	decision: Extract<ToolJournalEvent, { kind: "decision" }>;
	position: number;
	dispatched: boolean;
	settled: boolean;
	isError?: boolean;
	reviewed: boolean;
}

/** Validate stored transitions and reconstruct invocation outcomes from the selected branch. */
export function replayToolInvocations(entries: readonly SessionEntry[]): Map<string, ToolInvocation> {
	return replayJournal(entries).invocations;
}

/** Identify inherited effects that need inspection even when a current file hash matches. */
export function requiresForkReview(message: ToolResultMessage): boolean {
	return (
		message.isError &&
		message.content.some((part) => part.type === "text" && part.text.includes("\nTOOL_FORK_REVIEW_REQUIRED:"))
	);
}

/** Recognize pending outcomes across both ordinary interruption and inherited fork requests. */
export function isUncertainToolResult(
	entry: SessionEntry,
): entry is SessionEntry & { type: "message"; message: ToolResultMessage } {
	return (
		entry.type === "message" &&
		entry.message.role === "toolResult" &&
		entry.message.isError &&
		(entry.message.content.some((part) => part.type === "text" && part.text.startsWith("TOOL_OUTCOME_UNKNOWN:")) ||
			requiresForkReview(entry.message))
	);
}

/** Keep unresolved native results even when the tool journal already contains a settlement. */
export function unreviewedToolResults(entries: readonly SessionEntry[]): Map<string, ToolResultMessage> {
	return replayJournal(entries).unknownResults;
}

function replayJournal(entries: readonly SessionEntry[]) {
	const invocations = new Map<string, ToolInvocation>();
	const unknownResults = new Map<string, ToolResultMessage>();
	for (const [position, entry] of entries.entries()) {
		if (isUncertainToolResult(entry)) unknownResults.set(entry.message.toolCallId, entry.message);
		const event = parseToolJournalEntry(entry);
		if (!event) continue;
		if (event.kind === "result_reviewed") {
			if (!unknownResults.delete(event.callId)) throw new Error("Tool result review has no interrupted result");
			continue;
		}
		if (event.kind === "decision") {
			if (invocations.has(event.attemptId)) throw new Error("Duplicate tool permission decision");
			invocations.set(event.attemptId, {
				decision: event,
				position,
				dispatched: false,
				settled: false,
				reviewed: false,
			});
			continue;
		}
		const invocation = invocations.get(event.attemptId);
		if (!invocation?.decision.allowed) throw new Error("Tool event has no allowed decision");
		switch (event.kind) {
			case "dispatch":
				if (invocation.dispatched) throw new Error("Duplicate tool dispatch");
				invocation.dispatched = true;
				break;
			case "settled":
				if (!invocation.dispatched || invocation.settled || invocation.reviewed)
					throw new Error("Tool settlement has no pending dispatch");
				invocation.settled = true;
				invocation.isError = event.isError;
				break;
			case "reviewed":
				if (!invocation.dispatched || invocation.settled || invocation.reviewed)
					throw new Error("Tool review has no interrupted dispatch");
				invocation.reviewed = true;
				break;
		}
	}
	return { invocations, unknownResults };
}

/** Parse only this journal's entries; unsupported versions fail closed at the file trust boundary. */
export function parseToolJournalEntry(entry: SessionEntry): ToolJournalEvent | undefined {
	if (entry.type !== "custom" || !entry.customType.startsWith("harness.tool.")) return undefined;
	if (entry.customType !== TOOL_EVENT || !Check(schema, entry.data))
		throw new Error("Invalid or unsupported tool event");
	return entry.data;
}

/** Refuse further effects until interrupted dispatches have been inspected; active ancestors are still running. */
export function assertToolEffectsReviewed(manager: SessionManager, exemptCalls: readonly string[] = []): void {
	const pending = pendingToolCalls(manager.getBranch(), exemptCalls);
	if (pending.length)
		throw new Error(`Inspect interrupted call ${pending[0].callId}, then /task resolve-call ${pending[0].callId}`);
}

/** One recovery projection for authorization and context, including sessions without a coding task. */
export function pendingToolCalls(entries: readonly SessionEntry[], exemptCalls: readonly string[] = []) {
	const { invocations, unknownResults } = replayJournal(entries);
	const pending = new Map<string, { callId: string; toolName: string; parentToolCallId?: string }>();
	for (const invocation of invocations.values()) {
		const { decision } = invocation;
		if (
			invocation.dispatched &&
			!invocation.settled &&
			!invocation.reviewed &&
			decision.effect !== "read" &&
			decision.effect !== "control" &&
			!exemptCalls.includes(decision.callId)
		) {
			pending.set(decision.callId, {
				callId: decision.callId,
				toolName: decision.toolName,
				parentToolCallId: decision.parentToolCallId,
			});
		}
	}
	for (const message of unknownResults.values()) {
		// A file matching its old hash cannot rule out a later effect from the still-running source branch.
		if (requiresForkReview(message) || !exemptCalls.includes(message.toolCallId))
			pending.set(message.toolCallId, {
				callId: message.toolCallId,
				toolName: message.toolName,
				parentToolCallId: undefined,
			});
	}
	return [...pending.values()];
}

/** Record human inspection of exactly one interrupted invocation, including nested calls without native results. */
export function reviewToolInvocation(manager: SessionManager, callId: string): boolean {
	const { invocations, unknownResults } = replayJournal(manager.getBranch());
	const pending = [...invocations.values()].filter(
		(invocation) =>
			invocation.decision.callId === callId && invocation.dispatched && !invocation.settled && !invocation.reviewed,
	);
	const unknown = unknownResults.has(callId);
	if (!pending.length && !unknown) return false;
	if (pending.length > 1) throw new Error("Ambiguous interrupted call ID");
	// Validate both representations before accepting either; task ownership is irrelevant to human inspection.
	const events: ToolJournalEvent[] = pending.map((invocation) => ({
		kind: "reviewed",
		attemptId: invocation.decision.attemptId,
	}));
	if (unknown) events.push({ kind: "result_reviewed", callId });
	manager.appendEntriesBatch(events.map((data) => ({ type: "custom", customType: TOOL_EVENT, data })));
	manager.flush();
	return true;
}
