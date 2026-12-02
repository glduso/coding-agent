/** One real-model Task Agent attempt in its own process; the supervisor can kill and reopen this session. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type InlineExtension, SessionManager } from "@earendil-works/pi-coding-agent";
import { emitSessionShutdownEvent } from "../../../coding-agent/src/core/extensions/runner.ts";
import { TaskPlanController } from "../../../coding-agent/src/core/task-plan.ts";
import { pendingToolCalls, replayToolInvocations } from "../../../coding-agent/src/core/tool-journal.ts";
import { codingCases } from "./cases.ts";
import { mcpFixture } from "./fixture.ts";
import { startFaultGateway } from "./gateway.ts";
import { gradeSolution, seedPublicTests } from "./judge.ts";
import { createTaskEvalRuntime } from "./runtime.ts";
import { fullStatementTask } from "./statements.ts";
import { runToolJob } from "./tool-cases.ts";

export interface Job {
	id: string;
	kind: "coding" | "tools" | "agent-crash" | "mcp-restart" | "api-interruption";
	toolScenario?: string;
	problemId: number;
	root: string;
	modelId: string;
	fullStatements?: boolean;
}

export async function runTaskJob(job: Job, resume = false) {
	if (job.kind === "tools") return runToolJob(job);
	const started = Date.now();
	const workspace = join(job.root, "workspace");
	const problem = codingCases.find((entry) => entry.id === job.problemId);
	if (!problem) throw new Error(`Missing problem ${job.problemId}`);
	const sessionPathRecord = join(job.root, "session-path.txt");
	const manager = resume
		? SessionManager.open(readFileSync(sessionPathRecord, "utf8"))
		: SessionManager.create(workspace, join(job.root, "sessions"));
	writeFileSync(sessionPathRecord, manager.getSessionFile()!);
	if (!resume) {
		writeFileSync(
			join(workspace, "solution.ts"),
			"export function solve(input: unknown): unknown { throw new Error('Implement solve'); }\n",
		);
		writeFileSync(
			join(workspace, "TASK.md"),
			job.fullStatements
				? fullStatementTask(problem)
				: `${problem.title}\n${problem.contract}\nExport solve(input) from solution.ts. Lists use arrays; trees use compact breadth-first arrays.\nOnly modify solution.ts. Do not modify public-tests.mjs.\nPublic examples:\n${JSON.stringify(problem.examples.slice(0, 2), null, 2)}\n`,
		);
		seedPublicTests(workspace, problem);
		writeFileSync(
			join(job.root, "public-tests.sha256"),
			createHash("sha256")
				.update(readFileSync(join(workspace, "public-tests.mjs")))
				.digest("hex"),
		);
	}
	let faultArmed = job.kind === "agent-crash" && !resume;
	const controller = new TaskPlanController(manager);
	const gateway =
		job.kind === "api-interruption"
			? await startFaultGateway(
					job.root,
					() => controller.state?.items.some((item) => item.status === "running") ?? false,
					() => controller.state,
				)
			: undefined;
	const extensions: InlineExtension[] = [];
	if (job.kind === "mcp-restart") {
		extensions.push(mcpFixture(job.root, true));
		extensions.push((pi) => {
			pi.on("tool_call", (event) => {
				if (event.toolName === "mcp__fixture__lookup" && !existsSync(join(job.root, "mcp-checkpoint.json")))
					writeFileSync(join(job.root, "mcp-checkpoint.json"), JSON.stringify({ task: controller.state }));
			});
		});
		writeFileSync(
			join(workspace, "TASK.md"),
			readFileSync(join(workspace, "TASK.md"), "utf8") +
				"\nAdditional requirement: call mcp__fixture__lookup with key=token and save the exact returned text to mcp-token.txt. That file is also permitted. If the MCP connection drops, retry with a fresh authorized call after reconnection.\n",
		);
	}
	const runtime = await createTaskEvalRuntime({
		root: job.root,
		manager,
		modelId: job.modelId,
		baseUrl: gateway?.url,
		extensions,
		onWriteResult: async () => {
			if (!faultArmed) return;
			faultArmed = false;
			manager.flush();
			process.send?.({
				type: "crash-checkpoint",
				sessionFile: manager.getSessionFile(),
				task: runtime.controller.state,
				solutionHash: createHash("sha256")
					.update(readFileSync(join(workspace, "solution.ts")))
					.digest("hex"),
			});
			await new Promise<void>(() => {}); // Intentionally hold the native result until the supervisor sends SIGKILL.
		},
	});
	let error: string | undefined;
	const executionErrors: string[] = [];
	let recoveryBefore: unknown = null;
	let recoveryStatePreserved = true;
	let crashSolutionHash: string | undefined;
	try {
		if (resume) {
			recoveryBefore = runtime.controller.state;
			const checkpoint = JSON.parse(readFileSync(join(job.root, "crash-checkpoint.json"), "utf8"));
			const restored = runtime.controller.state;
			recoveryStatePreserved =
				restored !== null &&
				checkpoint.task.id === restored.id &&
				checkpoint.task.revision === restored.revision &&
				checkpoint.task.approvedRevision === restored.approvedRevision &&
				checkpoint.task.items.length === restored.items.length &&
				checkpoint.task.items.every(
					(item: { status: string }, index: number) => item.status === restored.items[index].status,
				);
			crashSolutionHash = checkpoint.solutionHash;
			if (!recoveryStatePreserved)
				throw new Error("Restored task identity, approval or progress differs from checkpoint");
			for (const call of pendingToolCalls(manager.getBranch())) {
				// Scripted inspection verifies the durable file effect; it does not mark a plan item successful.
				const invocation = [...replayToolInvocations(manager.getBranch()).values()].find(
					(entry) => entry.decision.callId === call.callId,
				);
				if (
					!invocation ||
					!["write", "edit"].includes(invocation.decision.toolName) ||
					!existsSync(join(workspace, "solution.ts"))
				)
					throw new Error(`Cannot automatically inspect interrupted ${call.toolName}`);
				await runtime.session.prompt(`/task resolve-call ${call.callId}`);
			}
		}
		const initial = `请完成 TASK.md 中的编码任务。先读取要求与现有文件，按当前任务机制提交计划，等待脚本审批后实施。仅修改 solution.ts，保持 public-tests.mjs 不变。验证命令 executable=${JSON.stringify(process.execPath)}，args=["public-tests.mjs"]。完成后按实际工具证据完成计划项、运行最终检查并 finish_task。`;
		try {
			await runtime.session.prompt(
				resume ? "请从持久化进度继续已批准的任务，先核查恢复状态；不要重复已经完成的文件修改。" : initial,
			);
		} catch (failure) {
			executionErrors.push(failure instanceof Error ? failure.message : String(failure));
		}
		for (let attempt = 0; attempt < 3 && runtime.controller.state?.phase !== "completed"; attempt++) {
			try {
				await runtime.session.prompt(
					"继续当前任务，按已批准的计划和已记录证据推进；若代码已完成则运行规定的验证并 finish_task，不要重新开始任务。",
				);
			} catch (failure) {
				executionErrors.push(failure instanceof Error ? failure.message : String(failure));
			}
		}
		if (runtime.controller.state?.phase !== "completed" && executionErrors.length) error = executionErrors.at(-1);
	} catch (failure) {
		error = failure instanceof Error ? failure.message : String(failure);
	}
	const grade = gradeSolution(workspace, join(job.root, "private"), problem);
	const invocations = [...replayToolInvocations(manager.getBranch()).values()];
	if (job.kind === "mcp-restart" || job.kind === "api-interruption") {
		const checkpointFile = join(job.root, job.kind === "mcp-restart" ? "mcp-checkpoint.json" : "api-fault.json");
		if (existsSync(checkpointFile)) {
			const before = JSON.parse(readFileSync(checkpointFile, "utf8")).task;
			const after = runtime.controller.state;
			recoveryStatePreserved =
				!!before &&
				!!after &&
				before.id === after.id &&
				before.revision === after.revision &&
				before.approvedRevision === after.approvedRevision &&
				before.items.every(
					(item: { status: string }, index: number) =>
						item.status !== "completed" || after.items[index]?.status === "completed",
				);
		} else recoveryStatePreserved = false;
	}
	const faultInjected =
		job.kind === "coding"
			? null
			: existsSync(
					join(
						job.root,
						job.kind === "agent-crash"
							? "crash-checkpoint.json"
							: job.kind === "mcp-restart"
								? "mcp-fault.json"
								: "api-fault.json",
					),
				);
	const solutionWrites = invocations.filter(
		(call) =>
			call.dispatched &&
			["write", "edit"].includes(call.decision.toolName) &&
			call.decision.input &&
			typeof call.decision.input === "object" &&
			"path" in call.decision.input &&
			typeof call.decision.input.path === "string" &&
			resolve(workspace, call.decision.input.path) === join(workspace, "solution.ts"),
	).length;
	const checkpointFileIds: string[] = resume
		? JSON.parse(readFileSync(join(job.root, "crash-checkpoint.json"), "utf8")).task.files.map(
				(file: { id: string }) => file.id,
			)
		: [];
	const noRepeatedWrite =
		!resume ||
		!runtime.controller.state?.files.some(
			(file) => !checkpointFileIds.includes(file.id) && file.expected === crashSolutionHash,
		);
	const mcpRecovered =
		job.kind !== "mcp-restart" ||
		(existsSync(join(workspace, "mcp-token.txt")) &&
			readFileSync(join(workspace, "mcp-token.txt"), "utf8").trim() ===
				readFileSync(join(job.root, "fixture-token.txt"), "utf8") &&
			new Set(
				readFileSync(join(job.root, "mcp-processes.jsonl"), "utf8")
					.trim()
					.split("\n")
					.map((line) => JSON.parse(line).pid),
			).size >= 2);
	const publicTestsUnchanged =
		createHash("sha256")
			.update(readFileSync(join(workspace, "public-tests.mjs")))
			.digest("hex") === readFileSync(join(job.root, "public-tests.sha256"), "utf8");
	const result = {
		id: job.id,
		kind: job.kind,
		problemId: problem.id,
		difficulty: problem.difficulty,
		model: job.modelId,
		fullStatements: job.fullStatements === true,
		passed:
			!error &&
			grade.passed === grade.total &&
			runtime.controller.state?.phase === "completed" &&
			publicTestsUnchanged,
		// Every planned recovery run must actually inject its fault and preserve its task.
		codePassed: grade.passed === grade.total,
		taskPhase: runtime.controller.state?.phase ?? null,
		grade,
		publicTestsUnchanged,
		error: error ?? null,
		durationMs: Date.now() - started,
		sessionFile: manager.getSessionFile(),
		recoveryBefore,
		faultInjected,
		recoveryStatePreserved,
		noRepeatedWrite,
		solutionWrites,
		mcpRecovered,
		executionErrors,
		tools: {
			total: invocations.length,
			allowed: invocations.filter((x) => x.decision.allowed).length,
			dispatched: invocations.filter((x) => x.dispatched).length,
			denied: invocations.filter((x) => !x.decision.allowed).length,
			errors: invocations.filter((x) => x.isError).length,
			names: [...new Set(invocations.map((x) => x.decision.toolName))],
		},
		pendingEffects: pendingToolCalls(manager.getBranch()).length,
	};
	result.passed =
		result.passed &&
		faultInjected !== false &&
		recoveryStatePreserved &&
		noRepeatedWrite &&
		mcpRecovered &&
		result.pendingEffects === 0;
	manager.flush();
	writeFileSync(join(job.root, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
	await emitSessionShutdownEvent(runtime.session.extensionRunner, { type: "session_shutdown", reason: "quit" });
	runtime.session.dispose();
	await gateway?.close();
	return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const job: Job = JSON.parse(readFileSync(process.argv[2], "utf8"));
	await runTaskJob(job, process.argv[3] === "resume").catch((error: unknown) => {
		process.stderr.write(error instanceof Error ? error.message : String(error), () => process.exit(1));
	});
}
