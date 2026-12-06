#!/usr/bin/env python3
"""Re-create vendor/lemus/ from the pinned Lemus commit plus vendor/lemus-port.patch.

Upstream keeps its own names and layout: machines/tr909/core/ becomes vendor/lemus/tr909/core/ and the root LICENSE
becomes vendor/lemus/LICENSE. The port's changes live in one reviewable patch instead of being mixed into the copy,
so moving the pin means changing COMMIT, running this and fixing whatever the patch no longer applies to. Files the
project adds itself (OWN) are kept; everything else under vendor/lemus/ is replaced.

--check builds the tree in tmp/ and compares it with vendor/lemus/ without touching it (exit 1 on any difference).
VERIFIED: on 2026-12-06 --check reported no difference for the 43 upstream files at COMMIT plus the patch and OWN.
"""
import filecmp
import json
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO = "lemus-dev/lemus"
COMMIT = "0c79969fed0d6b3e840e5bbe4cb2b9f3c98b097a"  # tag ro-drums-909-v0.2.12
UPSTREAM = "machines/"  # upstream path prefix that maps onto vendor/lemus/
VENDOR = ROOT / "vendor/lemus"
PATCH = ROOT / "vendor/lemus-port.patch"
OWN = ["tr909/core/upd7810/LICENSE"]  # the MAME notice for the CPU core, written by this project


def get(url):
    with urllib.request.urlopen(url) as response:
        return response.read()


def build(into):
    tree = json.loads(get(f"https://api.github.com/repos/{REPO}/git/trees/{COMMIT}?recursive=1"))
    if tree.get("truncated"):
        sys.exit("upstream tree listing truncated; fetch the files another way")
    files = {"LICENSE": "LICENSE"}
    for entry in tree["tree"]:
        if entry["type"] == "blob" and entry["path"].startswith(UPSTREAM + "tr909/core/"):
            files[entry["path"]] = entry["path"].removeprefix(UPSTREAM)
    for source, target in sorted(files.items()):
        out = into / target
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(get(f"https://raw.githubusercontent.com/{REPO}/{COMMIT}/{source}"))
    subprocess.run(["patch", "-p1", "-s", "-N", "-d", str(into), "-i", str(PATCH)], check=True)
    for own in OWN:
        (into / own).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(VENDOR / own, into / own)
    print(f"{len(files)} upstream files at {COMMIT[:12]}, {PATCH.name} applied, {len(OWN)} own file(s) kept", file=sys.stderr)


def differences(a, b, prefix=""):
    cmp = filecmp.dircmp(a, b)
    found = [f"only upstream+patch: {prefix}{n}" for n in cmp.left_only] + [f"only in vendor: {prefix}{n}" for n in cmp.right_only]
    found += [f"differs: {prefix}{n}" for n in cmp.common_files if not filecmp.cmp(Path(a) / n, Path(b) / n, shallow=False)]
    for sub in cmp.common_dirs:
        found += differences(Path(a) / sub, Path(b) / sub, f"{prefix}{sub}/")
    return found


def main():
    check = sys.argv[1:] == ["--check"]
    (ROOT / "tmp").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT / "tmp", prefix="vendor-") as work:
        fresh = Path(work) / "lemus"
        build(fresh)
        if check:
            found = differences(fresh, VENDOR)
            for line in found:
                print(line)
            sys.exit(1 if found else 0)
        shutil.rmtree(VENDOR)
        shutil.copytree(fresh, VENDOR)
        print("vendor/lemus/ re-created", file=sys.stderr)


main()
