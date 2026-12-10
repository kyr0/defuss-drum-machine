#!/usr/bin/env python3
"""Fail if the project's own files name the original instrument or its maker.

Decided by the human on 2026-12-06: our code, pages and UI say DM-909 or 909, never the original model name or the
maker's name; extended by the human on 2026-12-10 to the 808 (DM-808 or 808). Upstream keeps its names, so the check
skips vendored third-party trees and the sample sets, reads only the added lines of vendor/lemus-port.patch, ignores
URLs (they locate third-party files) and allows the exact third-party names our code must use to reach those files:
upstream's tr909/ and tr808/ paths and namespaces, MAME's firmware file names, the 808 recordings' archive
name, and the sample set's notice TR909SET.TXT.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKIP_DIRS = {".git", "node_modules", "tmp", "output", "var", "build", ".cache", "coverage", "samples",
             "docs/lib", "vendor/lemus", "vendor/lemus808", "vendor/fflate", "vendor/runtime-licenses"}
OWN_IN_SKIPPED = ["vendor/lemus/tr909/core/upd7810/LICENSE"]  # written by this project inside the upstream tree
BANNED = re.compile(r"roland|tr[- ]?909|tr[- ]?808", re.I)
URL = re.compile(r"https?://\S+")
ALLOWED = re.compile(r"TR909SET\.TXT|tr909_v[14]\.ic609|namespace tr909\b|tr909::|tr909/|namespace tr808\b|tr808::|tr808/|sounds-tr808-fischer-main\.zip")


def own_files():
    for path in sorted(ROOT.rglob("*")):
        rel = path.relative_to(ROOT).as_posix()
        if any(rel == d or rel.startswith(d + "/") for d in SKIP_DIRS) or not path.is_file():
            continue
        yield rel
    yield from (rel for rel in OWN_IN_SKIPPED if (ROOT / rel).is_file())


def lines(rel):
    data = (ROOT / rel).read_bytes()
    if b"\0" in data:
        return []  # binaries: the engines embed upstream's netlist text
    text = data.decode("utf-8", "replace").splitlines()
    if rel == "vendor/lemus-port.patch":  # only what the port adds; context lines are upstream's
        return [(n, line[1:]) for n, line in enumerate(text, 1) if line.startswith("+") and not line.startswith("+++")]
    return list(enumerate(text, 1))


def main():
    me = Path(__file__).resolve().relative_to(ROOT).as_posix()
    found = []
    for rel in own_files():
        if BANNED.search(ALLOWED.sub("", rel)):
            found.append(f"{rel}: file name")
        if rel == me:
            continue
        for n, line in lines(rel):
            rest = ALLOWED.sub("", URL.sub("", line))
            if BANNED.search(rest):
                found.append(f"{rel}:{n}: {line.strip()[:120]}")
    for item in found:
        print(item)
    if found:
        print("fix: say DM-909/909 or DM-808/808 in our own code, pages and UI; see .vae/checks/neutral_names.py for the exceptions")
        sys.exit(1)


main()
