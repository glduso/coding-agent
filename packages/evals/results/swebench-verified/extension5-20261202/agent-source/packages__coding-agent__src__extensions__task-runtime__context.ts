/** Model-only context reduction; durable task events and transcripts remain authoritative. */
import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { SessionEntry } from "../../core/session-manager.ts";
import type { TaskPlan } from "../../core/task-plan.ts";
import { pendingToolCalls } from "../../core/tool-journal.ts";
import { sliceHead, sliceTail } from "../../core/tools/truncate.ts";

/** Shorten successful text-only results older than the last three assistant responses. */
export function pruneTaskContext(messages: AgentMessage[]): AgentMessage[] {
	let responses = 0;
	let cutoff = 0;
	for (let index = messages.length - 1; index >= 0; index--) {
		if (messages[index].role === "assistant" && ++responses === 3) {
			cutoff = index;
			break;
		}
	}
	return messages.map((message, index) => {
		if (
			index >= cutoff ||
			message.role !== "toolResult" ||
			message.isError ||
			message.content.some((part) => part.type === "image") ||
			message.nestedCalls?.complete === false ||
			message.nestedCalls?.calls.some((call) => call.status !== "ok")
		)
			return message;
		const text = message.content
			.filter((part) => part.type === "text")
			.map((part) => part.text)
			.join("\n");
		if (text.length <= 8000 || text.includes("TOOL_OUTCOME_UNKNOWN:") || text.includes("TOOL_NOT_STARTED:"))
			return message;
		return {
			...message,
			content: [
				{
					type: "text" as const,
					text: `${sliceHead(text, 2000)}\n[较早的工具输出已在模型上下文中缩短；完整结果保留在 Session 日志中。调用 ID：${message.toolCallId}]\n${sliceTail(text, 2000)}`,
				},
			],
		};
	});
}

/** Bound free text in the recurring snapshot; read_task_state supplies exact details on demand. */
export function contextText(text: string, limit: number): string {
	return text.length <= limit ? text : `${sliceHead(text, limit)} [已缩短；使用 read_task_state 获取完整任务详情]`;
}

/** Keep every item status and approval/check facts, without replaying all file hashes or evidence. */
export function taskContextState(state: TaskPlan | null): unknown {
	if (!state) return null;
	const unresolved = state.files.filter((file) => !file.outcome || file.outcome === "conflict");
	return {
		id: state.id,
		request: contextText(state.request, 2000),
		title: contextText(state.title, 500),
		phase: state.phase,
		revision: state.revision,
		approvedRevision: state.approvedRevision ?? null,
		items: state.items.map((item, index) => ({
			index,
			status: item.status,
			title: contextText(item.title, 200),
			doneWhen: contextText(item.doneWhen, 400),
			assessment: item.assessment ? contextText(item.assessment, 200) : null,
			evidenceCount: item.evidence.length,
		})),
		check: state.check ? { ...state.check, current: state.check.finished && state.checkAt > state.changedAt } : null,
		checks: state.checks.map((check) => ({
			id: check.id,
			title: contextText(check.title, 200),
			result: check.result ?? null,
			current: !!check.result?.finished && check.result.changedAt === state.codeChangedAt,
		})),
		files: {
			total: state.files.length,
			unresolved: unresolved.length,
			needsReview: unresolved
				.slice(0, 10)
				.map((file) => ({ id: file.id, path: contextText(file.path, 300), outcome: file.outcome ?? "unknown" })),
		},
	};
}

/** Include interrupted effects even when no native tool result exists (for example nested calls). */
export function pendingTaskCalls(
	entries: readonly SessionEntry[],
	state: TaskPlan | null,
): Array<{ callId: string; toolName: string; parentToolCallId?: string }> {
	return pendingToolCalls(entries, [
		...(state?.reviewedCalls ?? []),
		...(state?.files.filter((file) => file.outcome && file.outcome !== "conflict").map((file) => file.callId) ?? []),
	]);
}
