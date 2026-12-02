"""Freeze one authorized Seaborn rerun after the verification replan fix."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

root = Path(__file__).resolve().parent
project = root.parents[4]
snapshot = root / "agent-source"
snapshot.mkdir()
sources = ["packages/coding-agent/src/core/task-plan.ts", *[f"packages/coding-agent/src/extensions/task-runtime/{name}.ts" for name in ["index", "context", "check", "progress"]], "packages/evals/src/task-agent/budget.ts", "packages/evals/src/task-agent/runtime.ts", "packages/evals/src/swebench/worker.ts"]
records = []
for name in sources:
    target = snapshot / name.replace("/", "__")
    shutil.copyfile(project / name, target)
    records.append({"path": name, "snapshot": target.relative_to(root).as_posix(), "sha256": hashlib.sha256(target.read_bytes()).hexdigest()})
(root / "cohort.json").write_text(json.dumps({"ids": ["mwaskom__seaborn-3069"], "maxTools": 200, "reason": "验证 verifying 阶段允许修订计划的修复后独立重测一次；不提供历史补丁、失败分析或隐藏测试。"}, ensure_ascii=False, indent=2), encoding="utf-8")
manifest = {"commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=project, text=True).strip(), "previousSummary": "../guards-recheck-20261201/summary.json", "agentSources": records, "runs": [{"id": "mwaskom__seaborn-3069", "maxTools": 200, "directory": "../replan-seaborn-run-1202"}]}
(root / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
previous = root.parent / "guards-recheck-20261201"
for name in ["inspect.py", "analyze.py"]:
    shutil.copyfile(previous / name, root / name)
builder = (previous / "build-report.py").read_text(encoding="utf-8")
builder = builder.replace("# 最小改造后的两题重测", "# Seaborn-3069 验证阶段重规划修复后重测")
builder = builder.replace("Seaborn 工具上限 200，Pylint 上限 100，与各自最近运行相同。", "本轮仅重测 Seaborn，工具上限 200，沿用最近运行配置。")
builder = builder.replace("原有 13 道通过题沿用历史结果。本轮两道为失败任务的再尝试", "其他 14 题沿用历史结果。本轮为 Seaborn 失败任务的再尝试")
(root / "build-report.py").write_text(builder, encoding="utf-8")
print("Frozen Seaborn cohort and eight runtime sources at " + manifest["commit"])
