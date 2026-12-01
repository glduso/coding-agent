/** Harness-style execution boundaries and interrupted-tool repair over Pi's canonical session tree. */
import type { ToolCall, ToolResultMessage } from "@earendil-works/pi-ai";
import { EXECUTION_EVENT, type ExecutionEvent, parseExecutionEvent } from "./execution-events.ts";
import type { SessionAppend, SessionEntry, SessionManager } from "./session-manager.ts";
import { replayToolInvocations } from "./tool-journal.ts";
import { TurnTraceRecorder } from "./turn-trace.ts";

export { EXECUTION_EVENT, type ExecutionEvent } from "./execution-events.ts";

interface PendingCall {
	call: ToolCall;
	started: boolean;
	entryId: string;
}

interface ExecutionState {
	nextTurn: number;
	turn: number | null;
	turnEntryId: string | null;
	step: number | null;
	nextStep: number;
	pending: Map<string, PendingCall>;
}

/** Records lifecycle facts without duplicating Pi's assistant messages or tool results. */
export class SessionExecution {
	private readonly manager: SessionManager;
	private state: ExecutionState;
	private readonly trace: TurnTraceRecorder;
	private recoveryNeedsFlush = false;

	constructor(manager: SessionManager) {
		this.manager = manager;
		this.state = replay(manager.getBranch());
		this.trace = new TurnTraceRecorder(manager);
	}

	/** Append missing results and interrupted boundaries before exposing a resumed context. Never runs tools. */
	recover(): boolean {
		this.manager.prepareForWrite();
		if (this.recoveryNeedsFlush) {
			this.manager.flush();
			this.recoveryNeedsFlush = false;
			this.trace.refresh();
		}
		this.state = replay(this.manager.getBranch());
		if (this.state.turn === null) return false;
		const drafts = this.missingResults();
		if (this.state.step !== null) {
			drafts.push(eventDraft({ type: "step/end", turn: this.state.turn, step: this.state.step }));
		}
		const origin = this.state.turnEntryId ? this.manager.getForkOrigin(this.state.turnEntryId) : undefined;
		drafts.push(eventDraft({ type: "turn/end", turn: this.state.turn, reason: origin ? "forked" : "interrupted" }));
		this.manager.appendEntriesBatch(drafts);
		this.recoveryNeedsFlush = true;
		this.manager.flush();
		this.recoveryNeedsFlush = false;
		this.state = replay(this.manager.getBranch());
		this.trace.refresh();
		return true;
	}

	/** Open one low-level Pi run; retries may create a later run within the same application task. */
	startTurn(): void {
		this.recover();
		const turn = this.state.nextTurn;
		this.append({ type: "turn/start", turn });
		this.state = {
			nextTurn: turn + 1,
			turn,
			turnEntryId: this.manager.getLeafId(),
			step: null,
			nextStep: 0,
			pending: new Map(),
		};
	}

	/** Open one model/tool iteration. */
	startStep(): void {
		if (this.state.turn === null || this.state.step !== null) throw new Error("Invalid execution step start");
		const step = this.state.nextStep;
		this.append({ type: "step/start", turn: this.state.turn, step });
		this.state.step = step;
		this.state.nextStep = step + 1;
		this.trace.refresh();
	}

	/** Track finalized native messages for live error repair; they remain stored only by Pi. */
	observeMessage(entry: SessionEntry): void {
		observeMessage(this.state, entry);
		this.trace.refresh();
	}

	/** Commit the start marker and all preceding messages before a model-issued tool can execute. */
	beforeTool(callId: string): void {
		if (this.state.turn === null || this.state.step === null) throw new Error("Tool call outside execution step");
		this.append({ type: "tool/call", turn: this.state.turn, step: this.state.step, callId });
		this.manager.flush();
		const pending = this.state.pending.get(callId);
		if (pending) pending.started = true;
		this.trace.refresh();
	}

	/** Close a completed or failed iteration, pairing any unanswered calls first. */
	endStep(): void {
		if (this.state.turn === null || this.state.step === null) return;
		this.manager.appendEntriesBatch([
			...this.missingResults(),
			eventDraft({ type: "step/end", turn: this.state.turn, step: this.state.step }),
		]);
		this.state.step = null;
		this.state.pending.clear();
		this.trace.refresh();
	}

	/** Close a low-level run and make its complete prefix durable. */
	endTurn(reason: "completed" | "aborted" | "error"): void {
		if (this.state.turn === null) return;
		this.endStep();
		this.append({ type: "turn/end", turn: this.state.turn, reason });
		this.manager.flush();
		this.state.turn = null;
		this.trace.refresh();
	}

	private append(event: ExecutionEvent): void {
		this.manager.appendCustomEntry(EXECUTION_EVENT, event);
	}

	private missingResults(): SessionAppend[] {
		if (!this.state.pending.size) return [];
		const timestamp = Date.now();
		const effects = new Map(
			[...replayToolInvocations(this.manager.getBranch()).values()].map(({ decision }) => [
				decision.callId,
				decision.effect,
			]),
		);
		return [...this.state.pending.values()].map(({ call, started, entryId }) => {
			const origin = this.manager.getForkOrigin(entryId);
			const effect = effects.get(call.id);
			// Only recorded read/control classification proves a pending inherited call has no external effects.
			const needsReview = origin !== undefined && effect !== "read" && effect !== "control";
			const code = started ? "TOOL_OUTCOME_UNKNOWN" : "TOOL_NOT_STARTED";
			let text = started
				? `${code}: 执行被中断，未记录持久化结果。操作可能已经生效。重试任何带有外部效果的操作前，先核查外部状态。`
				: `${code}: 执行在持久化记录工具启动之前被中断。`;
			if (origin) {
				const recorded = started ? "记录了启动但没有结果" : "没有启动记录";
				text = `${code}: 继承的历史${recorded}。源分支可能在分叉点之后执行过此调用。重试前先核查外部状态。\n来源：${JSON.stringify(origin)}`;
				if (needsReview)
					text += `\nTOOL_FORK_REVIEW_REQUIRED: 检查外部效果，然后执行 /task resolve-call ${call.id}`;
			}
			const message: ToolResultMessage = {
				role: "toolResult",
				toolCallId: call.id,
				toolName: call.name,
				isError: true,
				content: [
					{
						type: "text",
						text,
					},
				],
				timestamp,
				details: {
					recovery: { code, cause: origin ? "forked" : "interrupted", origin: origin ? { ...origin } : null },
				},
			};
			return { type: "message", message };
		});
	}
}

function eventDraft(event: ExecutionEvent): SessionAppend {
	return { type: "custom", customType: EXECUTION_EVENT, data: event };
}

function replay(entries: readonly SessionEntry[]): ExecutionState {
	const state: ExecutionState = {
		nextTurn: 0,
		turn: null,
		turnEntryId: null,
		step: null,
		nextStep: 0,
		pending: new Map(),
	};
	if (
		entries[0]?.parentId &&
		entries.some((entry) => entry.type === "custom" && entry.customType.startsWith("harness.execution."))
	) {
		throw new Error("Execution history has a missing parent entry");
	}
	for (const entry of entries) {
		if (
			entry.type === "custom" &&
			entry.customType.startsWith("harness.execution.") &&
			entry.customType !== EXECUTION_EVENT
		) {
			throw new Error("Unsupported execution event version");
		}
		if (entry.type !== "custom" || entry.customType !== EXECUTION_EVENT) {
			observeMessage(state, entry);
			continue;
		}
		const event = parseExecutionEvent(entry.data);
		switch (event.type) {
			case "turn/start":
				if (state.turn !== null || event.turn < state.nextTurn) throw new Error("Invalid execution turn start");
				state.turn = event.turn;
				state.turnEntryId = entry.id;
				state.nextTurn = event.turn + 1;
				state.nextStep = 0;
				state.pending.clear();
				break;
			case "step/start":
				if (state.turn !== event.turn || state.step !== null || event.step !== state.nextStep) {
					throw new Error("Invalid execution step start");
				}
				state.step = event.step;
				state.nextStep = event.step + 1;
				break;
			case "tool/call": {
				if (state.turn !== event.turn || state.step !== event.step) throw new Error("Invalid execution tool start");
				const pending = state.pending.get(event.callId);
				if (!pending) throw new Error("Execution tool start has no assistant request");
				pending.started = true;
				break;
			}
			case "step/end":
				if (state.turn !== event.turn || state.step !== event.step || state.pending.size > 0) {
					throw new Error("Invalid execution step end");
				}
				state.step = null;
				break;
			case "turn/end":
				if (state.turn !== event.turn || state.step !== null) throw new Error("Invalid execution turn end");
				state.turn = null;
				state.pending.clear();
				break;
		}
	}
	return state;
}

function observeMessage(state: ExecutionState, entry: SessionEntry): void {
	if (state.step === null || entry.type !== "message") return;
	const message = entry.message;
	if (message.role === "assistant") {
		for (const block of message.content) {
			if (block.type === "toolCall") state.pending.set(block.id, { call: block, started: false, entryId: entry.id });
		}
	} else if (message.role === "toolResult") {
		state.pending.delete(message.toolCallId);
	}
}
