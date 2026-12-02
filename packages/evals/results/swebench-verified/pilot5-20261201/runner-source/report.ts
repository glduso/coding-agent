/** Join fixed-cohort observations with official verdicts; missing outcomes remain explicit. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

interface AgentResult {
	taskPhase?: string;
	timedOut: boolean;
	tools: { total: number; denied: number; errors: number };
}
interface Observation {
	instance_id: string;
	status: string;
	agent?: AgentResult;
	patchBytes?: number;
	error?: string;
	preparationHistory?: unknown;
}
interface Verdict {
	resolved: boolean;
	infra_failure?: boolean;
	patch_successfully_applied?: boolean;
	tests_status?: Record<string, { success: string[]; failure: string[] }>;
}
interface Usage {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	cost: { total: number };
}

const root = resolve(process.argv[2]);
// All JSON below is host-owned evaluation output, never a source of execution authority.
const protocol = JSON.parse(readFileSync(join(root, "protocol.json"), "utf8")) as {
	ids: string[];
	modelId: string;
	datasetRevision: string;
	sourceHashes: Record<string, string>;
};
const observations = JSON.parse(readFileSync(join(root, "observations.json"), "utf8")) as Observation[];
const gradingCommand = JSON.parse(readFileSync(join(root, "grading-command.json"), "utf8")) as string[];
const gradingRunId = gradingCommand[gradingCommand.indexOf("--run_id") + 1];
const sourcesPath = join(root, "grading-sources.json");
const gradingSources = existsSync(sourcesPath)
	? (JSON.parse(readFileSync(sourcesPath, "utf8")) as Record<string, string>)
	: Object.fromEntries(protocol.ids.map((id) => [id, gradingRunId]));
const goldSourcesPath = join(root, "gold-controls.json");
const goldSources = existsSync(goldSourcesPath)
	? (JSON.parse(readFileSync(goldSourcesPath, "utf8")) as Record<string, string>)
	: {};

function failedTests(verdict: Verdict | undefined): Set<string> {
	return new Set(["FAIL_TO_PASS", "PASS_TO_PASS"].flatMap((group) => verdict?.tests_status?.[group]?.failure ?? []));
}
const workingSourceUnchanged = Object.entries(protocol.sourceHashes).every(
	([name, hash]) =>
		createHash("sha256")
			.update(readFileSync(new URL(name, import.meta.url)))
			.digest("hex") === hash,
);
const sourceUnchanged = Object.entries(protocol.sourceHashes).every(([name, hash]) => {
	const snapshot = join(root, "runner-source", name.replaceAll("../", "").replaceAll("/", "__"));
	return existsSync(snapshot) && createHash("sha256").update(readFileSync(snapshot)).digest("hex") === hash;
});
const rows = protocol.ids.map((id) => {
	const observation = observations.find((row) => row.instance_id === id);
	const verdictPath = join(root, "logs/run_evaluation", gradingSources[id], protocol.modelId, id, "report.json");
	const verdict = existsSync(verdictPath)
		? (JSON.parse(readFileSync(verdictPath, "utf8")) as Record<string, Verdict>)[id]
		: undefined;
	const goldPath = goldSources[id]
		? join(root, "logs/run_evaluation", goldSources[id], "gold", id, "report.json")
		: undefined;
	const goldVerdict =
		goldPath && existsSync(goldPath)
			? (JSON.parse(readFileSync(goldPath, "utf8")) as Record<string, Verdict>)[id]
			: undefined;
	const modelFailures = failedTests(verdict),
		goldFailures = failedTests(goldVerdict);
	const sameFailuresAsGold =
		goldFailures.size > 0 &&
		modelFailures.size === goldFailures.size &&
		[...goldFailures].every((test) => modelFailures.has(test));
	const originalUsageFile = join(root, id, "usage.jsonl");
	const validUsageFile = join(root, id, "valid-attempt", "usage.jsonl");
	const usageFile = existsSync(validUsageFile) ? validUsageFile : originalUsageFile;
	const discardedModelRequests = existsSync(validUsageFile)
		? readFileSync(originalUsageFile, "utf8").trim().split("\n").filter(Boolean).length
		: 0;
	const requests = existsSync(usageFile)
		? readFileSync(usageFile, "utf8")
				.trim()
				.split("\n")
				.filter(Boolean)
				.map((line) => JSON.parse(line) as { usage: Usage })
		: [];
	const usage = requests.reduce(
		(total, row) => ({
			input: total.input + row.usage.input,
			output: total.output + row.usage.output,
			cacheRead: total.cacheRead + row.usage.cacheRead,
			cacheWrite: total.cacheWrite + row.usage.cacheWrite,
			costUsd: total.costUsd + row.usage.cost.total,
		}),
		{ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, costUsd: 0 },
	);
	return {
		instance_id: id,
		observation,
		verdict,
		goldVerdict,
		sameFailuresAsGold,
		baselineBlocked: goldVerdict !== undefined && !goldVerdict.resolved,
		gradingRunId: gradingSources[id],
		modelRequests: requests.length,
		discardedModelRequests,
		usage,
	};
});
const summary = {
	planned: protocol.ids.length,
	generated: rows.filter((row) => row.observation?.status === "prediction_generated").length,
	graded: rows.filter((row) => row.verdict !== undefined).length,
	resolved: rows.filter((row) => row.verdict?.resolved).length,
	baselineBlocked: rows.filter((row) => row.baselineBlocked).length,
	infrastructureErrors: rows.filter(
		(row) => row.observation?.status === "infrastructure_error" || row.verdict?.infra_failure,
	).length,
	sourceUnchanged,
	workingSourceUnchanged,
	gradingRunId,
	gradingSources,
	discardedModelRequests: rows.reduce((total, row) => total + row.discardedModelRequests, 0),
	invalidAttempts: protocol.ids.filter((id) => existsSync(join(root, id, "invalid-attempt.json"))).length,
	recoveredPreparationErrors: rows.filter((row) => row.observation?.preparationHistory !== undefined).length,
	model: protocol.modelId,
	datasetRevision: protocol.datasetRevision,
	rows,
};
writeFileSync(join(root, "summary.json"), JSON.stringify(summary, null, 2));
const lines = [
	"# SWE-bench Verified 五题试跑结果",
	"",
	`模型：${protocol.modelId}；每题保留一次有效运行（无效运行另列）；官方 Harness：5.0.2；数据版本：${protocol.datasetRevision}。`,
	"",
	`计划 ${summary.planned} 题，生成补丁 ${summary.generated} 题，取得官方判分 ${summary.graded} 题，解决 ${summary.resolved} 题；运行器/Harness 显式标记的基础设施错误 ${summary.infrastructureErrors} 题。`,
	`标准补丁对照未通过的题：${summary.baselineBlocked}。原始官方判分保留；这类题暂不据此认定 Agent 编码失败。`,
	`推理源码快照校验：${sourceUnchanged ? "与 protocol 的运行前哈希一致" : "缺失或不一致，需核查"}。`,
	`当前工作树源码与该快照：${workingSourceUnchanged ? "一致" : "不同；本次所有模型运行结束后已修复准备流程，快照保留本次使用的原版"}。`,
	`最新官方判分 ID：${gradingRunId}；每题来源见 grading-sources.json；已修复且保留记录的环境准备故障：${summary.recoveredPreparationErrors}。`,
	"",
	"| 题号 | 任务状态 | 官方判分 | 工具调用/错误/拒绝 | 模型请求 |",
	"| --- | --- | --- | --- | --- |",
	...rows.map((row) => {
		let status = "尚无判分";
		if (row.baselineBlocked) status = "未解决；标准补丁亦未通过";
		else if (row.verdict?.infra_failure) status = "环境失败";
		else if (row.verdict) status = row.verdict.resolved ? "通过" : "未解决";
		const tools = row.observation?.agent?.tools;
		const counts = tools ? `${tools.total}/${tools.errors}/${tools.denied}` : "—";
		return `| ${row.instance_id} | ${row.observation?.agent?.taskPhase ?? row.observation?.status ?? "缺失"} | ${status} | ${counts} | ${row.modelRequests} |`;
	}),
	"",
	"## 解释与限制",
	"",
	...rows
		.filter((row) => row.goldVerdict)
		.map(
			(row) =>
				`${row.instance_id} 标准补丁对照：resolved=${row.goldVerdict!.resolved}；验收失败项与 Agent 完全相同=${row.sameFailuresAsGold}。详见 gold-controls.json 对应的 gold/report.json 和原始测试日志。该对照不调用模型。`,
		),
	"通过以官方 resolved 为准，Agent 自报完成或本地检查通过不等于官方通过。此处是五道低难度、跨仓库试跑，不能外推为完整 500 题成绩。",
	"模型请求统计包含意图分类；usage 和 cost 是返回用量及目录估算，不能替代账单。",
	summary.invalidAttempts
		? `Django 因准备过程与推理并发、覆盖 Agent 测试文件而废弃一次运行；未作为编码失败计分。其后完整同步准备再运行一次，原始记录保留在 invalid-attempt.json。实际共 ${summary.generated + summary.invalidAttempts} 次 Agent 运行，其中 ${summary.generated} 次有效；废弃运行的模型请求 ${summary.discardedModelRequests} 次另记，不计入表中有效请求。`
		: "本轮没有因基础设施原因废弃的模型运行。",
	"Windows 初次未适配 LF 的判分无效；Django 无效尝试的补丁还混入了解包文件，原补丁和字节核对证明已保留。换行传输及基线规范化本身不修改模型代码或测试规则；另行作废并重做的 Django 运行已在上文明确列出。最终使用每题 grading-sources.json 指向的官方判分。",
	"scikit-learn 额外保留官方镜像中的编译扩展以支持导出源码后的本地验证，来源和说明保存在该题目录。",
	"各题目录含 prompt.txt、job.json、image.json、approvals.jsonl、usage.jsonl、model.patch、agent-result.json、session-path.txt、Session JSONL 及 .traces/。官方逐测试明细在 logs/run_evaluation/*-lf/ 下。",
	"",
];
writeFileSync(join(root, "report.md"), lines.join("\n"));
console.log(
	JSON.stringify(
		{
			planned: summary.planned,
			generated: summary.generated,
			graded: summary.graded,
			resolved: summary.resolved,
			infrastructureErrors: summary.infrastructureErrors,
			sourceUnchanged,
		},
		null,
		2,
	),
);
