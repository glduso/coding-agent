"""Exclude only unchanged archive-extraction artifacts from the exported model diff."""
import hashlib
import json
import subprocess
import tarfile
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "pi-main/packages/evals/.eval/swebench-verified/pilot5-20261201/django__django-10097"
workspace = root / "workspace"
paths = [f"docs/_theme/djangodocs-epub/static/docicons-{name}.png" for name in ("behindscenes", "note", "philosophy", "warning")]
paths.append("tests/staticfiles_tests/apps/test/static/test/⊗.txt")
proof = []
with tarfile.open(root / "baseline.tar") as archive:
    for name in paths:
        source = archive.extractfile(name)
        if source is None:
            raise ValueError(name)
        expected = source.read()
        actual = (workspace / name).read_bytes()
        if actual != expected:
            raise ValueError(f"Not an unchanged preparation artifact: {name}")
        proof.append({"path": name, "sha256": hashlib.sha256(actual).hexdigest()})
(root / "model-before-baseline-repair.patch").write_bytes((root / "model.patch").read_bytes())
git = ["git", "-c", "core.autocrlf=false", "-c", "core.filemode=false", f"--git-dir={root / 'baseline.git'}", f"--work-tree={workspace}"]
subprocess.run([*git, "add", "--force", "--", *paths], cwd=workspace, check=True)
patch = subprocess.check_output([*git, "diff", "--binary", "--no-ext-diff"], cwd=workspace)
(root / "model.patch").write_bytes(patch)
retry = json.loads((root / "preparation-retry-result.json").read_text(encoding="utf-8"))
retry["patchBytes"] = len(patch)
retry["baselineRepair"] = proof
(root / "preparation-retry-result.json").write_text(json.dumps(retry, indent=2), encoding="utf-8")
(root / "baseline-repair-proof.json").write_text(json.dumps(proof, indent=2), encoding="utf-8")
print(f"Removed 5 unchanged preparation artifacts; patch bytes: {len(patch)}")
