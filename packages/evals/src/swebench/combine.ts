/** Combine retained historical cases and a new frozen cohort without rerunning or overwriting either batch. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

interface Row {
	instance_id: string;
	observation?: { status: string; agent?: { taskPhase?: string } };
	verdict?: { resolved: boolean; infra_failure?: boolean };
	baselineBlocked?: boolean;
	gradingRunId: string;
}
interface Summary {
	model: string;
	datasetRevision: string;
	rows: Row[];
}

const previous = resolve(process.argv[2]),
	current = resolve(process.argv[3]),
	output = resolve(process.argv[4]);
const prior = JSON.parse(readFileSync(join(previous, "summary.json"), "utf8")) as Summary;
const next = JSON.parse(readFileSync(join(current, "summary.json"), "utf8")) as Summary;
const cohort = JSON.parse(readFileSync(join(current, "cohort.json"), "utf8")) as {
	ids: string[];
	retainedPreviousIds: string[];
};
if (prior.model !== next.model || prior.datasetRevision !== next.datasetRevision)
	throw new Error("Batch model or dataset identity differs");
const groups = [
	{ root: previous, ids: cohort.retainedPreviousIds, summary: prior },
	{ root: current, ids: cohort.ids, summary: next },
];
const rows = groups.flatMap((group) =>
	group.ids.map((id) => {
		if (id.startsWith("django__")) throw new Error("Django is excluded from the active cohort");
		const row = group.summary.rows.find((row) => row.instance_id === id);
		if (!row) throw new Error(`Missing planned instance: ${id}`);
		let status = "尚无有效判分";
		if (row.baselineBlocked || row.verdict?.infra_failure || row.observation?.status === "infrastructure_error")
			status = "环境受阻";
		else if (row.verdict) status = row.verdict.resolved ? "通过" : "未解决";
		return {
			instance_id: id,
			status,
			batch: group.root,
			gradingRunId: row.gradingRunId,
			taskPhase: row.observation?.agent?.taskPhase,
		};
	}),
);
if (new Set(rows.map((row) => row.instance_id)).size !== rows.length) throw new Error("Duplicate combined instances");
const result = {
	model: next.model,
	datasetRevision: next.datasetRevision,
	excludedRepos: ["django/django"],
	retained: cohort.retainedPreviousIds.length,
	newAttempts: cohort.ids.length,
	planned: rows.length,
	passed: rows.filter((row) => row.status === "通过").length,
	unresolved: rows.filter((row) => row.status === "未解决").length,
	blocked: rows.filter((row) => row.status === "环境受阻").length,
	pending: rows.filter((row) => row.status === "尚无有效判分").length,
	rows,
};
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "summary.json"), JSON.stringify(result, null, 2));
writeFileSync(
	join(output, "report.md"),
	[
		"# SWE-bench Verified 合并评测（排除 Django）",
		"",
		`模型：${result.model}；保留历史 ${result.retained} 题，新增 ${result.newAttempts} 题，共 ${result.planned} 道不同任务。`,
		`确认通过 ${result.passed} 题，未解决 ${result.unresolved} 题，环境受阻 ${result.blocked} 题，尚无有效判分 ${result.pending} 题。`,
		"",
		"| 题号 | 结果 | 任务状态 | 批次 |",
		"| --- | --- | --- | --- |",
		...rows.map(
			(row) =>
				`| ${row.instance_id} | ${row.status} | ${row.taskPhase ?? "—"} | ${row.batch === previous ? "历史保留" : "新增实测"} |`,
		),
		"",
		"这是两批结果的合并，不是十题统一重跑。Django 根据用户要求排除，原始日志和标准补丁对照仍留在历史目录。",
		"新增题号在模型调用前固定；失败和环境问题不以其他题目替换。少量低难度试跑不能代表完整 500 题表现。",
		`历史批次：[报告](${previous.replaceAll("\\", "/")}/report.md)`,
		`新增批次：[报告](${current.replaceAll("\\", "/")}/report.md)`,
		"",
	].join("\n"),
);
console.log(
	JSON.stringify(
		{
			planned: result.planned,
			passed: result.passed,
			unresolved: result.unresolved,
			blocked: result.blocked,
			pending: result.pending,
		},
		null,
		2,
	),
);
