import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import cohort from "../fixtures/swebench-verified/cohorts/extension6-20261201.json" with { type: "json" };

describe("combined SWE-bench cohorts", () => {
	it("retains historical results, excludes Django, and keeps new failures in the denominator", () => {
		const root = mkdtempSync(join(tmpdir(), "pi-swe-combine-"));
		try {
			const previous = join(root, "previous"),
				current = join(root, "current"),
				output = join(root, "combined");
			mkdirSync(previous);
			mkdirSync(current);
			const identity = { model: "fixture", datasetRevision: "frozen" };
			writeFileSync(
				join(previous, "summary.json"),
				JSON.stringify({
					...identity,
					rows: [...cohort.retainedPreviousIds, "django__django-10097"].map((instance_id) => ({
						instance_id,
						verdict: { resolved: true },
						gradingRunId: "old",
					})),
				}),
			);
			const currentRows = cohort.ids.map((instance_id, index) => ({
				instance_id,
				gradingRunId: "new",
				observation: { status: index === 0 ? "infrastructure_error" : "prediction_generated" },
				verdict: index === 0 ? undefined : { resolved: index !== 1 },
			}));
			writeFileSync(join(current, "summary.json"), JSON.stringify({ ...identity, rows: currentRows }));
			writeFileSync(join(current, "cohort.json"), JSON.stringify(cohort));
			const original = readFileSync(join(previous, "summary.json"), "utf8");
			const processResult = spawnSync(
				process.execPath,
				[fileURLToPath(new URL("../src/swebench/combine.ts", import.meta.url)), previous, current, output],
				{ encoding: "utf8" },
			);
			expect(processResult.status, processResult.stderr).toBe(0);
			const result = JSON.parse(readFileSync(join(output, "summary.json"), "utf8"));
			expect(result).toMatchObject({
				planned: 10,
				retained: 4,
				newAttempts: 6,
				passed: 8,
				unresolved: 1,
				blocked: 1,
				pending: 0,
			});
			expect(result.rows.map((row: { instance_id: string }) => row.instance_id)).not.toContain(
				"django__django-10097",
			);
			expect(readFileSync(join(previous, "summary.json"), "utf8")).toBe(original);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
