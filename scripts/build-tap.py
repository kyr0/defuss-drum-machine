#!/usr/bin/env python3
"""Build the freestanding microphone analysis kernel. No C runtime is linked."""

from pathlib import Path
import os, subprocess

from toolchain import installed

root = Path(__file__).resolve().parents[1]
clang = Path(os.environ.get("WASI_SDK_PATH") or installed()[0] or "/opt/wasi-sdk") / "bin/clang"
target = root / "engines/tap-fft.wasm"
staging = target.with_suffix(f".{os.getpid()}.tmp")
try:
    subprocess.run(
        [
            str(clang),
            "--target=wasm32",
            "-std=c11",
            "-O3",
            "-flto",
            "-ffp-contract=off",
            "-ffreestanding",
            "-nostdlib",
            "-fno-builtin",
            "-Wl,--no-entry,--export-memory,--strip-all,--initial-memory=262144,--max-memory=262144",
            str(root / "native/tap_fft.c"),
            "-o",
            str(staging),
        ],
        check=True,
    )
    staging.replace(target)
finally:
    staging.unlink(missing_ok=True)
