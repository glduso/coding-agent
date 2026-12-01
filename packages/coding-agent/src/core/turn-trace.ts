/** Rebuild per-turn behavior traces from canonical Session events; traces never authorize execution. */
import { existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { EXECUTION_EVENT, type ExecutionEvent, parseExecutionEvent } from "./execution-events.ts";
import type { ReadonlySessionManager, SessionEntry } from "./session-manager.ts";
import {
	isUncertainToolResult,
	parseToolJournalEntry,
	replayToolInvocations,
	type ToolEffect,
} from "./tool-journal.ts";

export interface TraceItem {
	entryId: string;
	timestamp: string;
	kind: "execution" | "message" | "state";
	label: string;
	preview?: string;
	data?: unknown;
}

export interface TraceTool {
	attemptId: string;
	callId: string;
	parentToolCallId?: string;
	name: string;
	effect: ToolEffect;
	input: unknown;
	status: "denied" | "approved" | "not_started" | "running" | "ok" | "error" | "reviewed" | "interrupted";
	reason?: string;
	durationMs: number | null;
}

export interface TurnTrace {
	version: 1;
	id: string;
	turn: number;
	sessionId: string;
	sessionFile?: string;
	startEntryId: string;
	endEntryId?: string;
	startedAt: string;
	endedAt?: string;
	status: "running" | Extract<ExecutionEvent, { type: "turn/end" }>["reason"];
	durationMs: number;
	stepCount: number;
	usage: { input: number; output: number; cacheRead: number; cacheWrite: number; costUsd: number };
	context: TraceItem[];
	events: TraceItem[];
	tools: TraceTool[];
}

/** Project only the selected branch; start/end entry IDs preserve identity across forks and rewinds. */
export function buildTurnTraces(manager: ReadonlySessionManager): TurnTrace[] {
	const entries = manager.getBranch();
	const invocations = replayToolInvocations(entries);
	const settlementTimes = new Map<string, string>();
	for (const entry of entries) {
		const event = parseToolJournalEntry(entry);
		if (event?.kind === "settled" || event?.kind === "reviewed")
			settlementTimes.set(event.attemptId, entry.timestamp);
	}
	const traces: TurnTrace[] = [];
	let current: TurnTrace | undefined;
	let startPosition = 0;
	let pendingContext: TraceItem[] = [];
	const latestState = new Map<string, TraceItem>();
	let nativeCalls = new Map<string, TraceTool & { startedAt: string }>();
	for (const [position, entry] of entries.entries()) {
		const execution =
			entry.type === "custom" && entry.customType === EXECUTION_EVENT ? parseExecutionEvent(entry.data) : undefined;
		if (execution?.type === "turn/start") {
			startPosition = position;
			nativeCalls = new Map();
			current = {
				version: 1,
				id: `${manager.getSessionId()}:${entry.id}`,
				turn: execution.turn,
				sessionId: manager.getSessionId(),
				sessionFile: manager.getSessionFile(),
				startEntryId: entry.id,
				startedAt: entry.timestamp,
				status: "running",
				durationMs: 0,
				stepCount: 0,
				usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, costUsd: 0 },
				context: [
					...new Map([...latestState.values(), ...pendingContext].map((item) => [item.entryId, item])).values(),
				],
				events: [],
				tools: [],
			};
			pendingContext = [];
			traces.push(current);
		}
		const item = traceItem(entry, execution);
		if (current && item) current.events.push(item);
		else if (item && entry.type === "custom" && entry.customType.startsWith("harness.")) pendingContext.push(item);
		if (
			item &&
			entry.type === "custom" &&
			(entry.customType === "harness.intent.v1" || entry.customType === "harness.task.v1")
		)
			latestState.set(entry.customType, item);
		if (!current) continue;
		if (entry.type === "message" && entry.message.role === "assistant") {
			for (const call of entry.message.content) {
				if (call.type === "toolCall")
					nativeCalls.set(call.id, {
						attemptId: call.id,
						callId: call.id,
						name: call.name,
						effect: "unknown",
						input: call.arguments,
						status: "not_started",
						durationMs: null,
						startedAt: entry.timestamp,
					});
			}
		}
		if (execution?.type === "tool/call") {
			const call = nativeCalls.get(execution.callId);
			if (call) call.status = "running";
		}
		if (entry.type === "message" && entry.message.role === "toolResult") {
			const call = nativeCalls.get(entry.message.toolCallId);
			if (call) {
				call.status = isUncertainToolResult(entry) ? "interrupted" : entry.message.isError ? "error" : "ok";
				call.durationMs = Math.max(0, Date.parse(entry.timestamp) - Date.parse(call.startedAt));
			}
		}
		if (execution?.type === "step/start") current.stepCount++;
		if (entry.type === "message" && (entry.message.role === "assistant" || entry.message.role === "toolResult")) {
			const usage = entry.message.usage;
			if (usage) {
				current.usage.input += usage.input;
				current.usage.output += usage.output;
				current.usage.cacheRead += usage.cacheRead;
				current.usage.cacheWrite += usage.cacheWrite;
				current.usage.costUsd += usage.cost.total;
			}
		}
		if (execution?.type === "turn/end" || position === entries.length - 1) {
			if (execution?.type === "turn/end") {
				current.status = execution.reason;
				current.endEntryId = entry.id;
				current.endedAt = entry.timestamp;
			}
			current.durationMs = Math.max(
				0,
				(current.endedAt ? Date.parse(current.endedAt) : Date.now()) - Date.parse(current.startedAt),
			);
			for (const [attemptId, invocation] of invocations) {
				if (invocation.position < startPosition || invocation.position > position) continue;
				const decision = invocation.decision;
				const endedAt = settlementTimes.get(attemptId);
				let status: TraceTool["status"];
				if (!decision.allowed) status = "denied";
				else if (invocation.reviewed) status = "reviewed";
				else if (invocation.settled) status = invocation.isError ? "error" : "ok";
				else if (current.status === "running") status = invocation.dispatched ? "running" : "approved";
				else status = invocation.dispatched ? "interrupted" : "not_started";
				current.tools.push({
					attemptId,
					callId: decision.callId,
					parentToolCallId: decision.parentToolCallId,
					name: decision.toolName,
					effect: decision.effect,
					input: decision.input,
					reason: decision.reason,
					status,
					durationMs: endedAt
						? Math.max(0, Date.parse(endedAt) - Date.parse(entries[invocation.position].timestamp))
						: null,
				});
			}
			// Plain Pi SDK sessions may have no permission journal; retain their native call/result pairs too.
			const journaledCalls = new Set(current.tools.map((tool) => tool.callId));
			for (const { startedAt: _startedAt, ...call } of nativeCalls.values()) {
				if (!journaledCalls.has(call.callId))
					current.tools.push({
						...call,
						status: call.status === "running" && current.status !== "running" ? "interrupted" : call.status,
					});
			}
			if (execution?.type === "turn/end") current = undefined;
		}
	}
	return traces;
}

/** Human-readable timeline; full message bodies remain addressable by Session entry ID. */
export function renderTurnTrace(trace: TurnTrace): string {
	const lines = [
		`# Turn ${trace.turn} 执行 Trace`,
		"",
		`- Trace ID：${trace.id}`,
		`- 状态：${trace.status}`,
		`- 开始：${trace.startedAt}`,
		`- 结束：${trace.endedAt ?? "运行中"}`,
		`- 耗时：${trace.durationMs} ms`,
		`- Step 数：${trace.stepCount}`,
		`- Session：${trace.sessionFile ?? trace.sessionId}`,
		"",
		"模型用量仅统计本 turn 中已持久化的 assistant/tool 消息；不含独立意图分类请求。completed 表示本轮结束，不代表编码任务已完成。消息正文为预览，完整内容请按 entryId 查阅 Session。",
		"",
		"## 工具调用",
		"",
		"| 工具 | callId | 父调用 | 状态 | 日志耗时（决定至结算） |",
		"| --- | --- | --- | --- | --- |",
		...trace.tools.map(
			(tool) =>
				`| ${tool.name} | ${tool.callId} | ${tool.parentToolCallId ?? "—"} | ${tool.status} | ${tool.durationMs ?? "—"} ms |`,
		),
		"",
		"## Turn 前置上下文",
		"",
		...trace.context.map(formatItem),
		"",
		"## 行为时间线",
		"",
		...trace.events.map(formatItem),
		"",
	];
	return lines.join("\n");
}

/** Save one derived trace, preserving alternate completed branches under different end-entry names. */
export function writeTurnTrace(trace: TurnTrace): string | undefined {
	if (!trace.sessionFile) return undefined;
	const directory = `${trace.sessionFile}.traces`;
	mkdirSync(directory, { recursive: true });
	const stem = `turn-${String(trace.turn).padStart(4, "0")}-${trace.startEntryId}`;
	const path = join(directory, `${stem}-${trace.endEntryId ?? "running"}`);
	for (const [extension, content] of [
		["json", JSON.stringify(trace, null, 2)],
		["md", renderTurnTrace(trace)],
	]) {
		const target = `${path}.${extension}`;
		writeFileSync(`${target}.tmp`, content, { mode: 0o600 });
		renameSync(`${target}.tmp`, target);
		const livePath = join(directory, `${stem}-running.${extension}`);
		if (trace.endEntryId && existsSync(livePath)) unlinkSync(livePath);
	}
	return `${path}.md`;
}

/** A failed diagnostic export must not change task permission, execution or recovery behavior. */
export class TurnTraceRecorder {
	private readonly manager: ReadonlySessionManager;
	constructor(manager: ReadonlySessionManager) {
		this.manager = manager;
	}
	refresh(): void {
		if (!this.manager.getSessionFile()) return;
		try {
			const trace = buildTurnTraces(this.manager).at(-1);
			if (trace) writeTurnTrace(trace);
		} catch (error) {
			process.emitWarning(error instanceof Error ? error.message : String(error), { code: "PI_TRACE_WRITE_FAILED" });
		}
	}
}

function traceItem(entry: SessionEntry, execution?: ExecutionEvent): TraceItem | undefined {
	const base = { entryId: entry.id, timestamp: entry.timestamp };
	if (execution) return { ...base, kind: "execution", label: execution.type, data: execution };
	if (entry.type === "custom" && entry.customType.startsWith("harness."))
		return { ...base, kind: "state", label: entry.customType, data: entry.data };
	if (entry.type !== "message") return undefined;
	const message = entry.message;
	if (message.role !== "user" && message.role !== "assistant" && message.role !== "toolResult") return undefined;
	return {
		...base,
		kind: "message",
		label: message.role,
		preview: contentText(message.content).slice(0, 4000),
		data:
			message.role === "assistant"
				? {
						model: message.model,
						stopReason: message.stopReason,
						error: message.errorMessage,
						calls: message.content.filter((part) => part.type === "toolCall"),
					}
				: message.role === "toolResult"
					? { callId: message.toolCallId, tool: message.toolName, isError: message.isError }
					: undefined,
	};
}

function formatItem(item: TraceItem): string {
	return `### ${item.timestamp} · ${item.label}\n\nentryId: ${item.entryId}\n\n${item.preview ?? ""}\n\n${item.data === undefined ? "" : `\`\`\`json\n${JSON.stringify(item.data, null, 2)}\n\`\`\``}\n`;
}
