"""Import the one model attempt run at a short path after a pre-model extraction failure."""
import hashlib
import json
import shutil
import sys
from pathlib import Path


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    root = Path(__file__).resolve().parent
    recovery = Path(sys.argv[1]).resolve()
    instance = "scikit-learn__scikit-learn-12585"
    protocol = read_json(root / "protocol.json")
    child = read_json(recovery / "protocol.json")
    if child["ids"] != [instance]:
        raise ValueError("Recovery cohort differs")
    for key in ("modelId", "datasetRevision", "sourceHashes", "thinking", "maxTools", "maxAgentMs", "maxPrompts", "attemptsPerInstance", "harnessVersion"):
        if child[key] != protocol[key]:
            raise ValueError(f"Recovery protocol differs: {key}")
    observations = read_json(root / "observations.json")
    original = next(row for row in observations if row["instance_id"] == instance)
    case = root / instance
    if original["status"] != "infrastructure_error" or any((case / name).exists() for name in ("job.json", "usage.jsonl", "agent-result.json", "sessions")):
        raise ValueError("Original attempt was not a pre-model failure")
    recovered = read_json(recovery / "observations.json")
    if len(recovered) != 1 or recovered[0]["instance_id"] != instance or recovered[0]["status"] != "prediction_generated":
        raise ValueError("Recovery did not produce exactly one model attempt")
    prediction_path = root / "predictions.jsonl"
    predictions = [json.loads(line) for line in prediction_path.read_text(encoding="utf-8").splitlines() if line]
    if any(row["instance_id"] == instance for row in predictions):
        raise ValueError("Original model prediction already exists")
    added = [json.loads(line) for line in (recovery / "predictions.jsonl").read_text(encoding="utf-8").splitlines() if line]
    if len(added) != 1 or added[0]["instance_id"] != instance:
        raise ValueError("Unexpected recovery prediction")
    for name in ("observations.json", "predictions.jsonl"):
        saved = root / ("before-preparation-recovery-" + name)
        if saved.exists():
            raise ValueError("Recovery was already imported")
        shutil.copyfile(root / name, saved)
    for name in ("agent-result.json", "model.patch", "prompt.txt", "approvals.jsonl", "usage.jsonl", "session-path.txt", "worker.log", "job.json"):
        source = recovery / instance / name
        if source.exists():
            if (case / name).exists():
                raise ValueError(f"Refusing to overwrite original artifact: {name}")
            shutil.copyfile(source, case / name)
    replacement = {**recovered[0], "preparationHistory": [original], "preparationRoot": str(recovery / instance)}
    observations = [replacement if row["instance_id"] == instance else row for row in observations]
    predictions.extend(added)
    observations_path = root / "observations.json"
    observations_path.write_text(json.dumps(observations, indent=2), encoding="utf-8")
    prediction_path.write_text("".join(json.dumps(row) + "\n" for row in predictions), encoding="utf-8", newline="\n")
    record = {
        "instance_id": instance, "reason": "Windows MAX_PATH during extraction before any model invocation",
        "originalPreparation": original, "recoveryRoot": str(recovery), "sameProtocol": True,
        "modelAttempts": 1, "sourceHashes": protocol["sourceHashes"],
        "recoveryProtocolSha256": hashlib.sha256((recovery / "protocol.json").read_bytes()).hexdigest(),
    }
    (case / "preparation-recovery.json").write_text(json.dumps(record, indent=2), encoding="utf-8")
    print("Imported one model attempt; original preparation error and partial workspace retained")


if __name__ == "__main__":
    main()
