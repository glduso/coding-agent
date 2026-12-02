/** Run one SWE-bench attempt with the existing task runtime and container-only verification commands. */
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { replayToolInvocations } from "../../../coding-agent/src/core/tool-journal.ts";
import { createTaskEvalRuntime } from "../task-agent/runtime.ts";
import type { SwebenchTask } from "./dataset.ts";

export interface SwebenchJob {
	task: SwebenchTask;
	root: string;
	container: string;
	modelId: string;
	maxTools: number;
}

export function approveSwebenchCheck(wrapper: string, title: string, input: unknown): boolean {
	if (title !== "Allow run_check once?") return false;
	const fields = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
	const allowed =
		fields.executable === process.execPath &&
		Array.isArray(fields.args) &&
		fields.args.length >= 2 &&
		fields.args[0] === wrapper &&
		fields.args.slice(1).every((arg) => typeof arg === "string");
	if (!allowed)
		throw new Error(
			`验证命令参数不合规。使用 executable=${JSON.stringify(process.execPath)}，args=[${JSON.stringify(wrapper)},"python","-m","pytest",...测试参数]；Python 代码应通过 [包装器,"python","-c",代码] 执行。不要把 Python 代码传给 node -c。检查参数后再重试。`,
		);
	return true;
}

export async function runSwebenchJob(job: SwebenchJob): Promise<void> {
	const workspace = join(job.root, "workspace");
	const wrapper = join(job.root, "check.mjs");
	writeSwebenchCheck(job);
	const manager = SessionManager.create(workspace, join(job.root, "sessions"));
	writeFileSync(join(job.root, "session-path.txt"), manager.getSessionFile()!);
	const runtime = await createTaskEvalRuntime({
		root: job.root,
		manager,
		modelId: job.modelId,
		maxTools: job.maxTools,
		approveTool: (title, input) => approveSwebenchCheck(wrapper, title, input),
	});
	let timedOut = false;
	const timeout = setTimeout(() => {
		timedOut = true;
		void runtime.session.abort();
	}, 600000);
	const errors: string[] = [];
	const prompt = swebenchPrompt(job);
	writeFileSync(join(job.root, "prompt.txt"), prompt);
	try {
		for (
			let turn = 0;
			turn < 4 && !timedOut && !runtime.stopReason() && runtime.controller.state?.phase !== "completed";
			turn++
		) {
			try {
				await runtime.session.prompt(
					turn === 0
						? prompt
						: "继续当前已批准的任务；根据实际检查结果修复问题，完成计划项、运行最终检查并 finish_task。不要重新开始任务。",
				);
			} catch (error) {
				errors.push(error instanceof Error ? error.message : String(error));
			}
		}
	} finally {
		clearTimeout(timeout);
		manager.flush();
		const tools = [...replayToolInvocations(manager.getBranch()).values()];
		writeFileSync(
			join(job.root, "agent-result.json"),
			JSON.stringify(
				{
					instance_id: job.task.instance_id,
					taskPhase: runtime.controller.state?.phase,
					stopReason: runtime.stopReason(),
					timedOut,
					errors,
					sessionFile: manager.getSessionFile(),
					tools: {
						total: tools.length,
						denied: tools.filter((t) => !t.decision.allowed).length,
						errors: tools.filter((t) => t.isError).length,
					},
				},
				null,
				2,
			),
		);
		runtime.session.dispose();
		manager.close();
	}
}

// A fresh worker process receives the key; the reused runtime removes it before verification subprocesses.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const job = JSON.parse(readFileSync(resolve(process.argv[2]), "utf8")) as SwebenchJob;
	await runSwebenchJob(job);
}

/** Keep the host-owned wrapper identical across ordinary and recovery runs. */
export function writeSwebenchCheck(job: SwebenchJob): void {
	const wrapper = join(job.root, "check.mjs");
	// The agent cannot modify this host-owned wrapper. Only its repository is mounted in the container.
	writeFileSync(
		wrapper,
		`import {spawnSync} from 'node:child_process';\nconst args=process.argv.slice(2);\nif(!args.length)throw new Error('Supply a test command');\nconst result=spawnSync('docker',['exec','-w','/testbed',${JSON.stringify(job.container)},'/bin/bash','-lc','source /opt/miniconda3/etc/profile.d/conda.sh && conda activate testbed && exec "$@"','swebench-check',...args],{stdio:'inherit',timeout:120000});\nif(result.error)console.error(result.error.message);\nprocess.exit(result.status ?? 1);\n`,
	);
}

/** Use the same task instructions for baseline and fault runs. */
export function swebenchPrompt(job: SwebenchJob): string {
	const wrapper = join(job.root, "check.mjs");
	return `请修复当前仓库中的以下真实 GitHub Issue。当前代码已固定在起始提交 ${job.task.base_commit}。按现有任务机制检查代码、提交计划并等待脚本审批，然后修改仓库并验证。只修改必要的源代码或你新增的回归测试，不要通过修改已有测试断言规避问题。\n\n仓库：${job.task.repo}\n题号：${job.task.instance_id}\n\n## 完整原始 Issue\n${job.task.problem_statement}\n\n## 验证环境\n仓库已挂载到官方容器 /testbed。必须通过 run_check 运行容器内的 Python 测试；executable=${JSON.stringify(process.execPath)}，args=[${JSON.stringify(wrapper)},"python","-m","pytest",...测试参数]。Django 可用相同包装器运行 python tests/runtests.py 指定测试。你可自行选择符合仓库的真实测试命令，包装器会激活 testbed 环境。不要运行宿主机 Python 或 shell；不要下载标准答案。每次执行在审批回调中批准，保持计划与证据机制。完成后运行最终检查并 finish_task。`;
}
