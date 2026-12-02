"""Extract a pristine Git archive on Windows, materializing file symlinks as their unchanged contents."""
import argparse
import json
import posixpath
import tarfile
from pathlib import Path


def extract(archive: Path, root: Path) -> None:
    root = root.resolve()
    materialized = []
    with tarfile.open(archive) as source:
        members = {member.name.rstrip("/"): member for member in source.getmembers()}
        for member in members.values():
            path = (root / member.name).resolve()
            if not path.is_relative_to(root):
                raise ValueError(f"Escaping archive member: {member.name}")
            if member.isdir():
                path.mkdir(parents=True, exist_ok=True)
            elif member.isfile() or member.issym() or member.islnk():
                target = member
                seen = set()
                while target.issym() or target.islnk():
                    if target.name in seen:
                        raise ValueError("Cyclic archive link")
                    seen.add(target.name)
                    name = posixpath.normpath(posixpath.join(posixpath.dirname(target.name), target.linkname)) if target.issym() else target.linkname
                    target = members[name]
                if not target.isfile():
                    raise ValueError(f"Unsupported directory link: {member.name}")
                path.parent.mkdir(parents=True, exist_ok=True)
                stream = source.extractfile(target)
                if stream is None:
                    raise ValueError(f"Missing content: {target.name}")
                path.write_bytes(stream.read())
                if member.issym() or member.islnk():
                    materialized.append({"path": member.name, "target": member.linkname})
    (root.parent / "archive-extraction.json").write_text(json.dumps({"materializedLinks": materialized}, indent=2), encoding="utf-8")
    print(f"Extracted archive; materialized {len(materialized)} file links")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("root", type=Path)
    args = parser.parse_args()
    extract(args.archive, args.root)
