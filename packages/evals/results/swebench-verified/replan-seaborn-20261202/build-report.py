"""Aggregate two post-change reruns, preserving every historical outcome and auditing artifacts."""
import hashlib
import json
from pathlib import Path


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def main():
    root = Path(__file__).resolve().parent
    manifest = read(root / "manifest.json")
    previous = read(root / manifest["previousSummary"])
    project = root.parents[4]
    sources = []
    for source in manifest["agentSources"]:
        snapshot = root / source["snapshot"]
        live = project / source["path"]
        sources.append({"path": source["path"],
                        "snapshotMatches": hashlib.sha256(snapshot.read_bytes()).hexdigest() == source["sha256"],
                        "liveMatches": hashlib.sha256(live.read_bytes()).hexdigest() == source["sha256"]})
    replacements = {}
    audit = []
    for run in manifest["runs"]:
        batch = (root / run["directory"]).resolve()
        summary = read(batch / "summary.json")
        protocol = read(batch / "protocol.json")
        if protocol["ids"] != [run["id"]] or protocol["maxTools"] != run["maxTools"]:
            raise ValueError("Run task or budget differs")
        if summary["model"] != previous["model"] or summary["datasetRevision"] != previous["datasetRevision"]:
            raise ValueError("Model or dataset differs")
        row = summary["rows"][0]
        verdict = row.get("verdict")
        observation = row.get("observation") or {}
        if row.get("baselineBlocked") or (verdict or {}).get("infra_failure") or observation.get("status") == "infrastructure_error":
            status = "环境受阻"
        elif verdict is None:
            status = "尚无有效判分"
        else:
            status = "通过" if verdict["resolved"] else "未解决"
        agent = observation.get("agent") or {}
        session = Path(agent["sessionFile"]) if agent.get("sessionFile") else None
        events = [json.loads(line) for line in session.read_text(encoding="utf-8").splitlines() if line] if session else []
        completed = [event["data"] for event in events if event.get("type") == "custom" and
                     event.get("customType") == "harness.task.v1" and event.get("data", {}).get("kind") == "item_completed"]
        row = {**row, "status": status, "maxTools": run["maxTools"], "batch": str(batch),
               "completedItems": len(completed), "assessedItems": sum(bool(item.get("assessment", "").strip()) for item in completed)}
        replacements[run["id"]] = row
        predictions = [json.loads(line) for line in (batch / "predictions.jsonl").read_text(encoding="utf-8").splitlines() if line]
        traces = list(Path(str(session) + ".traces").glob("*.json")) if session else []
        audit.append({"id": run["id"], "patchMatches": len(predictions) == 1 and predictions[0]["instance_id"] == run["id"] and
                      predictions[0]["model_patch"] == (batch / run["id"] / "model.patch").read_bytes().decode("utf-8"),
                      "sessionExists": session is not None and session.is_file(), "traceFiles": len(traces),
                      "runningTraceFiles": sum("running" in path.name for path in traces),
                      "runnerSnapshotsMatch": summary["sourceUnchanged"], "runnerLiveMatches": summary["workingSourceUnchanged"]})
    rows = [replacements.get(row["instance_id"], row) for row in previous["rows"]]
    if len(rows) != 15 or len({row["instance_id"] for row in rows}) != 15:
        raise ValueError("Unexpected active cohort")
    result = {"model": previous["model"], "datasetRevision": previous["datasetRevision"], "planned": len(rows),
              "passed": sum(row["status"] == "通过" for row in rows), "unresolved": sum(row["status"] == "未解决" for row in rows),
              "blocked": sum(row["status"] == "环境受阻" for row in rows), "pending": sum(row["status"] == "尚无有效判分" for row in rows),
              "newRuns": list(replacements.values()), "rows": rows}
    (root / "summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    (root / "artifact-audit.json").write_text(json.dumps({"sources": sources, "runs": audit}, ensure_ascii=False, indent=2), encoding="utf-8")
    lines = ["# Seaborn-3069 验证阶段重规划修复后重测", "", "每题从原始提交独立运行一次；模型 deepseek-flash、thinking off、10 分钟、最多 4 次 prompt。本轮仅重测 Seaborn，工具上限 200，沿用最近运行配置。", "",
             "| 题目 | 上限/实际工具 | 任务状态 | 官方结果 | 带验收说明的完成项 |", "| --- | --- | --- | --- | --- |"]
    for row in replacements.values():
        agent = (row.get("observation") or {}).get("agent") or {}
        lines.append(f"| {row['instance_id']} | {row['maxTools']}/{agent.get('tools', {}).get('total', '—')} | {agent.get('taskPhase', '—')} | {row['status']} | {row['assessedItems']}/{row['completedItems']} |")
    lines += ["", f"按用户指定重测结果更新当前 15 题：{result['passed']} 通过、{result['unresolved']} 未解决、{result['blocked']} 环境阻塞、{result['pending']} 尚无判分。", "其他 14 题沿用历史结果。本轮为 Seaborn 失败任务的再尝试，累计结果不是统一版本、每题首次尝试的通过率，也不能将单次变化单独归因于改造。", "所有旧失败、补丁与报告保留；模型未获得旧补丁、失败分析或官方隐藏测试。本轮补丁未人工修复。", "验收说明由模型填写，存在说明本身不等于需求已正确满足。通过以官方 resolved 为准。", ""]
    lines += [f"本轮批次：[{(root / run['directory']).resolve().name}]({((root / run['directory']).resolve() / 'report.md').as_posix()})" for run in manifest["runs"]]
    (root / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({key: result[key] for key in ("planned", "passed", "unresolved", "blocked", "pending")}, ensure_ascii=False))
    print(json.dumps({"sources": sources, "runs": audit}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
