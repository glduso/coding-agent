"""Freeze the official Verified test split; never run an agent or execute dataset code."""
import argparse
import hashlib
import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen

import pyarrow.parquet as parquet

DATASET = "SWE-bench/SWE-bench_Verified"
REVISION = "78f471bf655a3137b2e8a75af1501690ec009ec3"
ROOT = Path(__file__).resolve().parents[1] / "fixtures" / "swebench-verified"
PUBLIC_FIELDS = ("instance_id", "repo", "base_commit", "problem_statement")
SOURCES = {
    "source.parquet": "data/test-00000-of-00001.parquet",
    "SOURCE_README.md": "README.md",
}


def prepare(download: bool) -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    urls = {name: f"https://huggingface.co/datasets/{DATASET}/resolve/{REVISION}/{path}"
            for name, path in SOURCES.items()}
    if download:
        for name, url in urls.items():
            with urlopen(url, timeout=120) as response:
                (ROOT / name).write_bytes(response.read())
    rows = parquet.read_table(ROOT / "source.parquet").to_pylist()
    if len(rows) != 500:
        raise ValueError(f"Expected 500 official instances, got {len(rows)}")
    identifiers = set()
    for row in rows:
        for field in (*PUBLIC_FIELDS, "patch", "test_patch", "version", "environment_setup_commit"):
            if not isinstance(row.get(field), str) or not row[field].strip():
                raise ValueError(f"Missing {field} in {row.get('instance_id')}")
        if row["instance_id"] in identifiers:
            raise ValueError(f"Duplicate instance: {row['instance_id']}")
        identifiers.add(row["instance_id"])
        if not row["instance_id"].startswith(row["repo"].replace("/", "__") + "-"):
            raise ValueError("Repository and instance identity disagree")
        for field in ("base_commit", "environment_setup_commit"):
            if not re.fullmatch(r"[a-f0-9]{40}", row[field]):
                raise ValueError(f"Invalid commit: {field}")
        for field in ("FAIL_TO_PASS", "PASS_TO_PASS"):
            tests = row[field]
            if not isinstance(tests, list) or not all(isinstance(test, str) for test in tests):
                raise ValueError(f"Invalid test list: {field}")
            if field == "FAIL_TO_PASS" and not tests:
                raise ValueError("No issue-specific acceptance tests")
    # Keep upstream row order, all reference fields and the complete original issue text.
    for name, records in (
        ("reference.jsonl", rows),
        ("agent-input.jsonl", [{field: row[field] for field in PUBLIC_FIELDS} for row in rows]),
    ):
        with (ROOT / name).open("w", encoding="utf-8", newline="\n") as output:
            for record in records:
                output.write(json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n")
    files = {}
    for name in (*SOURCES, "reference.jsonl", "agent-input.jsonl"):
        content = (ROOT / name).read_bytes()
        files[name] = {"sha256": hashlib.sha256(content).hexdigest(), "bytes": len(content)}
    manifest = {
        "schemaVersion": 1, "dataset": DATASET, "revision": REVISION, "split": "test",
        "preparedAt": datetime.now(timezone.utc).isoformat(),
        "count": len(rows), "sources": urls, "files": files,
        "agentFields": list(PUBLIC_FIELDS), "hintsIncluded": False,
        "repositories": dict(sorted(Counter(row["repo"] for row in rows).items())),
        "difficulties": dict(sorted(Counter(row["difficulty"] for row in rows).items())),
        "instanceIds": [row["instance_id"] for row in rows],
    }
    (ROOT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: manifest[key] for key in ("dataset", "revision", "count", "repositories")}, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true", help="Download the pinned official source files first")
    prepare(parser.parse_args().download)
