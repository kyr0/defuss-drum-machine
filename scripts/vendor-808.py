#!/usr/bin/env python3
"""Verify the bundled 808 sources against Git object IDs at the pinned Lemus revision."""
from hashlib import sha1
from pathlib import Path
import sys

VENDOR = Path(__file__).resolve().parents[1] / "vendor/lemus808"
REVISION = "295a68f5f30896d67d532f4cdf606d0aaae00189"
# git -C lemus rev-parse "$revision:machines/tr808/core" "$revision:LICENSE" "$revision:tools/release/NOTICES.txt"
OBJECTS = {
    "core": "cb1ede1688917770849508cfbf56577531cd04ed",
    "LICENSE": "be3f7b28e564e7dd05eaf59d64adba1a4065ac0e",
    "NOTICES.txt": "dfee11e575cd6d732da57326698380227e8f9143",
}


def git_id(path):
    if path.is_symlink():
        raise ValueError(f"Unexpected symlink in source tree: {path}")
    if path.is_dir():
        kind = "tree"
        entries = []
        for child in path.iterdir():
            mode = "40000" if child.is_dir() else "100755" if child.stat().st_mode & 0o111 else "100644"
            key = child.name + ("/" if child.is_dir() else "")
            entries.append((key, f"{mode} {child.name}".encode() + b"\0" + git_id(child)))
        data = b"".join(entry for _, entry in sorted(entries))
    else:
        kind, data = "blob", path.read_bytes()
    return sha1(f"{kind} {len(data)}\0".encode() + data, usedforsecurity=False).digest()


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["--check"]):
        sys.exit("usage: python scripts/vendor-808.py [--check]")
    for name, expected in OBJECTS.items():
        actual = git_id(VENDOR / name).hex()
        if actual != expected:
            sys.exit(f"{name}: Git object {actual}, expected {expected}")
    print(f"808 core, LICENSE and NOTICES.txt match Lemus {REVISION}")
