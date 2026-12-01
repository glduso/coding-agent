import { describe, expect, it } from "vitest";
import type { ToolResultEvent } from "../src/core/extensions/types.ts";
import { TaskReadProgress } from "../src/extensions/task-runtime/progress.ts";

function read(text = "source", offset = 1): ToolResultEvent {
	return {
		type: "tool_result",
		toolCallId: "read",
		toolName: "read",
		input: { path: "source.py", offset, limit: 50 },
		content: [{ type: "text", text }],
		details: undefined,
		isError: false,
	};
}
describe("task read progress", () => {
	it("warns at three repeats and stops at six despite intervening state reads", () => {
		const guard = new TaskReadProgress(process.cwd());
		for (let index = 1; index <= 6; index++) {
			const notice = guard.observe(read());
			expect(notice?.kind ?? null).toBe(index === 3 ? "warning" : index === 6 ? "stopped" : null);
			guard.observe({ ...read(), toolName: "read_task_state", content: [{ type: "text", text: "state" }] });
		}
	});
	it("accepts new content, different ranges and a legitimate reread after an edit", () => {
		const guard = new TaskReadProgress(process.cwd());
		guard.observe(read());
		guard.observe(read());
		expect(guard.observe(read("changed"))).toBeNull();
		expect(guard.observe(read("changed", 51))).toBeNull();
		guard.observe({ ...read(), toolName: "edit" });
		expect(guard.observe(read())).toBeNull();
	});
	it("includes the last failed check and does not count read errors as unchanged results", () => {
		const guard = new TaskReadProgress(process.cwd());
		guard.observe({ ...read("3 failed"), toolName: "run_check", isError: true });
		for (let index = 0; index < 10; index++) expect(guard.observe({ ...read(), isError: true })).toBeNull();
		guard.observe(read());
		guard.observe(read());
		expect(guard.observe(read())?.reason).toContain("3 failed");
	});
});
