"""Grade saved pilot predictions using the installed official SWE-bench Harness."""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path


def grade(root: Path, run_id: str | None, instance_ids: list[str] | None) -> None:
    root = root.resolve()
    protocol = json.loads((root / "protocol.json").read_text(encoding="utf-8"))
    predictions = root / "predictions.jsonl"
    dataset = Path(__file__).resolve().parents[1] / "fixtures/swebench-verified/reference.jsonl"
    env = dict(os.environ, PYTHONUTF8="1")
    env.pop("DEEPSEEK_API_KEY", None)
    selected = instance_ids or protocol["ids"]
    if not set(selected).issubset(protocol["ids"]):
        raise ValueError("Instance is outside the frozen cohort")
    sources_path = root / "grading-sources.json"
    if sources_path.exists():
        sources = json.loads(sources_path.read_text(encoding="utf-8"))
    elif (root / "grading-command.json").exists():
        previous = json.loads((root / "grading-command.json").read_text(encoding="utf-8"))
        previous_id = previous[previous.index("--run_id") + 1]
        sources = {instance: previous_id for instance in protocol["ids"]}
    else:
        sources = {}
    sources.update({instance: run_id or root.name + "-lf" for instance in selected})
    sources_path.write_text(json.dumps(sources, indent=2), encoding="utf-8")
    entry = [str(Path(__file__).with_name("swebench-windows-entry.py"))] if sys.platform == "win32" else ["-m", "swebench.harness.run_evaluation"]
    command = [sys.executable, *entry,
               "--dataset_name", str(dataset), "--predictions_path", str(predictions),
               "--run_id", run_id or root.name + "-lf", "--max_workers", "1", "--timeout", "600",
               "--report_dir", str(root), "--instance_ids", *selected]
    (root / "grading-command.json").write_text(json.dumps(command, indent=2), encoding="utf-8")
    with (root / "grading.log").open("w", encoding="utf-8") as log:
        result = subprocess.run(command, cwd=root, env=env, stdout=log, stderr=subprocess.STDOUT)
    (root / "grading-exit.json").write_text(json.dumps({"exitCode": result.returncode}), encoding="utf-8")
    print(f"Official Harness exit: {result.returncode}; artifacts: {root}")
    sys.exit(result.returncode)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("--run-id", help="Use a fresh grading ID after transport/baseline repair; never reuses a stale verdict")
    parser.add_argument("--instance-ids", nargs="+", help="Grade a subset of the frozen cohort, preserving other verdict sources")
    args = parser.parse_args()
    grade(args.root, args.run_id, args.instance_ids)
