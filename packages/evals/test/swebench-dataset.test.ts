import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadSwebenchTasks, SWE_BENCH_DIRECTORY, validateSwebenchDataset } from "../src/swebench/dataset.ts";

describe("frozen SWE-bench Verified dataset", () => {
	it("validates all 500 official instances and preserves complete issue text and base commits", () => {
		expect(validateSwebenchDataset()).toMatchObject({ count: 500, split: "test" });
		const tasks = loadSwebenchTasks();
		const references = readFileSync(join(SWE_BENCH_DIRECTORY, "reference.jsonl"), "utf8").trim().split("\n");
		expect(new Set(tasks.map((task) => task.instance_id)).size).toBe(500);
		expect(new Set(tasks.map((task) => task.repo)).size).toBe(12);
		for (const [index, task] of tasks.entries()) {
			const reference = JSON.parse(references[index]);
			expect(Object.keys(task).sort()).toEqual(["base_commit", "instance_id", "problem_statement", "repo"]);
			expect(task.problem_statement).toBe(reference.problem_statement);
			expect(task.base_commit).toBe(reference.base_commit);
			expect(task.instance_id).toBe(reference.instance_id);
			expect(task.base_commit).toMatch(/^[a-f0-9]{40}$/);
			expect(reference.FAIL_TO_PASS.length).toBeGreaterThan(0);
			expect(Array.isArray(reference.PASS_TO_PASS)).toBe(true);
			expect(reference.patch).toContain("diff --git");
			expect(reference.test_patch).toContain("diff --git");
		}
	});
	it("fails on changed bytes and rejects a reordered cohort even with updated file hashes", () => {
		const directory = mkdtempSync(join(tmpdir(), "pi-swebench-"));
		try {
			for (const name of ["manifest.json", "agent-input.jsonl"])
				copyFileSync(join(SWE_BENCH_DIRECTORY, name), join(directory, name));
			const path = join(directory, "agent-input.jsonl");
			const lines = readFileSync(path, "utf8").trim().split("\n").reverse();
			const text = `${lines.join("\n")}\n`;
			writeFileSync(path, text);
			expect(() => loadSwebenchTasks(directory)).toThrow("integrity failure");
			const manifestPath = join(directory, "manifest.json");
			const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
			manifest.files["agent-input.jsonl"] = {
				bytes: Buffer.byteLength(text),
				sha256: createHash("sha256").update(text).digest("hex"),
			};
			writeFileSync(manifestPath, JSON.stringify(manifest));
			expect(() => loadSwebenchTasks(directory)).toThrow("cohort order changed");
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});
});
