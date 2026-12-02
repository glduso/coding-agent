"""Report explicitly selected historical and new outcomes without overwriting prior reports."""
import json
from pathlib import Path


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    output = Path(__file__).resolve().parent
    base = output.parent
    selection = read_json(output / "selection.json")
    previous = read_json(base / selection["previousSummary"])
    historical = {row["instance_id"]: row for row in previous["rows"]}
    rows = [{**historical[instance], "maxTools": 100, "resultKind": "retained"}
            for instance in selection["retainedIds"]]
    audit = []
    for run in selection["newRuns"]:
        root = base / run["directory"]
        protocol = read_json(root / "protocol.json")
        summary = read_json(root / "summary.json")
        if protocol["ids"] != [run["id"]] or protocol["maxTools"] != run["maxTools"]:
            raise ValueError("New run differs from the preselected task or budget")
        if summary["model"] != previous["model"] or summary["datasetRevision"] != previous["datasetRevision"]:
            raise ValueError("Model or dataset identity differs")
        if not summary["sourceUnchanged"] or not summary["workingSourceUnchanged"]:
            raise ValueError("New run source integrity failed")
        row = summary["rows"][0]
        observation = row.get("observation") or {}
        verdict = row.get("verdict")
        if row.get("baselineBlocked") or (verdict or {}).get("infra_failure") or observation.get("status") == "infrastructure_error":
            status = "环境受阻"
        elif verdict is None:
            status = "尚无有效判分"
        else:
            status = "通过" if verdict["resolved"] else "未解决"
        rows.append({**row, "status": status, "batch": str(root), "maxTools": run["maxTools"], "resultKind": run["kind"]})
        predictions = [json.loads(line) for line in (root / "predictions.jsonl").read_text(encoding="utf-8").splitlines() if line]
        agent = observation.get("agent") or {}
        session = Path(agent["sessionFile"]) if agent.get("sessionFile") else None
        traces = list(Path(str(session) + ".traces").glob("*.json")) if session else []
        audit.append({"id": run["id"], "protocolMaxTools": protocol["maxTools"],
                      "jobMaxTools": read_json(root / run["id"] / "job.json")["maxTools"],
                      "patchMatches": len(predictions) == 1 and predictions[0]["instance_id"] == run["id"] and
                      predictions[0]["model_patch"] == (root / run["id"] / "model.patch").read_bytes().decode("utf-8"),
                      "sessionExists": session is not None and session.is_file(), "traceFiles": len(traces),
                      "runningTraceFiles": sum("running" in path.name for path in traces)})
    ids = [row["instance_id"] for row in rows]
    if len(ids) != 15 or len(set(ids)) != 15 or any(instance in ids for instance in selection["removedIds"]) or any(instance.startswith("django__") for instance in ids):
        raise ValueError("Current cohort contains duplicate, missing, or removed tasks")
    result = {
        "model": previous["model"], "datasetRevision": previous["datasetRevision"], "planned": len(rows),
        "passed": sum(row["status"] == "通过" for row in rows),
        "unresolved": sum(row["status"] == "未解决" for row in rows),
        "blocked": sum(row["status"] == "环境受阻" for row in rows),
        "pending": sum(row["status"] == "尚无有效判分" for row in rows),
        "budgetGroups": [{"maxTools": limit, "planned": sum(row["maxTools"] == limit for row in rows),
                          "passed": sum(row["maxTools"] == limit and row["status"] == "通过" for row in rows)}
                         for limit in (100, 200)],
        "removedIds": selection["removedIds"], "previousSeaborn": historical["mwaskom__seaborn-3069"], "rows": rows,
    }
    for name, value in (("summary.json", result), ("artifact-audit.json", audit)):
        (output / name).write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
    labels = {"retained": "历史保留", "rerun": "提高预算重测", "replacement": "替换新题"}
    new_seaborn = next(row for row in rows if row["instance_id"] == "mwaskom__seaborn-3069")
    lines = [
        "# SWE-bench Verified 当前题单（Requests-1724 已替换）", "",
        f"当前 15 道不同任务：通过 {result['passed']}，未解决 {result['unresolved']}，环境阻塞 {result['blocked']}，尚无有效判分 {result['pending']}。",
        "保留历史 13 题，本轮新增两个模型运行：Seaborn-3069 以 200 次工具上限独立重测；Astropy-14995 以 100 次上限替换 Requests-1724。", "",
        "| 题号 | 结果 | 工具上限 | 记录来源 |", "| --- | --- | --- | --- |",
        *[f"| {row['instance_id']} | {row['status']} | {row['maxTools']} | {labels[row['resultKind']]} |" for row in rows], "",
        "## Seaborn 两次运行对照", "",
        "| 运行 | 工具上限 | 实际工具调用 | 任务状态 | 官方判分 |", "| --- | --- | --- | --- | --- |",
        "| 历史首次 | 100 | 100 | executing | 未解决 |",
        f"| 本轮重测 | 200 | {new_seaborn['observation']['agent']['tools']['total']} | {new_seaborn['observation']['agent']['taskPhase']} | {new_seaborn['status']} |", "",
        "两次均从原始提交开始，重测没有使用历史补丁、失败分析或隐藏测试。时间上限仍为 10 分钟，最多 4 次 prompt，模型仍为 deepseek-flash、thinking off。",
        "两次是独立模型轨迹，结果差异不能单独归因为工具预算变化。原始 100 次失败仍保留；当前题单选用用户指定的 200 次重测结果，不是选择两次中的最佳结果。", "",
        "## 统计口径", "",
        selection["reportingRule"],
        "当前 14 题使用 100 次工具上限，Seaborn 单题使用 200 次。Requests-1724 不在当前统计中，其证书/网络阻塞结果仍保留在历史目录；Django 继续排除。",
        "本轮不重新运行其余 13 题，不能把当前表理解为统一预算、每题首次尝试的完整基准成绩。", "",
        *[f"本轮报告：[{run['directory']}]({(base / run['directory'] / 'report.md').as_posix()})" for run in selection["newRuns"]],
        f"历史当前 15 题报告：[保留原件]({(base / 'combined15-no-django-20261201/report.md').as_posix()})", "",
    ]
    (output / "report.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({key: value for key, value in result.items() if key not in ("rows", "previousSeaborn")}, ensure_ascii=False, indent=2))
    print(json.dumps(audit, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
