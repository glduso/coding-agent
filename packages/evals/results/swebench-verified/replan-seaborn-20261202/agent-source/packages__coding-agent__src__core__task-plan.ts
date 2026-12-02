/** Durable plan approvals, item progress, and verification evidence on the active Pi session branch. */
import { randomUUID } from "node:crypto";
import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import type { SessionEntry, SessionManager } from "./session-manager.ts";
import {
	isUncertainToolResult,
	parseToolJournalEntry,
	replayToolInvocations,
	requiresForkReview,
	reviewToolInvocation,
	unreviewedToolResults,
} from "./tool-journal.ts";

export const TASK_EVENT = "harness.task.v1";
const text = Type.String({ minLength: 1 });
const requiredCheckSchema = Type.Object({
	id: text,
	title: text,
	executable: text,
	args: Type.Array(Type.String()),
});
export const planSchema = Type.Object({
	title: text,
	items: Type.Array(Type.Object({ title: text, doneWhen: text }), { minItems: 1, maxItems: 30 }),
	// Optional on stored plans: existing sessions keep their original completion contract.
	checks: Type.Optional(Type.Array(requiredCheckSchema, { minItems: 1, maxItems: 20 })),
});
export type PlanInput = Static<typeof planSchema>;
const hash = Type.Union([Type.String({ pattern: "^[a-f0-9]{64}$" }), Type.Null()]);
const fileSchema = Type.Object({
	id: text,
	callId: text,
	path: text,
	before: hash,
	expected: hash,
});
const eventSchema = Type.Union([
	Type.Object({ kind: Type.Literal("created"), taskId: text, request: text }),
	Type.Object({ kind: Type.Literal("plan"), taskId: text, revision: Type.Integer({ minimum: 1 }), plan: planSchema }),
	Type.Object({ kind: Type.Literal("approved"), taskId: text, revision: Type.Integer({ minimum: 1 }) }),
	Type.Object({ kind: Type.Literal("revise"), taskId: text }),
	Type.Object({ kind: Type.Literal("cancelled"), taskId: text }),
	Type.Object({ kind: Type.Literal("item_started"), taskId: text, index: Type.Integer({ minimum: 0 }) }),
	Type.Object({
		kind: Type.Literal("item_completed"),
		taskId: text,
		index: Type.Integer({ minimum: 0 }),
		evidence: Type.Array(text, { minItems: 1 }),
		// Optional on the persisted wire so historical sessions remain replayable.
		assessment: Type.Optional(text),
	}),
	Type.Object({ kind: Type.Literal("file_intent"), taskId: text, file: fileSchema }),
	Type.Object({
		kind: Type.Literal("file_resolved"),
		taskId: text,
		id: text,
		outcome: Type.Union([
			Type.Literal("applied"),
			Type.Literal("not_applied"),
			Type.Literal("conflict"),
			Type.Literal("reviewed"),
		]),
		hash,
	}),
	Type.Object({ kind: Type.Literal("call_reviewed"), taskId: text, callId: text }),
	Type.Object({
		kind: Type.Literal("check_started"),
		taskId: text,
		callId: text,
		executable: text,
		args: Type.Array(Type.String()),
		checkId: Type.Optional(text),
	}),
	Type.Object({ kind: Type.Literal("check_finished"), taskId: text, callId: text, passed: Type.Boolean() }),
	Type.Object({ kind: Type.Literal("completed"), taskId: text, summary: text }),
]);
type TaskEvent = Static<typeof eventSchema>;
export type FileIntent = Static<typeof fileSchema>;
export interface TaskFile extends FileIntent {
	position: number;
	outcome?: "applied" | "not_applied" | "conflict" | "reviewed";
	observed?: string | null;
}
export interface TaskPlan {
	id: string;
	taskStart: number;
	request: string;
	phase: "planning" | "awaiting_approval" | "executing" | "verifying" | "completed" | "cancelled";
	revision: number;
	approvedRevision?: number;
	title: string;
	items: Array<{
		title: string;
		doneWhen: string;
		status: "pending" | "running" | "completed";
		evidence: string[];
		assessment?: string;
	}>;
	checks: Array<
		Static<typeof requiredCheckSchema> & {
			result?: { callId: string; passed: boolean; finished: boolean; changedAt: number };
		}
	>;
	/** Mutations and unclassified execution invalidate all required checks, not other required checks. */
	codeChangedAt: number;
	activeCheckId?: string;
	files: TaskFile[];
	reviewedCalls: string[];
	check?: { callId: string; passed: boolean; finished: boolean };
	summary?: string;
	/** Start of the active item's evidence range, in branch entries. */
	itemStart: number;
	/** Last operation that invalidated the final check, in branch entries. */
	changedAt: number;
	checkAt: number;
}

/** All state is derived from branch-local custom events; approval never comes from model prose. */
export class TaskPlanController {
	readonly manager: SessionManager;
	constructor(manager: SessionManager) {
		this.manager = manager;
	}

	get state(): TaskPlan | null {
		let state: TaskPlan | null = null;
		const branch = this.manager.getBranch();
		const invocations = replayToolInvocations(branch);
		for (const [position, entry] of branch.entries()) {
			const toolEvent = parseToolJournalEntry(entry);
			if (state && toolEvent?.kind === "result_reviewed") state.codeChangedAt = state.changedAt = position;
			if (state && (toolEvent?.kind === "dispatch" || toolEvent?.kind === "reviewed")) {
				const { decision } = invocations.get(toolEvent.attemptId)!;
				if (decision.effect === "write" || decision.effect === "execute" || decision.effect === "unknown") {
					state.changedAt = position;
					// Only exact approved verification commands can preserve earlier required results.
					if (
						decision.effect !== "execute" ||
						!isRequiredCheckInvocation(state, decision.toolName, decision.input)
					)
						state.codeChangedAt = position;
				}
			}
			if (entry.type !== "custom" || !entry.customType.startsWith("harness.task.")) continue;
			if (entry.customType !== TASK_EVENT || !Check(eventSchema, entry.data))
				throw new Error("Invalid or unsupported task event");
			const event = entry.data;
			validateTransition(state, event, branch, position);
			if (event.kind === "created") {
				state = {
					id: event.taskId,
					taskStart: position,
					request: event.request,
					phase: "planning",
					revision: 0,
					title: "",
					items: [],
					files: [],
					checks: [],
					codeChangedAt: position,
					reviewedCalls: [],
					itemStart: 0,
					changedAt: position,
					checkAt: -1,
				};
				continue;
			}
			if (!state || state.id !== event.taskId) throw new Error("Task event has no owning task");
			switch (event.kind) {
				case "plan":
					state.revision = event.revision;
					state.title = event.plan.title;
					state.items = event.plan.items.map((item) => ({ ...item, status: "pending", evidence: [] }));
					state.approvedRevision = undefined;
					state.phase = "awaiting_approval";
					state.check = undefined;
					state.checks = (event.plan.checks ?? []).map((check) => ({ ...check }));
					state.activeCheckId = undefined;
					break;
				case "approved":
					if (state.phase !== "awaiting_approval" || event.revision !== state.revision)
						throw new Error("Stale plan approval");
					state.approvedRevision = event.revision;
					state.phase = "executing";
					break;
				case "revise":
					state.phase = "planning";
					state.approvedRevision = undefined;
					break;
				case "cancelled":
					state.phase = "cancelled";
					break;
				case "item_started":
					state.items[event.index].status = "running";
					state.itemStart = position;
					state.changedAt = position;
					break;
				case "item_completed":
					state.items[event.index].status = "completed";
					state.items[event.index].evidence = event.evidence;
					state.items[event.index].assessment = event.assessment;
					if (state.items.every((item) => item.status === "completed")) state.phase = "verifying";
					break;
				case "file_intent":
					state.files.push({ ...event.file, position });
					state.codeChangedAt = state.changedAt = position;
					break;
				case "file_resolved": {
					const file = state.files.find((file) => file.id === event.id);
					if (!file) throw new Error("File resolution has no intent");
					file.outcome = event.outcome;
					file.observed = event.hash;
					state.codeChangedAt = state.changedAt = position;
					break;
				}
				case "call_reviewed":
					state.reviewedCalls.push(event.callId);
					state.codeChangedAt = state.changedAt = position;
					break;
				case "check_started": {
					state.check = { callId: event.callId, passed: false, finished: false };
					state.activeCheckId = event.checkId;
					if (event.checkId) {
						state.checks.find((check) => check.id === event.checkId)!.result = {
							callId: event.callId,
							passed: false,
							finished: false,
							changedAt: state.codeChangedAt,
						};
					} else state.codeChangedAt = position;
					break;
				}
				case "check_finished": {
					state.check = { callId: event.callId, passed: event.passed, finished: true };
					state.checkAt = position;
					const activeCheckId = state.activeCheckId;
					if (activeCheckId) {
						const result = state.checks.find((check) => check.id === activeCheckId)!.result!;
						result.passed = event.passed;
						result.finished = true;
					}
					break;
				}
				case "completed":
					state.phase = "completed";
					state.summary = event.summary;
					break;
			}
		}
		return state;
	}

	create(request: string): void {
		const current = this.state;
		if (current && current.phase !== "completed" && current.phase !== "cancelled")
			throw new Error("A task is already active");
		this.append({ kind: "created", taskId: randomUUID(), request });
	}

	submit(plan: PlanInput): void {
		const state = this.requireTask();
		if (state.phase !== "planning" && state.phase !== "executing" && state.phase !== "verifying")
			throw new Error("Plan cannot be submitted now");
		this.append({ kind: "plan", taskId: state.id, revision: state.revision + 1, plan });
	}

	approve(revision: number): void {
		const state = this.requireTask();
		if (state.phase !== "awaiting_approval" || state.revision !== revision)
			throw new Error("Plan changed; review the current version");
		this.append({ kind: "approved", taskId: state.id, revision });
	}

	revise(): void {
		this.append({ kind: "revise", taskId: this.requireTask().id });
	}
	cancel(): void {
		this.append({ kind: "cancelled", taskId: this.requireTask().id });
	}

	startItem(index: number): void {
		const state = this.assertExecutable();
		if (
			state.phase !== "executing" ||
			state.items.findIndex((item) => item.status !== "completed") !== index ||
			state.items[index]?.status !== "pending"
		) {
			throw new Error("Start the first pending plan item; continue a running item without restarting it");
		}
		this.append({ kind: "item_started", taskId: state.id, index });
	}

	completeItem(index: number, evidence: string[], assessment?: string): void {
		const state = this.assertExecutable();
		this.append({ kind: "item_completed", taskId: state.id, index, evidence, assessment });
	}

	assertExecutable(): TaskPlan {
		const state = this.requireTask();
		const branch = this.manager.getBranch();
		assertExecutableState(state, branch, branch.length);
		return state;
	}

	fileIntent(file: FileIntent): void {
		this.append({ kind: "file_intent", taskId: this.requireTask().id, file });
	}
	resolveFile(
		id: string,
		outcome: "applied" | "not_applied" | "conflict" | "reviewed",
		observed: string | null,
	): void {
		this.append({ kind: "file_resolved", taskId: this.requireTask().id, id, outcome, hash: observed });
	}
	reviewCall(callId: string): void {
		const state = this.requireTask();
		const result = unreviewedToolResults(this.manager.getBranch()).get(callId);
		if (result && requiresForkReview(result)) {
			// Fork reviews live with the invocation, so file reconciliation cannot silently grant continuation.
			reviewToolInvocation(this.manager, callId);
			return;
		}
		if (
			!this.manager
				.getBranch()
				.slice(state.taskStart + 1)
				.some((entry) => isUncertainToolResult(entry) && entry.message.toolCallId === callId)
		)
			throw new Error("Unknown interrupted call");
		this.append({ kind: "call_reviewed", taskId: state.id, callId });
	}

	startCheck(callId: string, executable: string, args: string[], checkId?: string): void {
		const state = this.assertExecutable();
		if (state.phase === "executing" && !state.items.some((item) => item.status === "running"))
			throw new Error("Start a plan item before running commands");
		this.append({ kind: "check_started", taskId: state.id, callId, executable, args, checkId });
	}
	endCheck(callId: string, passed: boolean): void {
		this.append({ kind: "check_finished", taskId: this.requireTask().id, callId, passed });
	}
	finish(summary: string): void {
		const state = this.assertExecutable();
		if (state.phase !== "verifying" || !state.check?.passed || state.checkAt <= state.changedAt)
			throw new Error("Complete all items and run a successful check after the last change");
		this.append({ kind: "completed", taskId: state.id, summary });
	}

	private requireTask(): TaskPlan {
		const state = this.state;
		if (!state || state.phase === "completed" || state.phase === "cancelled") throw new Error("No active task");
		return state;
	}
	private append(event: TaskEvent): void {
		// Strings, item counts and indexes are domain constraints not encoded by the SDK's TypeScript types.
		if (!Check(eventSchema, event)) throw new Error("Invalid task event");
		const branch = this.manager.getBranch();
		validateTransition(this.state, event, branch, branch.length);
		this.manager.appendCustomEntry(TASK_EVENT, event);
		this.manager.flush();
	}
}

/** List evidence accepted by item completion; callers must still assess relevance to doneWhen. */
export function collectTaskEvidence(
	state: TaskPlan | null,
	branch: readonly SessionEntry[],
): Array<{ callId: string; toolName: string }> {
	if (!state || !state.items.some((item) => item.status === "running")) return [];
	const invocations = new Map(
		[...replayToolInvocations(branch).values()]
			.filter(
				(invocation) =>
					invocation.position > state.itemStart &&
					invocation.dispatched &&
					invocation.settled &&
					!invocation.isError &&
					invocation.decision.effect !== "control",
			)
			.map((invocation) => [invocation.decision.callId, invocation]),
	);
	const evidence = new Map<string, string>();
	for (const entry of branch.slice(state.itemStart + 1)) {
		if (entry.type !== "message" || entry.message.role !== "toolResult" || entry.message.isError) continue;
		const { toolCallId, toolName } = entry.message;
		if (["read", "grep", "find", "ls", "run_check"].includes(toolName) || invocations.has(toolCallId))
			evidence.set(toolCallId, toolName);
	}
	for (const file of state.files) {
		if (file.position > state.itemStart && file.outcome === "applied")
			evidence.set(
				file.callId,
				evidence.get(file.callId) ?? invocations.get(file.callId)?.decision.toolName ?? "write/edit",
			);
	}
	return [...evidence].map(([callId, toolName]) => ({ callId, toolName }));
}

/** Apply the same preconditions to commands and stored events, using only evidence preceding the event. */
function validateTransition(
	state: TaskPlan | null,
	event: TaskEvent,
	branch: readonly SessionEntry[],
	position: number,
): void {
	if (event.kind === "created") {
		if (state && state.phase !== "completed" && state.phase !== "cancelled")
			throw new Error("A task is already active");
		return;
	}
	if (!state || state.id !== event.taskId) throw new Error("Task event has no owning task");
	if (state.phase === "completed" || state.phase === "cancelled")
		throw new Error("Task event follows a terminal task");
	const approved = () => assertExecutableState(state, branch, position);
	switch (event.kind) {
		case "plan":
			if (
				(state.phase !== "planning" && state.phase !== "executing" && state.phase !== "verifying") ||
				event.revision !== state.revision + 1
			)
				throw new Error("Invalid plan version or phase");
			if (new Set(event.plan.checks?.map((check) => check.id)).size !== (event.plan.checks?.length ?? 0))
				throw new Error("Required check IDs must be unique");
			break;
		case "approved":
			if (state.phase !== "awaiting_approval" || event.revision !== state.revision)
				throw new Error("Stale plan approval");
			break;
		case "item_started":
			approved();
			if (
				state.phase !== "executing" ||
				state.items.findIndex((item) => item.status !== "completed") !== event.index ||
				state.items[event.index]?.status !== "pending"
			)
				throw new Error("Start the first pending plan item; continue a running item without restarting it");
			break;
		case "item_completed": {
			approved();
			if (state.items[event.index]?.status !== "running") throw new Error("Plan item is not running");
			if (!event.evidence.length) throw new Error("Provide tool result evidence");
			const available = new Set(collectTaskEvidence(state, branch.slice(0, position)).map((entry) => entry.callId));
			for (const callId of event.evidence) {
				if (!available.has(callId))
					throw new Error(
						`No successful evidence for ${callId} in this plan item; use read_task_state.availableEvidence`,
					);
			}
			break;
		}
		case "file_intent":
			approved();
			if (
				!state.items.some((item) => item.status === "running") ||
				state.files.some((file) => file.id === event.file.id)
			)
				throw new Error("Invalid file intent: no running item or duplicate operation");
			break;
		case "file_resolved":
			if (!state.files.some((file) => file.id === event.id)) throw new Error("File resolution has no intent");
			break;
		case "check_started":
			approved();
			if (event.checkId && !isRequiredCheckInvocation(state, "run_check", event))
				throw new Error(
					"Required check must use its approved executable and exact args; revise the plan to change scope",
				);
			if (state.phase === "executing" && !state.items.some((item) => item.status === "running"))
				throw new Error("Start a plan item before running commands");
			break;
		case "check_finished":
			if (state.check?.callId !== event.callId || state.check.finished)
				throw new Error("Verification result has no matching start");
			break;
		case "completed":
			approved();
			for (const invocation of replayToolInvocations(branch.slice(0, position)).values()) {
				if (
					invocation.dispatched &&
					!invocation.settled &&
					!invocation.reviewed &&
					invocation.decision.effect !== "read" &&
					invocation.decision.effect !== "control" &&
					!state.files.some(
						(file) => file.callId === invocation.decision.callId && file.outcome && file.outcome !== "conflict",
					)
				)
					throw new Error("Inspect interrupted tool effects before completing the task");
			}
			if (
				state.phase !== "verifying" ||
				!state.items.every((item) => item.status === "completed") ||
				!state.check?.passed ||
				!state.check.finished ||
				state.checkAt <= state.changedAt
			)
				throw new Error("Complete all items and run a successful check after the last change");
			for (const check of state.checks) {
				if (!check.result?.finished || !check.result.passed || check.result.changedAt !== state.codeChangedAt)
					throw new Error(
						`Required check ${check.id} is missing, failed or stale; run every approved check after changes`,
					);
			}
			break;
		case "call_reviewed":
			if (
				!branch
					.slice(state.taskStart + 1, position)
					.some((entry) => isUncertainToolResult(entry) && entry.message.toolCallId === event.callId)
			)
				throw new Error("Unknown interrupted call");
			break;
		case "revise":
		case "cancelled":
			break;
	}
}

/** Only preceding recovery facts can authorize the next live or replayed transition. */
function assertExecutableState(state: TaskPlan, branch: readonly SessionEntry[], position: number): void {
	if ((state.phase !== "executing" && state.phase !== "verifying") || state.approvedRevision !== state.revision)
		throw new Error("An approved plan is required");
	if (state.files.some((file) => !file.outcome || file.outcome === "conflict"))
		throw new Error("Resolve uncertain file effects first with /task resolve <operation-id>");
	const unknownResults = unreviewedToolResults(branch.slice(0, position));
	for (const entry of branch.slice(state.taskStart + 1, position)) {
		if (!isUncertainToolResult(entry)) continue;
		const callId = entry.message.toolCallId;
		if (
			unknownResults.has(callId) &&
			!state.reviewedCalls.includes(callId) &&
			(requiresForkReview(entry.message) ||
				!state.files.some((file) => file.callId === callId && file.outcome && file.outcome !== "conflict"))
		)
			throw new Error(`Inspect interrupted call ${callId}, then /task resolve-call ${callId}`);
	}
}

const checkInvocationSchema = Type.Object({ checkId: text, executable: text, args: Type.Array(Type.String()) });

/** Journal inputs are a wire boundary; names and matching check IDs alone never grant freshness. */
function isRequiredCheckInvocation(state: TaskPlan, toolName: string, input: unknown): boolean {
	if (toolName !== "run_check" || !Check(checkInvocationSchema, input)) return false;
	const check = state.checks.find((check) => check.id === input.checkId);
	return (
		!!check &&
		check.executable === input.executable &&
		check.args.length === input.args.length &&
		check.args.every((arg, index) => arg === input.args[index])
	);
}
