"""Summarize observed guards and official test outcomes without altering predictions."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent
manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
records = []
for run in manifest["runs"]:
    batch = (root / run["directory"]).resolve()
    summary = json.loads((batch / "summary.json").read_text(encoding="utf-8"))
    row = summary["rows"][0]
    agent = row["observation"]["agent"]
    events = [json.loads(line) for line in Path(agent["sessionFile"]).read_text(encoding="utf-8").splitlines() if line]
    task_events = [e["data"] for e in events if e.get("customType") == "harness.task.v1"]
    plan = [e for e in task_events if e["kind"] == "plan"][-1]["plan"]
    starts = {e["callId"]: e for e in task_events if e["kind"] == "check_started"}
    results = {}
    for event in task_events:
        if event["kind"] == "check_finished":
            start = starts[event["callId"]]
            if start.get("checkId"):
                results[start["checkId"]] = event["passed"]
    status = row["verdict"]["tests_status"]
    records.append({"id": run["id"], "phase": agent["taskPhase"], "stopReason": agent.get("stopReason"),
                    "tools": agent["tools"], "resolved": row["verdict"]["resolved"], "infraFailure": row["verdict"]["infra_failure"],
                    "targetPassed": len(status["FAIL_TO_PASS"]["success"]), "targetFailed": len(status["FAIL_TO_PASS"]["failure"]),
                    "regressionPassed": len(status["PASS_TO_PASS"]["success"]), "regressionFailed": len(status["PASS_TO_PASS"]["failure"]),
                    "declaredChecks": plan.get("checks", []), "lastNamedCheckResults": results,
                    "progressNotices": [e["data"] for e in events if e.get("customType") == "harness.progress.v1"],
                    "completionErrors": ["\n".join(part.get("text", "") for part in e["message"]["content"]) for e in events
                                         if e.get("message", {}).get("role") == "toolResult" and e["message"].get("isError") and e["message"].get("toolName") in ("finish_task", "complete_plan_item")],
                    "failedTargets": status["FAIL_TO_PASS"]["failure"], "failedRegressions": status["PASS_TO_PASS"]["failure"]})
(root / "observed-behavior.json").write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps([{k: r[k] for k in ["id", "phase", "stopReason", "tools", "resolved", "targetPassed", "targetFailed", "regressionPassed", "regressionFailed", "lastNamedCheckResults", "completionErrors"]} for r in records], ensure_ascii=False, indent=2))
