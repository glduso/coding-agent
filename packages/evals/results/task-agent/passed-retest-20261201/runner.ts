/** Fixed-cohort process supervisor; failed, timed-out and missing runs remain in the denominator. */
import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { codingCases } from "file:///D:/AI%E6%99%BA%E8%83%BD%E4%BD%93%E5%BC%80%E5%8F%91/%E5%AE%9E%E4%B9%A0%E9%A1%B9%E7%9B%AE/%E9%A1%B9%E7%9B%AE7/pi-main/packages/evals/src/task-agent/cases.ts";
import { toolScenarios } from "file:///D:/AI%E6%99%BA%E8%83%BD%E4%BD%93%E5%BC%80%E5%8F%91/%E5%AE%9E%E4%B9%A0%E9%A1%B9%E7%9B%AE/%E9%A1%B9%E7%9B%AE7/pi-main/packages/evals/src/task-agent/tool-cases.ts";
import type { Job } from "file:///D:/AI%E6%99%BA%E8%83%BD%E4%BD%93%E5%BC%80%E5%8F%91/%E5%AE%9E%E4%B9%A0%E9%A1%B9%E7%9B%AE/%E9%A1%B9%E7%9B%AE7/pi-main/packages/evals/src/task-agent/worker.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const suite = option("--suite", "all");
const limit = Number(option("--limit", "40"));
const repetitions = Number(option("--fault-count", "10"));
const faultKind = option("--fault-kind", "all");
const toolScenario = option("--tool-scenario", "all");
const concurrency = Number(option("--concurrency", "2"));
if (
	!["coding", "tools", "recovery", "all"].includes(suite) ||
	!Number.isInteger(limit) ||
	limit < 1 ||
	limit > 40 ||
	!Number.isInteger(repetitions) ||
	repetitions < 1 ||
	repetitions > 10 ||
	![1, 2, 3].includes(concurrency)
)
	throw new Error("Invalid suite, limit, fault-count or concurrency");
const modelId = option("--model", "deepseek-flash");
const root = resolve(
	option("--output", join("packages/evals/.eval/task-agent", new Date().toISOString().replace(/[:.]/g, "-"))),
);
const jobs: Job[] = [];
const implementationHash = createHash("sha256");
for (const file of [
	"cases.ts",
	"runtime.ts",
	"worker.ts",
	"cli.ts",
	"fixture.ts",
	"mcp-fixture.ts",
	"gateway.ts",
	"judge.ts",
	"tool-cases.ts",
	"statements.ts",
])
	implementationHash.update(readFileSync(new URL(file, "file:///D:/AI%E6%99%BA%E8%83%BD%E4%BD%93%E5%BC%80%E5%8F%91/%E5%AE%9E%E4%B9%A0%E9%A1%B9%E7%9B%AE/%E9%A1%B9%E7%9B%AE7/pi-main/packages/evals/src/task-agent/cli.ts")));
const implementationSha256 = implementationHash.digest("hex");
const fullStatements = args.includes("--full-statements");
const statementSha256 = fullStatements
	? createHash("sha256")
			.update(readFileSync(new URL("../../fixtures/task-agent/full-statements.json", "file:///D:/AI%E6%99%BA%E8%83%BD%E4%BD%93%E5%BC%80%E5%8F%91/%E5%AE%9E%E4%B9%A0%E9%A1%B9%E7%9B%AE/%E9%A1%B9%E7%9B%AE7/pi-main/packages/evals/src/task-agent/cli.ts")))
			.digest("hex")
	: null;
if (suite === "coding" || suite === "all")
	for (const problem of codingCases.slice(0, limit).filter(problem => [49,128,11,15,3,438,53,56,189,238,48,2,19,24,98,105,207,46,78,39,215,322,42,239,76,23,25,295,32].includes(problem.id)))
		jobs.push({
			id: `coding-${problem.id}`,
			kind: "coding",
			problemId: problem.id,
			root: join(root, `coding-${problem.id}`),
			modelId,
			fullStatements,
		});
if (suite === "tools" || suite === "all")
	for (const scenario of toolScenarios.filter((scenario) => toolScenario === "all" || scenario === toolScenario))
		jobs.push({
			id: `tools-${scenario}`,
			kind: "tools",
			toolScenario: scenario,
			problemId: 0,
			root: join(root, `tools-${scenario}`),
			modelId,
		});
if (suite === "recovery" || suite === "all")
	for (const kind of (["agent-crash", "mcp-restart", "api-interruption"] as const).filter(
		(kind) => faultKind === "all" || kind === faultKind,
	))
		for (let index = 0; index < repetitions; index++)
			jobs.push({
				id: `${kind}-${index + 1}`,
				kind,
				problemId: codingCases[index].id,
				root: join(root, `${kind}-${index + 1}`),
				modelId,
			});
mkdirSync(root, { recursive: true });
if (existsSync(join(root, "protocol.json")) && !args.includes("--resume"))
	throw new Error("Output already contains a run; use --resume or a new directory");
writeFileSync(
	join(root, "protocol.json"),
	`${JSON.stringify({ createdAt: new Date().toISOString(), suite, modelId, source: "https://leetcode.cn/studyplan/top-100-liked/", fullStatements, statementSha256, concurrency, timeoutMs: 300000, toolCallLimit: 100, maxNudges: 3, node: process.version, platform: process.platform, implementationSha256, jobs }, null, 2)}\n`,
);
if (args.includes("--dry-run")) {
	console.log(JSON.stringify({ root, jobs: jobs.length }));
	process.exit(0);
}
if (!process.env.DEEPSEEK_API_KEY) throw new Error("DEEPSEEK_API_KEY is required");
const resolver = new URL("../../../coding-agent/src/experimental/source-resolver.ts", "file:///D:/AI%E6%99%BA%E8%83%BD%E4%BD%93%E5%BC%80%E5%8F%91/%E5%AE%9E%E4%B9%A0%E9%A1%B9%E7%9B%AE/%E9%A1%B9%E7%9B%AE7/pi-main/packages/evals/src/task-agent/cli.ts").href;

async function launch(job: Job, path: string, resume: boolean) {
	const child = fork(fileURLToPath(new URL("./worker.ts", "file:///D:/AI%E6%99%BA%E8%83%BD%E4%BD%93%E5%BC%80%E5%8F%91/%E5%AE%9E%E4%B9%A0%E9%A1%B9%E7%9B%AE/%E9%A1%B9%E7%9B%AE7/pi-main/packages/evals/src/task-agent/cli.ts")), [path, ...(resume ? ["resume"] : [])], {
		execArgv: ["--import", resolver],
		silent: true,
	});
	let stderr = "";
	let crashed = false;
	child.stderr?.on("data", (chunk) => {
		stderr += String(chunk);
	});
	child.on("message", (message: unknown) => {
		// IPC is a trust boundary. A checkpoint is emitted only after the observer's durable flush.
		if (
			!message ||
			typeof message !== "object" ||
			!("type" in message) ||
			message.type !== "crash-checkpoint" ||
			resume ||
			crashed
		)
			return;
		if (!("sessionFile" in message) || typeof message.sessionFile !== "string") return;
		writeFileSync(join(job.root, "crash-checkpoint.json"), JSON.stringify(message, null, 2));
		copyFileSync(message.sessionFile, join(job.root, "session-before-crash.jsonl"));
		crashed = true;
		child.kill("SIGKILL");
		console.log(`FAULT ${job.id} SIGKILL after file effect before native result`);
	});
	const timeout = setTimeout(() => child.kill("SIGKILL"), 300000);
	const exit = await new Promise<number | null>((done, reject) => {
		child.once("exit", done);
		child.once("error", reject);
	});
	clearTimeout(timeout);
	return { exit, stderr, crashed };
}

async function run(job: Job) {
	if (args.includes("--resume") && existsSync(join(job.root, "result.json"))) return;
	for (const directory of [
		job.root,
		join(job.root, "workspace"),
		join(job.root, "private"),
		join(job.root, "profile"),
	])
		mkdirSync(directory, { recursive: true });
	const path = join(job.root, "job.json");
	writeFileSync(path, JSON.stringify(job));
	console.log(`START ${job.id}`);
	let completion = await launch(job, path, false);
	if (completion.crashed) completion = await launch(job, path, true);
	if (!existsSync(join(job.root, "result.json")))
		writeFileSync(
			join(job.root, "result.json"),
			JSON.stringify({
				id: job.id,
				kind: job.kind,
				problemId: job.problemId,
				passed: false,
				infrastructureError: true,
				error: `worker exit ${completion.exit}: ${completion.stderr.slice(-4000)}`,
			}),
		);
	const result = JSON.parse(readFileSync(join(job.root, "result.json"), "utf8"));
	console.log(
		`END ${job.id} ${result.passed ? "PASS" : "FAIL"} phase=${result.taskPhase ?? "unknown"} tests=${result.grade?.passed ?? 0}/${result.grade?.total ?? 0} toolErrors=${result.tools?.errors ?? 0}`,
	);
}
let next = 0;
await Promise.all(
	Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
		while (next < jobs.length) await run(jobs[next++]);
	}),
);
const results = jobs.map((job) => JSON.parse(readFileSync(join(job.root, "result.json"), "utf8")));
const groups = ["coding", "tools", "agent-crash", "mcp-restart", "api-interruption"].map((kind) => ({
	kind,
	planned: jobs.filter((job) => job.kind === kind).length,
	passed: results.filter((result) => result.kind === kind && result.passed).length,
}));
writeFileSync(join(root, "report.json"), JSON.stringify({ modelId, planned: jobs.length, groups, results }, null, 2));
console.log(JSON.stringify({ root, groups }));
