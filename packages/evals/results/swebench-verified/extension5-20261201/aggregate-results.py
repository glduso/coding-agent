"""Combine the three frozen batches and audit this batch's saved artifacts; no model calls."""
import json
from pathlib import Path


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    current = Path(__file__).resolve().parent
    cohort = read_json(current / "cohort.json")
    latest = read_json(current / "summary.json")
    groups = [(current.parent / group["directory"], group["ids"]) for group in cohort["retainedBatches"]]
    groups.append((current, cohort["ids"]))
    rows = []
    seen = set()
    for root, ids in groups:
        summary = read_json(root / "summary.json")
        if (summary["model"], summary["datasetRevision"]) != (latest["model"], latest["datasetRevision"]):
            raise ValueError("Batch model or dataset differs")
        for instance in ids:
            if instance in seen or instance.startswith("django__"):
                raise ValueError(f"Duplicate or excluded instance: {instance}")
            seen.add(instance)
            item = next(row for row in summary["rows"] if row["instance_id"] == instance)
            observation = item.get("observation") or {}
            verdict = item.get("verdict")
            if item.get("baselineBlocked") or (verdict or {}).get("infra_failure") or observation.get("status") == "infrastructure_error":
                status = "环境受阻"
            elif verdict is None:
                status = "尚无有效判分"
            else:
                status = "通过" if verdict["resolved"] else "未解决"
            rows.append({**item, "status": status, "batch": str(root), "newAttempt": root == current})
    result = {
        "model": latest["model"], "datasetRevision": latest["datasetRevision"],
        "excludedRepos": cohort["excludedRepos"], "retained": len(rows) - len(cohort["ids"]),
        "newAttempts": len(cohort["ids"]), "planned": len(rows),
        "passed": sum(row["status"] == "通过" for row in rows),
        "unresolved": sum(row["status"] == "未解决" for row in rows),
        "blocked": sum(row["status"] == "环境受阻" for row in rows),
        "pending": sum(row["status"] == "尚无有效判分" for row in rows), "rows": rows,
    }
    output = current.parent / "combined15-no-django-20261201"
    output.mkdir(exist_ok=True)
    (output / "summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    lines = [
        "# SWE-bench Verified 累计评测（排除 Django）", "",
        f"模型：{result['model']}；保留历史 {result['retained']} 题，本轮新增 {result['newAttempts']} 题，共 {result['planned']} 道不同任务。",
        f"官方通过 {result['passed']} 题，未解决 {result['unresolved']} 题，环境受阻 {result['blocked']} 题，尚无有效判分 {result['pending']} 题。", "",
        "| 题号 | 结果 | 批次 |", "| --- | --- | --- |",
        *[f"| {row['instance_id']} | {row['status']} | {'本轮新增' if row['newAttempt'] else '历史保留'} |" for row in rows], "",
        "原有 10 题保留，包括未通过的 Pylint；本轮只实际运行新增 5 题。并非 15 题统一重跑。",
        "每题一次模型运行；不根据结果换题。模型预算与上一批一致：deepseek-flash、thinking off、100 次工具、10 分钟、最多 4 次 prompt；官方 Harness 5.0.2。",
        "题目取自冻结数据，使用完整原始 Issue。包装说明为中文，原始 Issue 保留英文。Agent 无法访问标准补丁和隐藏测试。",
        "这是固定选取的少量任务，不能外推为完整 SWE-bench Verified 500 题成绩。", "",
        *[f"批次报告：[{root.name}]({root.as_posix()}/report.md)" for root, _ in groups], "",
    ]
    (output / "report.md").write_text("\n".join(lines), encoding="utf-8")
    predictions = {row["instance_id"]: row for row in
                   (json.loads(line) for line in (current / "predictions.jsonl").read_text(encoding="utf-8").splitlines() if line)}
    audit = []
    for item in latest["rows"]:
        instance = item["instance_id"]
        agent = (item.get("observation") or {}).get("agent") or {}
        session = Path(agent["sessionFile"]) if agent.get("sessionFile") else None
        trace_dir = Path(str(session) + ".traces") if session else None
        trace_files = list(trace_dir.glob("*.json")) if trace_dir else []
        patch = current / instance / "model.patch"
        audit.append({"id": instance,
                      "patchMatches": instance in predictions and patch.exists() and patch.read_bytes().decode("utf-8") == predictions[instance]["model_patch"],
                      "sessionExists": session is not None and session.is_file(),
                      "traceFiles": len(trace_files),
                      "runningTraceFiles": sum("running" in path.name for path in trace_files)})
    (current / "artifact-audit.json").write_text(json.dumps(audit, indent=2), encoding="utf-8")
    print(json.dumps({key: value for key, value in result.items() if key != "rows"}, ensure_ascii=False, indent=2))
    print(json.dumps(audit, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
