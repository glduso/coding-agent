/** Detect unchanged reads that repeat without new execution or file changes. */
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import type { ToolResultEvent } from "../../core/extensions/types.ts";

interface ReadObservation {
	path: string;
	offset: unknown;
	limit: unknown;
	digest: string;
}

export class TaskReadProgress {
	private readonly cwd: string;
	private recent: Array<ReadObservation | null> = [];
	private lastFailure = "";
	constructor(cwd: string) {
		this.cwd = cwd;
	}

	observe(event: ToolResultEvent): { kind: "warning" | "stopped"; reason: string } | null {
		if (["write", "edit", "run_check"].includes(event.toolName)) {
			this.recent = [];
			this.lastFailure =
				event.toolName === "run_check" && event.isError
					? event.content
							.filter((part) => part.type === "text")
							.map((part) => part.text)
							.join("\n")
							.slice(-800)
					: "";
			return null;
		}
		// Extension inputs are a wire boundary; a custom tool named read need not have a path.
		if (
			event.toolName !== "read" ||
			event.isError ||
			typeof event.input.path !== "string" ||
			event.content.some((part) => part.type !== "text")
		) {
			this.recent.push(null);
			this.recent = this.recent.slice(-20);
			return null;
		}
		const observation: ReadObservation = {
			path: resolve(this.cwd, event.input.path),
			offset: event.input.offset ?? 1,
			limit: event.input.limit,
			digest: createHash("sha256")
				.update(
					event.content
						.filter((part) => part.type === "text")
						.map((part) => part.text)
						.join("\n"),
				)
				.digest("hex"),
		};
		const sameRange = (read: ReadObservation) =>
			read.path === observation.path && read.offset === observation.offset && read.limit === observation.limit;
		// A changed file is new evidence, even when its old bytes reappear later.
		this.recent = this.recent.filter((read) => !read || !sameRange(read) || read.digest === observation.digest);
		this.recent.push(observation);
		this.recent = this.recent.slice(-20);
		const repeats = this.recent.filter(
			(read) => read && sameRange(read) && read.digest === observation.digest,
		).length;
		if (repeats !== 3 && repeats < 6) return null;
		return {
			kind: repeats >= 6 ? "stopped" : "warning",
			reason: `相同范围读取 ${observation.path} 已重复 ${repeats} 次，返回内容未变化。请利用已有内容定位原因，改变调查方式，或修改并验证；继续重复将停止本次自动运行并保留任务进度。${this.lastFailure ? `最近失败检查：\n${this.lastFailure}` : ""}`,
		};
	}
}
