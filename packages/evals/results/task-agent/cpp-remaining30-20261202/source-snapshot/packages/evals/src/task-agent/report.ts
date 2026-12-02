/** Report functional correctness, tool behavior and recovery separately, preserving the planned denominator. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { replayToolInvocations } from "../../../coding-agent/src/core/tool-journal.ts";
import { codingCases } from "./cases.ts";
import type { Job } from "./worker.ts";

interface Observation {
	id: string;
	kind: Job["kind"];
	passed: boolean;
	codePassed?: boolean;
	taskPhase?: string | null;
	error?: string | null;
	sessionFile?: string;
	faultInjected?: boolean | null;
	recoveryStatePreserved?: boolean;
	noRepeatedWrite?: boolean;
	mcpRecovered?: boolean;
	durationMs?: number;
	infrastructureError?: boolean;
	grade?: { passed: number; total: number; failures: string[] };
	tools?: { total: number; errors: number; denied: number; names: string[] };
}
const count = (items: Observation[], predicate: (item: Observation) => boolean) => items.filter(predicate).length;
const ratio = (n: number, total: number) => `${n}/${total}${total ? ` (${((100 * n) / total).toFixed(1)}%)` : ""}`;

/** A missing run is an unsuccessful planned run, not an omitted observation. */
export function writeTaskReport(root: string) {
	const protocol: {
		jobs: Job[];
		modelId: string;
		createdAt: string;
		fullStatements?: boolean;
		entryMode?: "json" | "leetcode" | "cpp";
	} = JSON.parse(readFileSync(join(root, "protocol.json"), "utf8"));
	const observations = protocol.jobs.map((job): Observation => {
		const path = join(job.root, "result.json");
		if (!existsSync(path))
			return { id: job.id, kind: job.kind, passed: false, infrastructureError: true, error: "Missing result" };
		const result = JSON.parse(readFileSync(path, "utf8")) as Observation;
		if (result.id !== job.id || result.kind !== job.kind || typeof result.passed !== "boolean")
			return {
				id: job.id,
				kind: job.kind,
				passed: false,
				infrastructureError: true,
				error: "Invalid result identity or score",
			};
		return result;
	});
	const coding = observations.filter((item) => item.kind === "coding");
	const tools = observations.filter((item) => item.kind === "tools");
	const codingByDifficulty = ["MEDIUM", "HARD"].map((difficulty) => {
		const cases = coding.filter((item) =>
			codingCases.some((problem) => `coding-${problem.id}` === item.id && problem.difficulty === difficulty),
		);
		return {
			difficulty,
			planned: cases.length,
			functionalPassed: count(cases, (item) => item.codePassed === true),
			taskCompleted: count(cases, (item) => item.passed),
		};
	});
	const recovery = ["agent-crash", "mcp-restart", "api-interruption"].map((kind) => {
		const cases = observations.filter((item) => item.kind === kind);
		return {
			kind,
			planned: cases.length,
			injected: count(cases, (item) => item.faultInjected === true),
			statePreserved: count(cases, (item) => item.faultInjected === true && item.recoveryStatePreserved === true),
			noRepeatedWrite: count(cases, (item) => item.faultInjected === true && item.noRepeatedWrite === true),
			completed: count(cases, (item) => item.passed),
		};
	});
	let calls = 0,
		failedCalls = 0,
		deniedCalls = 0,
		inputTokens = 0,
		outputTokens = 0,
		knownEstimatedCostUsd = 0,
		modelResponses = 0;
	const toolErrors = new Map<string, number>();
	const telemetryErrors: string[] = [];
	const intentFailures: Array<{ id: string; decisions: unknown[] }> = [];
	for (const job of protocol.jobs) {
		const usage = join(job.root, "usage.jsonl");
		if (existsSync(usage))
			for (const line of readFileSync(usage, "utf8").trim().split("\n")) {
				try {
					const entry = JSON.parse(line) as {
						usage: {
							input: number;
							output: number;
							cacheRead: number;
							cacheWrite: number;
							cost: { total: number };
						};
					};
					inputTokens += entry.usage.input + entry.usage.cacheRead + entry.usage.cacheWrite;
					outputTokens += entry.usage.output;
					knownEstimatedCostUsd += entry.usage.cost.total;
					modelResponses++;
				} catch {
					telemetryErrors.push(`${job.id}: incomplete usage record`);
				}
			}
		const sessionPath = join(job.root, "session-path.txt");
		const observed = observations.find((item) => item.id === job.id)!;
		const file = existsSync(sessionPath) ? readFileSync(sessionPath, "utf8") : observed.sessionFile;
		if (!file) continue;
		try {
			const manager = SessionManager.open(file);
			deniedCalls += [...replayToolInvocations(manager.getBranch()).values()].filter(
				(call) => !call.decision.allowed,
			).length;
			if (job.kind === "coding" && observed.taskPhase == null && !observed.infrastructureError)
				intentFailures.push({
					id: job.id,
					decisions: manager
						.getBranch()
						.flatMap((entry) =>
							entry.type === "custom" && entry.customType === "harness.intent.v1" ? [entry.data] : [],
						),
				});
			for (const entry of manager.getBranch())
				if (entry.type === "message" && entry.message.role === "toolResult") {
					calls++;
					if (entry.message.isError) {
						failedCalls++;
						const reason = entry.message.content
							.filter((part) => part.type === "text")
							.map((part) => part.text)
							.join("\n")
							.split("\n")[0]
							.slice(0, 180);
						const category = reason.startsWith("No successful evidence for")
							? "No successful evidence for referenced call in this plan item"
							: reason;
						const key = `${entry.message.toolName}: ${category}`;
						toolErrors.set(key, (toolErrors.get(key) ?? 0) + 1);
					}
				}
			manager.close();
		} catch {
			telemetryErrors.push(`${job.id}: session telemetry unavailable`);
		}
	}
	const summary = {
		model: protocol.modelId,
		fullStatements: protocol.fullStatements === true,
		entryMode: protocol.entryMode ?? "json",
		planned: protocol.jobs.length,
		completedRecords: protocol.jobs.filter((job) => existsSync(join(job.root, "result.json"))).length,
		finished: observations.filter((item) => !item.infrastructureError).length,
		coding: {
			planned: coding.length,
			functionalPassed: count(coding, (item) => item.codePassed === true),
			taskCompleted: count(coding, (item) => item.passed),
		},
		codingByDifficulty,
		tools: { planned: tools.length, passed: count(tools, (item) => item.passed), calls, failedCalls, deniedCalls },
		recovery,
		usage: { modelResponses, inputTokens, outputTokens, knownEstimatedCostUsd },
		telemetryErrors,
		intentFailures,
		commonToolErrors: [...toolErrors]
			.sort((left, right) => right[1] - left[1])
			.slice(0, 12)
			.map(([reason, n]) => ({ reason, count: n })),
		observations,
	};
	writeFileSync(join(root, "summary.json"), JSON.stringify(summary, null, 2));
	const lines = [
		"# Task Agent 真实模型评测报告",
		"",
		`模型：${protocol.modelId}。已有结果：${summary.completedRecords}/${protocol.jobs.length}；${summary.completedRecords === protocol.jobs.length ? "批次完成" : "批次仍在运行，未完成项尚不是最终结果"}。协议创建时间：${protocol.createdAt}（UTC）。`,
		"",
		protocol.entryMode === "cpp" || protocol.entryMode === "leetcode"
			? `本轮按力扣官方 ${protocol.entryMode === "cpp" ? "C++17" : "TypeScript"} 函数／类入口执行。测试器在外部转换 JSON 数据，提供 ListNode／TreeNode，并检查 void 函数修改后的输入。验收仍为有限本地用例，不是力扣官方 AC，也不证明全部复杂度或节点身份要求。`
			: "本轮使用固定 Hot100 题单与自行编写的本地测试，统一为 TypeScript solve(input) 的 JSON 接口；链表、树以数组编码。结果不是力扣官方 AC，也不证明所有复杂度和原生指针操作约束均满足。",
		protocol.fullStatements
			? "题面版本：力扣官方完整题面（原始 HTML、全部官方示例、约束、进阶要求和图片链接）及官方语言模板，另附测试调用说明。没有提交到力扣官方判题。"
			: "题面版本：自行编写的简化功能描述。",
		"",
		"## 编码与工具",
		"",
		"| 指标 | 结果 |",
		"| --- | --- |",
		`| 算法代码通过本地测试 | ${ratio(summary.coding.functionalPassed, coding.length)} |`,
		`| 编码任务完整完成（含计划、证据与最终验证） | ${ratio(summary.coding.taskCompleted, coding.length)} |`,
		...codingByDifficulty.map(
			(item) =>
				`| ${item.difficulty}：代码测试 / 完整完成 | ${ratio(item.functionalPassed, item.planned)} / ${ratio(item.taskCompleted, item.planned)} |`,
		),
		`| 定向工具场景通过 | ${ratio(summary.tools.passed, tools.length)} |`,
		`| 记录的工具结果为错误 | ${ratio(failedCalls, calls)} |`,
		`| 被权限拒绝的调用 | ${deniedCalls} |`,
		"",
		"工具场景按实际结果和权限判断，允许多种合理的读取/搜索路径。调用成功率不等于工具选择正确率；错误可能来自参数、计划证据、被拒绝的权限、预期故障或失败测试。",
		`本轮 ${intentFailures.length} 个编码运行未建立任务，仍计入失败；具体意图分类决策保存在 summary.json 的 intentFailures 中。`,
		"",
		"## 故障恢复",
		"",
		"| 故障 | 计划次数 | 实际注入 | 状态保留 | 恢复后完整完成 |",
		"| --- | --- | --- | --- | --- |",
		...recovery.map(
			(item) => `| ${item.kind} | ${item.planned} | ${item.injected} | ${item.statePreserved} | ${item.completed} |`,
		),
		"",
		"Agent 崩溃在文件效果已落盘、原生工具结果尚未落盘时强杀真实进程，再打开同一 Session。MCP 在请求处理中退出真实 stdio 子进程，再由原生客户端重连。API 故障通过转发真实 DeepSeek 请求的本地代理截断一次响应流。脚本使用原有审批界面回调，不直接批准控制器状态。",
		"",
		"每个失败、超时、未注入或缺失运行都保留在计划分母中。各 10 次仅代表本轮观测；状态保留与最终完成分别计数。",
		"",
		"## 用量",
		"",
		`模型响应记录 ${modelResponses} 条；已知输入（含缓存）${inputTokens} tokens，输出 ${outputTokens} tokens。按 Pi 模型目录估算的已知费用约 USD ${knownEstimatedCostUsd.toFixed(4)}。故障期间未返回的计费用量可能缺失，以 DeepSeek 账单为准。`,
		"",
		"## 常见工具错误",
		"",
		...summary.commonToolErrors.map((item) => `- ${item.count} 次：${item.reason.replace(/[\r\n]/g, " ")}`),
		"",
		"## 逐项结果",
		"",
		"| ID | 完整通过 | 代码测试 | 阶段 |",
		"| --- | --- | --- | --- |",
		...observations.map((item) => {
			const problem = codingCases.find((problem) => `coding-${problem.id}` === item.id);
			return `| ${problem ? `[${item.id}](${problem.url})` : item.id} | ${item.passed ? "通过" : "未通过"} | ${item.grade ? `${item.grade.passed}/${item.grade.total}` : "—"} | ${item.taskPhase ?? "—"} |`;
		}),
		"",
		"完整证据见每个运行目录中的 Session JSONL、approvals.jsonl、usage.jsonl、result.json；恢复运行另有故障标记和检查点。公开测试与独立验收测试分开，但本机执行不构成恶意代码安全沙箱。",
		"",
	];
	writeFileSync(join(root, "report.md"), lines.join("\n"));
	return summary;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const summary = writeTaskReport(resolve(process.argv[2]));
	console.log(
		JSON.stringify({
			planned: summary.planned,
			coding: summary.coding,
			tools: summary.tools,
			recovery: summary.recovery,
			usage: summary.usage,
		}),
	);
}
