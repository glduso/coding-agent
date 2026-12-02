/** Verify recovery from durable facts rather than the model's completion claim. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import type { FileIntent, TaskPlan } from "../../../coding-agent/src/core/task-plan.ts";

/** Ignore event positions which may advance while an interrupted call is settled. */
export function recoveryStateMatches(before: TaskPlan, after: TaskPlan | null): boolean {
	if (!after) return false;
	const fields = (task: TaskPlan) => ({
		id: task.id,
		request: task.request,
		phase: task.phase,
		revision: task.revision,
		approvedRevision: task.approvedRevision,
		title: task.title,
		items: task.items,
		checks: task.checks,
		files: task.files,
		check: task.check,
	});
	return isDeepStrictEqual(fields(before), fields(after));
}

/** Verify the last durable expected bytes for every touched path before scripted review. */
export function checkpointFilesMatch(files: readonly FileIntent[]): boolean {
	const latest = new Map(files.map((file) => [file.path, file]));
	return [...latest.values()].every((file) => {
		const actual = existsSync(file.path) ? createHash("sha256").update(readFileSync(file.path)).digest("hex") : null;
		return actual === file.expected;
	});
}

/** Detect an immediate identical rewrite after restart, allowing later substantive changes. */
export function redundantRecoveryWrites(before: readonly FileIntent[], after: readonly FileIntent[]): string[] {
	const oldIds = new Set(before.map((file) => file.id));
	const latest = new Map(before.map((file) => [file.path, file.expected]));
	const checked = new Set<string>();
	return after
		.filter((file) => {
			if (oldIds.has(file.id) || checked.has(file.path) || !latest.has(file.path)) return false;
			checked.add(file.path);
			return file.expected === latest.get(file.path);
		})
		.map((file) => file.id);
}
