import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SessionManager } from "../../coding-agent/src/core/session-manager.ts";
import { type FileIntent, TaskPlanController } from "../../coding-agent/src/core/task-plan.ts";
import { checkpointFilesMatch, recoveryStateMatches, redundantRecoveryWrites } from "../src/recovery/audit.ts";
import { EvaluationBudget } from "../src/task-agent/budget.ts";

describe("recovery acceptance evidence", () => {
	it("requires preserved plan text, approval and evidence, not only statuses", () => {
		const dir = mkdtempSync(join(tmpdir(), "recovery-audit-"));
		const manager = SessionManager.create(dir, dir);
		const controller = new TaskPlanController(manager);
		try {
			controller.create("fix");
			controller.submit({ title: "Fix", items: [{ title: "Implement", doneWhen: "Pass tests" }] });
			controller.approve(1);
			controller.startItem(0);
			const before = controller.state!;
			expect(recoveryStateMatches(before, structuredClone(before))).toBe(true);
			expect(recoveryStateMatches(before, { ...before, approvedRevision: undefined })).toBe(false);
			expect(
				recoveryStateMatches(before, { ...before, items: [{ ...before.items[0], doneWhen: "Skip tests" }] }),
			).toBe(false);
			expect(
				recoveryStateMatches(before, { ...before, checks: [{ id: "x", title: "x", executable: "x", args: [] }] }),
			).toBe(false);
		} finally {
			manager.close();
			rmSync(dir, { recursive: true, force: true });
		}
	});
	it("rejects a present but divergent file before scripted side-effect review", () => {
		const dir = mkdtempSync(join(tmpdir(), "recovery-files-"));
		const path = join(dir, "solution.cpp");
		const hash = createHash("sha256").update("fixed").digest("hex");
		const first: FileIntent = { id: "1", callId: "call-1", path, before: null, expected: hash };
		try {
			writeFileSync(path, "fixed");
			expect(checkpointFilesMatch([first])).toBe(true);
			writeFileSync(path, "divergent");
			expect(checkpointFilesMatch([first])).toBe(false);
			expect(
				redundantRecoveryWrites([first], [first, { ...first, id: "2", callId: "call-2", before: hash }]),
			).toEqual(["2"]);
			expect(
				redundantRecoveryWrites(
					[first],
					[first, { ...first, id: "2", expected: "a".repeat(64) }, { ...first, id: "3" }],
				),
			).toEqual([]);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
	it("does not replenish tool allowance after process restart", () => {
		const budget = new EvaluationBudget(100, 99);
		expect(budget.take()).toBe(true);
		expect(budget.take()).toBe(false);
		expect(budget.message).toContain("100/100");
		expect(new EvaluationBudget(100, 100).exhausted).toBe(true);
		expect(() => new EvaluationBudget(100, -1)).toThrow();
	});
});
