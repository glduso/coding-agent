import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("SWE-bench cohort budget boundary", () => {
	it.each([0, -1, 1.5, "200", 200])("validates budget %s before any paid model call", (maxTools) => {
		const root = mkdtempSync(join(tmpdir(), "pi-swe-budget-"));
		try {
			const cohort = join(root, "cohort.json");
			writeFileSync(cohort, JSON.stringify({ ids: ["mwaskom__seaborn-3069"], maxTools }));
			const env = { ...process.env };
			delete env.DEEPSEEK_API_KEY;
			const result = spawnSync(
				process.execPath,
				[
					"--import",
					new URL("../../coding-agent/src/experimental/source-resolver.ts", import.meta.url).href,
					fileURLToPath(new URL("../src/swebench/pilot.ts", import.meta.url)),
					join(root, "output"),
					cohort,
				],
				{ env, encoding: "utf8", timeout: 30000, windowsHide: true },
			);
			expect(result.status).not.toBe(0);
			expect(result.stderr).toContain(
				maxTools === 200 ? "DEEPSEEK_API_KEY is required" : "Cohort maxTools must be a positive safe integer",
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
