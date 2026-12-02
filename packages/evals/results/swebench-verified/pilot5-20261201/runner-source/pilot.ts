/** Execute the preselected five-instance pilot, retaining infrastructure failures in the cohort. */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadSwebenchTasks, SWE_BENCH_DIRECTORY, SWE_BENCH_REVISION, validateSwebenchDataset } from "./dataset.ts";
import type { SwebenchJob } from "./worker.ts";

const ids = [
	"psf__requests-1142",
	"pytest-dev__pytest-10081",
	"django__django-10097",
	"sympy__sympy-12096",
	"scikit-learn__scikit-learn-11310",
];
const output = resolve(process.argv[2] ?? "packages/evals/.eval/swebench-verified/pilot5-20261201");
if (existsSync(join(output, "protocol.json")))
	throw new Error("Use a fresh output directory; attempts are never overwritten");
if (!process.env.DEEPSEEK_API_KEY) throw new Error("DEEPSEEK_API_KEY is required");
validateSwebenchDataset();
const tasks = loadSwebenchTasks();
const references = readFileSync(join(SWE_BENCH_DIRECTORY, "reference.jsonl"), "utf8")
	.trim()
	.split("\n")
	.map((line) => JSON.parse(line) as { instance_id: string; image: string });
mkdirSync(output, { recursive: true });
const modelId = "deepseek-flash";
const sourceFiles = ["pilot.ts", "worker.ts", "../task-agent/runtime.ts"];
const sourceHashes = Object.fromEntries(
	sourceFiles.map((name) => [
		name,
		createHash("sha256")
			.update(readFileSync(new URL(name, import.meta.url)))
			.digest("hex"),
	]),
);
writeFileSync(
	join(output, "protocol.json"),
	JSON.stringify(
		{
			createdAt: new Date().toISOString(),
			datasetRevision: SWE_BENCH_REVISION,
			ids,
			modelId,
			thinking: "off",
			attemptsPerInstance: 1,
			maxTools: 100,
			maxAgentMs: 600000,
			maxPrompts: 4,
			sourceHashes,
			harnessVersion: "5.0.2",
		},
		null,
		2,
	),
);
function command(executable: string, args: string[], cwd = output, timeout = 1200000): Buffer {
	const result = spawnSync(executable, args, { cwd, timeout, maxBuffer: 512 * 1024 * 1024, windowsHide: true });
	if (result.status !== 0)
		throw new Error(
			`${executable} ${args.slice(0, 3).join(" ")} failed: ${result.error?.message ?? result.stderr?.toString().slice(-4000)}`,
		);
	return result.stdout;
}
const observations: unknown[] = [];
const predictions: { instance_id: string; model_name_or_path: string; model_patch: string }[] = [];
for (const [index, id] of ids.entries()) {
	const task = tasks.find((task) => task.instance_id === id)!;
	const image = references.find((row) => row.instance_id === id)!.image;
	const root = join(output, id),
		workspace = join(root, "workspace"),
		gitDir = join(root, "baseline.git");
	const seed = `pi-swe-seed-${process.pid}-${index}`,
		container = `pi-swe-agent-${process.pid}-${index}`;
	mkdirSync(workspace, { recursive: true });
	console.log(`${new Date().toISOString()} Preparing ${id}`);
	try {
		const pull = spawnSync("docker", ["pull", image], { encoding: "utf8", timeout: 1200000, windowsHide: true });
		writeFileSync(join(root, "image-pull.log"), (pull.stdout ?? "") + (pull.stderr ?? ""));
		if (pull.status !== 0) throw new Error(`Official image pull failed: ${pull.error?.message ?? pull.stderr}`);
		writeFileSync(join(root, "image.json"), command("docker", ["image", "inspect", image]));
		command("docker", ["run", "-d", "--network", "none", "--name", seed, image, "tail", "-f", "/dev/null"]);
		const archive = join(root, "baseline.tar");
		writeFileSync(
			archive,
			command("docker", ["exec", "-w", "/testbed", seed, "git", "archive", "--format=tar", task.base_commit]),
		);
		command("tar", ["-xf", archive, "-C", workspace]);
		command("git", ["init", "--bare", gitDir]);
		const gitArgs = [
			"-c",
			"core.autocrlf=false",
			"-c",
			"core.filemode=false",
			`--git-dir=${gitDir}`,
			`--work-tree=${workspace}`,
		];
		command("git", [...gitArgs, "add", "--force", "."], workspace);
		command("docker", [
			"run",
			"-d",
			"--network",
			"none",
			"--mount",
			`type=bind,source=${workspace},target=/testbed`,
			"--name",
			container,
			image,
			"tail",
			"-f",
			"/dev/null",
		]);
		const job: SwebenchJob = { task, root, container, modelId };
		const jobPath = join(root, "job.json");
		writeFileSync(jobPath, JSON.stringify(job, null, 2));
		console.log(`${new Date().toISOString()} Running ${id}`);
		const worker = spawnSync(
			process.execPath,
			[
				"--import",
				new URL("../../../coding-agent/src/experimental/source-resolver.ts", import.meta.url).href,
				fileURLToPath(new URL("worker.ts", import.meta.url)),
				jobPath,
			],
			{ cwd: workspace, encoding: "utf8", timeout: 660000, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
		);
		writeFileSync(join(root, "worker.log"), (worker.stdout ?? "") + (worker.stderr ?? ""));
		command("git", [...gitArgs, "add", "-N", "."], workspace);
		const patch = command("git", [...gitArgs, "diff", "--binary", "--no-ext-diff"], workspace).toString("utf8");
		writeFileSync(join(root, "model.patch"), patch);
		predictions.push({ instance_id: id, model_name_or_path: modelId, model_patch: patch });
		const agent = existsSync(join(root, "agent-result.json"))
			? JSON.parse(readFileSync(join(root, "agent-result.json"), "utf8"))
			: null;
		observations.push({
			instance_id: id,
			status: worker.status === 0 ? "prediction_generated" : "agent_error",
			agent,
			workerExit: worker.status,
			workerError: worker.error?.message,
			patchBytes: Buffer.byteLength(patch),
		});
		console.log(`${new Date().toISOString()} Finished ${id}, ${Buffer.byteLength(patch)} patch bytes`);
	} catch (error) {
		const failure = {
			instance_id: id,
			status: "infrastructure_error",
			error: error instanceof Error ? error.message : String(error),
		};
		observations.push(failure);
		writeFileSync(join(root, "infrastructure-error.json"), JSON.stringify(failure, null, 2));
		console.log(`${id}: infrastructure error`);
	} finally {
		for (const name of [container, seed])
			spawnSync("docker", ["rm", "-f", name], { windowsHide: true, timeout: 30000 });
		writeFileSync(join(output, "observations.json"), JSON.stringify(observations, null, 2));
		writeFileSync(join(output, "predictions.jsonl"), `${predictions.map((row) => JSON.stringify(row)).join("\n")}\n`);
	}
}
console.log(`Pilot inference finished: ${output}`);
