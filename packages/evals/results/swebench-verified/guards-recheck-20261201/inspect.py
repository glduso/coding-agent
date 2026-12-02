"""Compact read-only progress from the two saved sessions."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent
for run in json.loads((root / "manifest.json").read_text(encoding="utf-8"))["runs"]:
    batch = root / run["directory"]
    case = batch / run["id"]
    path_file = case / "session-path.txt"
    if not path_file.exists():
        print(run["id"], "preparing")
        continue
    session = Path(path_file.read_text(encoding="utf-8").strip())
    events = []
    for line in session.read_text(encoding="utf-8").splitlines():
        try:
            events.append(json.loads(line))
        except json.JSONDecodeError:
            pass
    decisions = [e["data"] for e in events if e.get("customType") == "harness.tool.v1" and e.get("data", {}).get("kind") == "decision"]
    checks = [e["data"] for e in events if e.get("customType") == "harness.task.v1" and e.get("data", {}).get("kind") in ("plan", "check_finished", "completed")]
    result_path = case / "agent-result.json"
    print(json.dumps({"id": run["id"], "tools": len(decisions), "lastTool": decisions[-1]["toolName"] if decisions else None,
                      "lastCheckOrPlan": checks[-1] if checks else None,
                      "result": json.loads(result_path.read_text(encoding="utf-8")) if result_path.exists() else "running"}, ensure_ascii=False))
