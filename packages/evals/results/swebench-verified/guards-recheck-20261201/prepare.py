"""Freeze the two authorized reruns and the complete changed runtime source before model calls."""
import hashlib
import json
from pathlib import Path
import shutil

root = Path(__file__).resolve().parent
project = root.parents[4]
sources = ["packages/coding-agent/src/core/task-plan.ts", *[f"packages/coding-agent/src/extensions/task-runtime/{name}.ts" for name in ["index", "context", "check", "progress"]], "packages/evals/src/task-agent/budget.ts", "packages/evals/src/task-agent/runtime.ts", "packages/evals/src/swebench/worker.ts"]
snapshot = root / "agent-source"
snapshot.mkdir()
records = []
for name in sources:
    target = snapshot / name.replace("/", "__")
    shutil.copyfile(project / name, target)
    records.append({"path": name, "snapshot": target.relative_to(root).as_posix(), "sha256": hashlib.sha256(target.read_bytes()).hexdigest()})
runs = []
for short, instance, budget in [("pylint", "pylint-dev__pylint-4970", 100), ("seaborn", "mwaskom__seaborn-3069", 200)]:
    cohort = {"ids": [instance], "maxTools": budget, "reason": "改造后独立重测一次，从原始提交开始；不提供历史补丁、失败分析或隐藏测试。"}
    (root / f"{short}-cohort.json").write_text(json.dumps(cohort, ensure_ascii=False, indent=2), encoding="utf-8")
    runs.append({"id": instance, "maxTools": budget, "directory": f"../guards-{short}-1201"})
(root / "manifest.json").write_text(json.dumps({"previousSummary": "../postfix-recheck-20261201/summary.json", "agentSources": records, "runs": runs}, ensure_ascii=False, indent=2), encoding="utf-8")
shutil.copyfile(root.parent / "postfix-recheck-20261201/build-report.py", root / "build-report.py")
print("Frozen two cohorts and eight runtime source files")
