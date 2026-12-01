/** Frozen SWE-bench data access; agent inputs are a strict projection without evaluator answers. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const SWE_BENCH_DATASET = "SWE-bench/SWE-bench_Verified";
export const SWE_BENCH_REVISION = "78f471bf655a3137b2e8a75af1501690ec009ec3";
export const SWE_BENCH_DIRECTORY = fileURLToPath(new URL("../../fixtures/swebench-verified/", import.meta.url));

export interface SwebenchTask {
	instance_id: string;
	repo: string;
	base_commit: string;
	problem_statement: string;
}

interface DatasetManifest {
	schemaVersion: number;
	dataset: string;
	revision: string;
	split: string;
	count: number;
	files: Record<string, { sha256: string; bytes: number }>;
	instanceIds: string[];
	repositories: Record<string, number>;
}

function readManifest(directory: string): DatasetManifest {
	// The manifest is a persisted fixture boundary; validate identity before using its hashes.
	const manifest = JSON.parse(readFileSync(join(directory, "manifest.json"), "utf8")) as DatasetManifest;
	if (
		manifest.schemaVersion !== 1 ||
		manifest.dataset !== SWE_BENCH_DATASET ||
		manifest.revision !== SWE_BENCH_REVISION ||
		manifest.split !== "test" ||
		manifest.count !== 500 ||
		!Array.isArray(manifest.instanceIds) ||
		manifest.instanceIds.length !== 500 ||
		new Set(manifest.instanceIds).size !== 500
	)
		throw new Error("Invalid SWE-bench manifest");
	return manifest;
}

function checkedFile(directory: string, name: string, manifest: DatasetManifest): string {
	const expected = manifest.files[name];
	const bytes = readFileSync(join(directory, name));
	if (
		!expected ||
		bytes.length !== expected.bytes ||
		createHash("sha256").update(bytes).digest("hex") !== expected.sha256
	)
		throw new Error(`SWE-bench fixture integrity failure: ${name}`);
	return bytes.toString("utf8");
}

/** Load only inference fields; never read reference patches or evaluator test lists here. */
export function loadSwebenchTasks(directory = SWE_BENCH_DIRECTORY): SwebenchTask[] {
	const manifest = readManifest(directory);
	const tasks = checkedFile(directory, "agent-input.jsonl", manifest)
		.trim()
		.split("\n")
		.map((line, index) => {
			const row: unknown = JSON.parse(line);
			if (!row || typeof row !== "object") throw new Error("Invalid SWE-bench task");
			const fields = row as Record<string, unknown>;
			for (const field of ["instance_id", "repo", "base_commit", "problem_statement"]) {
				if (typeof fields[field] !== "string" || !fields[field].trim()) throw new Error(`Invalid task ${field}`);
			}
			if (fields.instance_id !== manifest.instanceIds[index]) throw new Error("SWE-bench cohort order changed");
			// Explicit projection prevents accidentally forwarding additional fixture fields to the agent.
			return {
				instance_id: fields.instance_id as string,
				repo: fields.repo as string,
				base_commit: fields.base_commit as string,
				problem_statement: fields.problem_statement as string,
			};
		});
	if (tasks.length !== manifest.count) throw new Error("SWE-bench cohort size changed");
	return tasks;
}

/** Offline fixture audit only: no model calls, repository checkout, containers or test execution. */
export function validateSwebenchDataset(directory = SWE_BENCH_DIRECTORY) {
	const manifest = readManifest(directory);
	for (const name of ["source.parquet", "SOURCE_README.md", "reference.jsonl", "agent-input.jsonl"])
		checkedFile(directory, name, manifest);
	const tasks = loadSwebenchTasks(directory);
	const repositories: Record<string, number> = {};
	for (const task of tasks) repositories[task.repo] = (repositories[task.repo] ?? 0) + 1;
	return {
		dataset: manifest.dataset,
		revision: manifest.revision,
		split: manifest.split,
		count: tasks.length,
		repositories,
	};
}
