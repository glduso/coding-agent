import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { codingCases } from "../src/task-agent/cases.ts";

describe("coding cohort offset", () => {
	function dryRun(offset: string, limit: string, root: string) {
		const env = { ...process.env };
		delete env.DEEPSEEK_API_KEY;
		return spawnSync(
			process.execPath,
			[
				"--import",
				new URL("../../coding-agent/src/experimental/source-resolver.ts", import.meta.url).href,
				fileURLToPath(new URL("../src/task-agent/cli.ts", import.meta.url)),
				"--suite",
				"coding",
				"--offset",
				offset,
				"--limit",
				limit,
				"--output",
				root,
				"--dry-run",
			],
			{ env, encoding: "utf8", timeout: 30000, windowsHide: true },
		);
	}
	it("freezes exactly the remaining 20 Medium and 10 Hard C++ jobs without a model key", () => {
		const root = mkdtempSync(join(tmpdir(), "cpp-remaining-"));
		try {
			const result = dryRun("10", "30", root);
			expect(result.status, result.stderr).toBe(0);
			const protocol = JSON.parse(readFileSync(join(root, "protocol.json"), "utf8")) as {
				language: string;
				codingOffset: number;
				jobs: { problemId: number }[];
			};
			expect(protocol.language).toBe("cpp");
			expect(protocol.codingOffset).toBe(10);
			expect(protocol.jobs.map((job) => job.problemId)).toEqual(codingCases.slice(10).map((problem) => problem.id));
			expect(protocol.jobs.some((job) => [49, 128, 11, 15, 3, 438, 560, 53, 56, 189].includes(job.problemId))).toBe(
				false,
			);
			expect(codingCases.slice(10).filter((p) => p.difficulty === "MEDIUM")).toHaveLength(20);
			expect(codingCases.slice(10).filter((p) => p.difficulty === "HARD")).toHaveLength(10);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	}, 30000);
	it.each([
		["-1", "30"],
		["10", "31"],
		["10.5", "1"],
		["40", "1"],
	])(
		"rejects offset %s and count %s before model access",
		(offset, limit) => {
			const root = mkdtempSync(join(tmpdir(), "cpp-invalid-"));
			try {
				const result = dryRun(offset, limit, root);
				expect(result.status).not.toBe(0);
				expect(result.stderr).toContain("Invalid suite, limit, offset");
			} finally {
				rmSync(root, { recursive: true, force: true });
			}
		},
		30000,
	);
});
