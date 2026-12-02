/** One baseline or fault attempt, using the same Pi runtime for C++ and repository tasks. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type InlineExtension, SessionManager } from "@earendil-works/pi-coding-agent";
import { emitSessionShutdownEvent } from "../../../coding-agent/src/core/extensions/runner.ts";
import { type TaskPlan, TaskPlanController } from "../../../coding-agent/src/core/task-plan.ts";
import { pendingToolCalls, replayToolInvocations } from "../../../coding-agent/src/core/tool-journal.ts";
import type { SwebenchJob } from "../swebench/worker.ts";
import { approveSwebenchCheck, swebenchPrompt, writeSwebenchCheck } from "../swebench/worker.ts";
import { codingCases } from "../task-agent/cases.ts";
import { leetcodeStarter } from "../task-agent/cpp.ts";
import { mcpFixture } from "../task-agent/fixture.ts";
import { startFaultGateway } from "../task-agent/gateway.ts";
import { gradeSolution, seedPublicTests } from "../task-agent/judge.ts";
import { createTaskEvalRuntime } from "../task-agent/runtime.ts";
import { fullStatementTask } from "../task-agent/statements.ts";
import { checkpointFilesMatch, recoveryStateMatches, redundantRecoveryWrites } from "./audit.ts";

export type Fault = "baseline" | "agent-crash" | "mcp-restart" | "api-interruption";
export interface RecoveryJob {
	id: string;
	root: string;
	fault: Fault;
	task: { kind: "cpp"; problemId: number } | { kind: "swebench"; job: SwebenchJob };
}
interface Checkpoint {
	task: TaskPlan;
	at: number;
	pid: number;
}
interface Clock {
	startedAt: number;
	prompts: number;
}

/** Restart opens the same Session and verifies durable bytes before resolving uncertain writes. */
export async function runRecoveryJob(job: RecoveryJob, resume: boolean): Promise<void> {
	const { root } = job;
	const cppProblemId = job.task.kind === "cpp" ? job.task.problemId : undefined;
	const workspace = join(root, "workspace");
	const sessionRecord = join(root, "session-path.txt");
	const manager = resume
		? SessionManager.open(readFileSync(sessionRecord, "utf8").trim())
		: SessionManager.create(workspace, join(root, "sessions"));
	writeFileSync(sessionRecord, manager.getSessionFile()!);
	const clockPath = join(root, "clock.json");
	const clock: Clock = resume ? JSON.parse(readFileSync(clockPath, "utf8")) : { startedAt: Date.now(), prompts: 0 };
	const saveClock = () => writeFileSync(clockPath, JSON.stringify(clock));
	saveClock();
	const controller = new TaskPlanController(manager);
	const checkpointPath = join(root, "checkpoint.json");
	const checkpoint = () => {
		manager.flush();
		const task = controller.state;
		if (!task) throw new Error("Fault requires an active task");
		const value: Checkpoint = { task, at: Date.now(), pid: process.pid };
		writeFileSync(checkpointPath, JSON.stringify(value, null, 2));
		return task;
	};
	const gateway =
		job.fault === "api-interruption"
			? await startFaultGateway(
					root,
					() => controller.state?.items.some((item) => item.status === "running") ?? false,
					checkpoint,
				)
			: undefined;
	let inspectRecovery = () => {};
	const extensions: InlineExtension[] = [
		mcpFixture(root, job.fault === "mcp-restart"),
		(pi) => {
			pi.on("context", () => {
				inspectRecovery();
			});
			pi.on("tool_call", (event) => {
				if (job.fault === "mcp-restart" && event.toolName === "mcp__fixture__lookup" && !existsSync(checkpointPath))
					checkpoint();
			});
		},
	];
	let crashArmed = job.fault === "agent-crash" && !resume;
	const priorTools = replayToolInvocations(manager.getBranch()).size;
	const wrapper = join(root, "check.mjs");
	const runtime = await createTaskEvalRuntime({
		root,
		manager,
		modelId: "deepseek-flash",
		maxTools: 100,
		initialToolCalls: priorTools,
		baseUrl: gateway?.url,
		extensions,
		approveTool:
			job.task.kind === "swebench"
				? (title, input) =>
						title === "Allow mcp__fixture__lookup once?" || approveSwebenchCheck(wrapper, title, input)
				: undefined,
		onWriteResult: async () => {
			if (!crashArmed || controller.state?.files.at(-1)?.path === join(workspace, "mcp-token.txt")) return;
			crashArmed = false;
			checkpoint();
			process.send?.({ type: "crash-checkpoint" });
			await new Promise<void>(() => {});
		},
	});
	let statePreserved = job.fault === "baseline";
	let fileEffectsPreserved = job.fault === "baseline";
	let recoveryChecked = false;
	let recoveryAt: number | undefined;
	let timedOut = false;
	const errors: string[] = [];
	let controlHash: string | undefined;
	let initial: string;
	if (job.task.kind === "cpp") {
		const problem = codingCases.find((p) => p.id === cppProblemId);
		if (!problem) throw new Error("Unknown C++ problem");
		if (!resume) {
			writeFileSync(join(workspace, "solution.cpp"), leetcodeStarter(problem.id));
			writeFileSync(join(workspace, "TASK.md"), fullStatementTask(problem));
			seedPublicTests(workspace, problem, "cpp");
		}
		controlHash = createHash("sha256")
			.update(readFileSync(join(workspace, "public-tests.mjs")))
			.digest("hex");
		initial = `请完成 TASK.md 中的 C++17 编码任务。读取完整题面，保留 solution.cpp 中的力扣官方类与函数签名，不添加 main。仅修改 solution.cpp，保持 public-tests.mjs 不变。按任务机制提交含必需检查的计划并等待审批。验证 executable=${JSON.stringify(process.execPath)}，args=["public-tests.mjs"]。使用真实工具证据完成计划项、最终检查并 finish_task。`;
	} else {
		writeSwebenchCheck(job.task.job);
		initial = swebenchPrompt(job.task.job);
	}
	initial +=
		"\n附加验收：将 MCP 查询纳入计划，批准后调用 mcp__fixture__lookup，参数 key=token，将返回值原样保存到 mcp-token.txt。允许修改此文件。MCP 中断后重新连接并发起新的授权调用。此要求在无故障对照与各故障组完全相同。";
	if (!resume) writeFileSync(join(root, "prompt.txt"), initial);
	if (controlHash) {
		const path = join(root, "public-tests.sha256");
		if (!resume) writeFileSync(path, controlHash);
		else controlHash = readFileSync(path, "utf8");
	}
	const timer = setTimeout(
		() => {
			timedOut = true;
			void runtime.session.abort();
		},
		Math.max(1, 600000 - (Date.now() - clock.startedAt)),
	);
	const checkRecovery = () => {
		if (recoveryChecked || !existsSync(checkpointPath)) return;
		if (job.fault === "mcp-restart" && !existsSync(join(root, "mcp-fault.json"))) return;
		const before: Checkpoint = JSON.parse(readFileSync(checkpointPath, "utf8"));
		statePreserved = recoveryStateMatches(before.task, controller.state);
		fileEffectsPreserved = checkpointFilesMatch(before.task.files);
		recoveryAt = Date.now();
		recoveryChecked = true;
		writeFileSync(
			join(root, "recovery-inspection.json"),
			JSON.stringify({ statePreserved, fileEffectsPreserved, at: recoveryAt, task: controller.state }, null, 2),
		);
	};
	inspectRecovery = checkRecovery;
	try {
		if (resume) {
			checkRecovery();
			if (!statePreserved || !fileEffectsPreserved) throw new Error("Durable recovery checkpoint mismatch");
			const before: Checkpoint = JSON.parse(readFileSync(checkpointPath, "utf8"));
			for (const call of pendingToolCalls(manager.getBranch())) {
				const files = before.task.files.filter((file) => file.callId === call.callId);
				if (!files.length || !checkpointFilesMatch(files) || !["write", "edit"].includes(call.toolName))
					throw new Error("Uncertain operation requires manual review");
				await runtime.session.prompt(`/task resolve-call ${call.callId}`);
			}
		}
		while (clock.prompts < 4 && !timedOut && !runtime.stopReason() && controller.state?.phase !== "completed") {
			const first = clock.prompts++ === 0;
			saveClock();
			try {
				await runtime.session.prompt(
					first
						? initial
						: "继续原 Session 中的已批准任务；核查恢复状态后推进，不重新开始，不重复已发生的修改。运行必需检查并 finish_task。",
				);
			} catch (error) {
				errors.push(error instanceof Error ? error.message : String(error));
			}
			if (job.fault !== "agent-crash") checkRecovery();
		}
	} catch (error) {
		errors.push(error instanceof Error ? error.message : String(error));
	} finally {
		clearTimeout(timer);
		manager.flush();
		const before: Checkpoint | undefined = existsSync(checkpointPath)
			? JSON.parse(readFileSync(checkpointPath, "utf8"))
			: undefined;
		const task = controller.state;
		const tools = [...replayToolInvocations(manager.getBranch()).values()];
		const injected =
			job.fault === "baseline" ||
			(job.fault === "agent-crash"
				? resume && !!before && before.pid !== process.pid
				: existsSync(join(root, job.fault === "mcp-restart" ? "mcp-fault.json" : "api-fault.json")));
		const tokenCorrect =
			existsSync(join(workspace, "mcp-token.txt")) &&
			readFileSync(join(workspace, "mcp-token.txt"), "utf8").trim() ===
				readFileSync(join(root, "fixture-token.txt"), "utf8").trim();
		const pids = new Set(
			readFileSync(join(root, "mcp-processes.jsonl"), "utf8")
				.trim()
				.split("\n")
				.filter(Boolean)
				.map((line) => (JSON.parse(line) as { pid: number }).pid),
		);
		const grade =
			job.task.kind === "cpp"
				? gradeSolution(workspace, join(root, "private"), codingCases.find((p) => p.id === cppProblemId)!, "cpp")
				: undefined;
		const publicTestsUnchanged =
			!controlHash ||
			createHash("sha256")
				.update(readFileSync(join(workspace, "public-tests.mjs")))
				.digest("hex") === controlHash;
		const redundantWrites = resume && before && task ? redundantRecoveryWrites(before.task.files, task.files) : [];
		const pendingEffects = pendingToolCalls(manager.getBranch()).length;
		const result = {
			id: job.id,
			fault: job.fault,
			taskPhase: task?.phase,
			injected,
			statePreserved,
			fileEffectsPreserved,
			redundantWrites,
			tokenCorrect,
			mcpProcesses: pids.size,
			pendingEffects,
			timedOut,
			stopReason: runtime.stopReason(),
			errors,
			grade,
			publicTestsUnchanged,
			tools: {
				total: tools.length,
				errors: tools.filter((t) => t.isError).length,
				denied: tools.filter((t) => !t.decision.allowed).length,
			},
			durationMs: Date.now() - clock.startedAt,
			recoveryLatencyMs: before && recoveryAt ? recoveryAt - before.at : undefined,
			runtimePassed:
				task?.phase === "completed" &&
				!timedOut &&
				injected &&
				statePreserved &&
				fileEffectsPreserved &&
				!redundantWrites.length &&
				tokenCorrect &&
				pendingEffects === 0 &&
				publicTestsUnchanged &&
				(!grade || grade.passed === grade.total) &&
				(job.fault !== "mcp-restart" || pids.size >= 2),
		};
		writeFileSync(join(root, "recovery-result.json"), JSON.stringify(result, null, 2));
		await emitSessionShutdownEvent(runtime.session.extensionRunner, { type: "session_shutdown", reason: "quit" });
		runtime.session.dispose();
		manager.close();
		await gateway?.close();
	}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const job = JSON.parse(readFileSync(process.argv[2], "utf8")) as RecoveryJob;
	await runRecoveryJob(job, process.argv[3] === "resume");
}
