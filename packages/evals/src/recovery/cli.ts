/** Freeze a five-task cohort, qualify baselines, then run three real fault modes. */
import { fork, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadSwebenchTasks, SWE_BENCH_DIRECTORY } from "../swebench/dataset.ts";
import { prepareSwebenchWorkspace } from "../swebench/workspace.ts";
import type { Fault, RecoveryJob } from "./worker.ts";

interface Result {
	runtimePassed: boolean;
	taskPhase?: string;
	tools: { total: number; errors: number; denied: number };
	[key: string]: unknown;
}
const output = resolve(process.argv[2]);
const phase = process.argv[3];
if (!output || !["baseline", "faults"].includes(phase))
	throw new Error("Usage: recovery/cli.ts <fresh-root> baseline|faults");
if (!process.env.DEEPSEEK_API_KEY) throw new Error("DEEPSEEK_API_KEY required");
const cpp = [49, 128, 11];
const ids = ["scikit-learn__scikit-learn-11310", "scikit-learn__scikit-learn-10297"];
const tasks = loadSwebenchTasks().filter((task) => ids.includes(task.instance_id));
const images = readFileSync(join(SWE_BENCH_DIRECTORY, "reference.jsonl"), "utf8")
	.trim()
	.split("\n")
	.map((line) => JSON.parse(line) as { instance_id: string; image: string });
function command(executable: string, args: string[], cwd = output): string {
	const result = spawnSync(executable, args, {
		cwd,
		encoding: "utf8",
		windowsHide: true,
		timeout: 1200000,
		maxBuffer: 32 * 1024 * 1024,
	});
	if (result.status !== 0) throw new Error(`${executable}: ${result.error?.message ?? result.stderr?.slice(-3000)}`);
	return result.stdout;
}
async function launch(job: RecoveryJob, resume: boolean): Promise<boolean> {
	const child = fork(
		fileURLToPath(new URL("./worker.ts", import.meta.url)),
		[join(job.root, "job.json"), ...(resume ? ["resume"] : [])],
		{
			cwd: join(job.root, "workspace"),
			silent: true,
			execArgv: [
				"--import",
				new URL("../../../coding-agent/src/experimental/source-resolver.ts", import.meta.url).href,
			],
		},
	);
	let crashed = false;
	child.stdout?.on("data", (data) => appendFileSync(join(job.root, "worker.log"), data));
	child.stderr?.on("data", (data) => appendFileSync(join(job.root, "worker.log"), data));
	child.on("message", (message: unknown) => {
		if (
			message &&
			typeof message === "object" &&
			"type" in message &&
			message.type === "crash-checkpoint" &&
			!resume &&
			!crashed
		) {
			crashed = true;
			copyFileSync(
				readFileSync(join(job.root, "session-path.txt"), "utf8").trim(),
				join(job.root, "session-before-crash.jsonl"),
			);
			writeFileSync(join(job.root, "kill-request.json"), JSON.stringify({ pid: child.pid, at: Date.now() }));
			child.kill("SIGKILL");
		}
	});
	const timer = setTimeout(() => child.kill("SIGKILL"), 660000);
	const exit = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((done, reject) => {
		child.once("exit", (code, signal) => done({ code, signal }));
		child.once("error", reject);
	});
	clearTimeout(timer);
	if (crashed) writeFileSync(join(job.root, "crash-exit.json"), JSON.stringify(exit));
	if (!crashed && exit.code !== 0) throw new Error(`Worker exited ${exit.code}/${exit.signal}; see worker.log`);
	return crashed;
}
async function group(fault: Fault) {
	const root = join(output, fault);
	if (existsSync(root)) throw new Error("Group exists; preserve attempts and use a new run root");
	mkdirSync(root, { recursive: true });
	writeFileSync(
		join(root, "protocol.json"),
		JSON.stringify(
			{ ids, modelId: "deepseek-flash", maxTools: 100, maxAgentMs: 600000, attemptsPerInstance: 1, fault },
			null,
			2,
		),
	);
	const results: { id: string; result: Result }[] = [];
	const predictions: { instance_id: string; model_name_or_path: string; model_patch: string }[] = [];
	for (const entry of [
		...cpp.map((problemId) => ({ kind: "cpp" as const, problemId })),
		...tasks.map((task) => ({ kind: "swebench" as const, task })),
	]) {
		const id = entry.kind === "cpp" ? `cpp-${entry.problemId}` : entry.task.instance_id;
		const caseRoot = join(root, id);
		mkdirSync(join(caseRoot, "workspace"), { recursive: true });
		mkdirSync(join(caseRoot, "private"));
		const seed = `pi-rec-seed-${process.pid}`,
			container = `pi-rec-agent-${process.pid}`;
		console.log(`${new Date().toISOString()} START ${fault}/${id}`);
		let gitArgs: string[] = [];
		const savePatch = () => {
			if (entry.kind !== "swebench" || predictions.some((row) => row.instance_id === id)) return;
			const workspace = join(caseRoot, "workspace");
			if (!gitArgs.length) return;
			command("git", [...gitArgs, "add", "-N", "."], workspace);
			const patch = command("git", [...gitArgs, "diff", "--binary", "--no-ext-diff"], workspace);
			writeFileSync(join(caseRoot, "model.patch"), patch);
			predictions.push({ instance_id: id, model_name_or_path: "deepseek-flash", model_patch: patch });
		};
		try {
			let job: RecoveryJob;
			if (entry.kind === "cpp") job = { id, root: caseRoot, fault, task: entry };
			else {
				gitArgs = prepareSwebenchWorkspace(
					entry.task,
					images.find((row) => row.instance_id === id)!.image,
					caseRoot,
					seed,
					container,
				);
				job = {
					id,
					root: caseRoot,
					fault,
					task: {
						kind: "swebench",
						job: { root: caseRoot, task: entry.task, container, modelId: "deepseek-flash", maxTools: 100 },
					},
				};
			}
			writeFileSync(join(caseRoot, "job.json"), JSON.stringify(job, null, 2));
			const crashed = await launch(job, false);
			if (crashed) await launch(job, true);
			const result = JSON.parse(readFileSync(join(caseRoot, "recovery-result.json"), "utf8")) as Result;
			results.push({ id, result });
			savePatch();
			console.log(
				`${new Date().toISOString()} END ${fault}/${id} runtime=${result.runtimePassed} phase=${result.taskPhase} tools=${result.tools.total}`,
			);
		} catch (error) {
			writeFileSync(
				join(caseRoot, "infrastructure-error.json"),
				JSON.stringify({ error: error instanceof Error ? error.message : String(error) }, null, 2),
			);
			const failed: Result = {
				runtimePassed: false,
				tools: { total: 0, errors: 0, denied: 0 },
				workerFailure: error instanceof Error ? error.message : String(error),
			};
			const index = results.findIndex((row) => row.id === id);
			if (index >= 0) results.splice(index, 1);
			results.push({ id, result: failed });
			try {
				savePatch();
			} catch (patchError) {
				writeFileSync(join(caseRoot, "patch-error.txt"), String(patchError));
			}
			console.log(`FAILED ${fault}/${id}; retained worker failure`);
		} finally {
			if (entry.kind === "swebench")
				for (const name of [container, seed])
					spawnSync("docker", ["rm", "-f", name], { windowsHide: true, timeout: 30000 });
			writeFileSync(join(root, "recovery-results.json"), JSON.stringify(results, null, 2));
			writeFileSync(
				join(root, "predictions.jsonl"),
				`${predictions.map((row) => JSON.stringify(row)).join("\n")}\n`,
			);
		}
	}
	const python = resolve("../.task-tools/swebench-venv/Scripts/python.exe");
	command(python, [fileURLToPath(new URL("../../scripts/grade-swebench-pilot.py", import.meta.url)), root]);
	const verdicts = ids.map((id) => {
		const path = join(root, "logs/run_evaluation", `${fault}-lf`, "deepseek-flash", id, "report.json");
		if (!existsSync(path)) return { id, resolved: false, missingVerdict: true };
		const v = JSON.parse(readFileSync(path, "utf8")) as Record<string, { resolved: boolean }>;
		return { id, resolved: v[id].resolved };
	});
	const qualified =
		results.length === 5 && results.every((row) => row.result.runtimePassed) && verdicts.every((row) => row.resolved);
	writeFileSync(join(root, "qualification.json"), JSON.stringify({ qualified, verdicts }, null, 2));
	console.log(
		`GROUP ${fault}: runtime ${results.filter((row) => row.result.runtimePassed).length}/5; official ${verdicts.filter((row) => row.resolved).length}/2`,
	);
	return qualified;
}
if (phase === "baseline") {
	if (existsSync(join(output, "campaign.json"))) throw new Error("Campaign already exists");
	mkdirSync(output, { recursive: true });
	const sources = [
		"src/recovery/cli.ts",
		"src/recovery/worker.ts",
		"src/recovery/audit.ts",
		"src/task-agent/runtime.ts",
		"src/task-agent/budget.ts",
		"src/task-agent/gateway.ts",
		"src/task-agent/fixture.ts",
		"src/task-agent/mcp-fixture.ts",
		"src/swebench/workspace.ts",
		"src/swebench/worker.ts",
	];
	const snapshot = join(output, "source-snapshot");
	mkdirSync(snapshot);
	const hashes = sources.map((path) => {
		const source = fileURLToPath(new URL(`../../${path}`, import.meta.url));
		copyFileSync(source, join(snapshot, path.replaceAll("/", "__")));
		return { path, sha256: createHash("sha256").update(readFileSync(source)).digest("hex") };
	});
	writeFileSync(
		join(output, "campaign.json"),
		JSON.stringify(
			{
				createdAt: new Date().toISOString(),
				cpp,
				ids,
				model: "deepseek-flash",
				maxTools: 100,
				maxAgentMs: 600000,
				maxPrompts: 4,
				hashes,
			},
			null,
			2,
		),
	);
	if (!(await group("baseline"))) throw new Error("Baseline qualification failed; do not start fault runs");
} else {
	const qualification = JSON.parse(readFileSync(join(output, "baseline/qualification.json"), "utf8")) as {
		qualified: boolean;
	};
	if (!qualification.qualified) throw new Error("Five passing baselines required");
	const campaign = JSON.parse(readFileSync(join(output, "campaign.json"), "utf8")) as {
		hashes: { path: string; sha256: string }[];
	};
	for (const file of campaign.hashes)
		if (
			createHash("sha256")
				.update(readFileSync(fileURLToPath(new URL(`../../${file.path}`, import.meta.url))))
				.digest("hex") !== file.sha256
		)
			throw new Error("Source changed since baseline");
	for (const fault of ["agent-crash", "mcp-restart", "api-interruption"] as const) await group(fault);
}
