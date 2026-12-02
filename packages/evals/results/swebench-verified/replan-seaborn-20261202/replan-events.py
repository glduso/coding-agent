"""Report plan-submission phases from the saved Session, without interpreting model prose."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent
manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8-sig"))
case = root / manifest["runs"][0]["directory"] / manifest["runs"][0]["id"]
session = Path((case / "session-path.txt").read_text(encoding="utf-8").strip())
events = [json.loads(line) for line in session.read_text(encoding="utf-8").splitlines() if line]
phase = None
items = []
plans = []
for entry in events:
    if entry.get("customType") != "harness.task.v1":
        continue
    event = entry["data"]
    kind = event["kind"]
    if kind == "created":
        phase = "planning"
    elif kind == "plan":
        plans.append({"revision": event["revision"], "fromPhase": phase, "title": event["plan"]["title"]})
        items = [False] * len(event["plan"]["items"])
        phase = "awaiting_approval"
    elif kind == "approved":
        phase = "executing"
    elif kind == "revise":
        phase = "planning"
    elif kind == "item_completed":
        items[event["index"]] = True
        if all(items):
            phase = "verifying"
    elif kind in ("completed", "cancelled"):
        phase = kind
errors = ["\n".join(part.get("text", "") for part in entry["message"]["content"]) for entry in events
          if entry.get("message", {}).get("role") == "toolResult" and entry["message"].get("toolName") == "submit_plan" and entry["message"].get("isError")]
result = {"plans": plans, "phase": phase, "completedItems": sum(items), "plannedItems": len(items), "submissionErrors": errors}
(root / "replan-observations.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(result, ensure_ascii=False, indent=2))
