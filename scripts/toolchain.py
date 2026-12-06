#!/usr/bin/env python3
"""Download the pinned Wasm toolchain (WASI SDK 34.0, Binaryen version_134.a) into .cache/toolchain/.

`make wasm` needs both. The SHA-256 of every archive is pinned below, so a changed download fails instead of
building. VERIFIED: the pins are the digests GitHub's releases API reported for each asset on 2026-12-06.
scripts/build.py and scripts/build-tap.py take the installed copy through installed() unless WASI_SDK_PATH or
WASM_OPT is set.
"""
import hashlib
import platform
import shutil
import sys
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache/toolchain"
WASI = "https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-34/"
BINARYEN = "https://github.com/WebAssembly/binaryen/releases/download/version_134.a/"
# (archive, sha256) per platform: WASI SDK first, Binaryen second.
PINS = {
    ("Darwin", "arm64"): [
        ("wasi-sdk-34.0-arm64-macos.tar.gz", "9c59398106b417f8f14913380fdf0097a8cc0ff4af9eb3ce0065a859e88d49e9"),
        ("binaryen-version_134.a-arm64-macos.tar.gz", "59b85a599916ea2956cf2cd83d7daf26911b3aa695c2102bb1daf39b818d732c"),
    ],
    ("Darwin", "x86_64"): [
        ("wasi-sdk-34.0-x86_64-macos.tar.gz", "87d27fa8adc68dee59bfbf2e22a6d34ef717c34d6bf1d8af2a56fc929d9ce0eb"),
        ("binaryen-version_134.a-x86_64-macos.tar.gz", "d79456af91d338282f04bce729445c84da569442b91fb1f0eab2c94175ed99ac"),
    ],
    ("Linux", "x86_64"): [
        ("wasi-sdk-34.0-x86_64-linux.tar.gz", "b761e3a0721dbae9c09a0059e5fdb2bf917d1b4a8a7b430fb3b5aafb0984b2c4"),
        ("binaryen-version_134.a-x86_64-linux.tar.gz", "1d36402f83ccef82f7d53ed5cc4a1f55b73b4e9e141e469397cdcdc33d46f6dd"),
    ],
    ("Linux", "aarch64"): [
        ("wasi-sdk-34.0-arm64-linux.tar.gz", "f7e243dff54d60bcc576e94d6166b69f410f2500ae4a9ceef34315be10e77971"),
        ("binaryen-version_134.a-aarch64-linux.tar.gz", "9dee1c7735f4aaff2a18bd62b6087147f49dff66e709de436ffa7560a208c4df"),
    ],
}


def fetch(base, name, sha256):
    """Extract one pinned archive into CACHE/<archive stem>/, once; returns that directory."""
    target = CACHE / name.removesuffix(".tar.gz")
    if (target / ".complete").exists():
        return target
    archive = CACHE / name
    if not archive.exists():
        part = archive.with_suffix(".part")
        print(f"downloading {name}", file=sys.stderr, flush=True)
        with urllib.request.urlopen(base + name) as response, part.open("wb") as out:
            shutil.copyfileobj(response, out, 1 << 20)
        part.replace(archive)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    if digest != sha256:
        archive.unlink()
        sys.exit(f"{name}: sha256 {digest}, pinned {sha256}; the download was removed, retry or update the pin")
    shutil.rmtree(target, ignore_errors=True)
    with tarfile.open(archive) as tar:
        tar.extractall(target, filter="data")
    (target / ".complete").touch()
    archive.unlink()
    return target


def installed():
    """(WASI SDK root, wasm-opt) of a completed `make toolchain`, else (None, None); never downloads."""
    pins = PINS.get((platform.system(), platform.machine()))
    if not pins:
        return None, None
    dirs = [CACHE / name.removesuffix(".tar.gz") for name, _ in pins]
    if not all((d / ".complete").exists() for d in dirs):
        return None, None
    top = lambda d: next(p for p in d.iterdir() if p.is_dir())
    return top(dirs[0]), top(dirs[1]) / "bin/wasm-opt"


def main():
    key = (platform.system(), platform.machine())
    if key not in PINS:
        sys.exit(f"no pinned toolchain for {key[0]} {key[1]}; install WASI SDK 34.0 and Binaryen version_134.a by hand")
    CACHE.mkdir(parents=True, exist_ok=True)
    (wasi_name, wasi_sha), (opt_name, opt_sha) = PINS[key]
    fetch(WASI, wasi_name, wasi_sha)
    fetch(BINARYEN, opt_name, opt_sha)
    sdk, opt = installed()
    for tool in (sdk / "bin/clang++", opt):
        if not tool.exists():
            sys.exit(f"{tool} missing after extraction")
    print(f"WASI_SDK_PATH={sdk}\nWASM_OPT={opt}")


if __name__ == "__main__":
    main()
