#!/usr/bin/env python3
"""Build the DM-808 board from its pinned circuit netlists, CPU and C interface, or as a defuss-audio-processors module
(dap)."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import os
from pathlib import Path
import shutil
import subprocess
import sys

from toolchain import installed

ROOT = Path(__file__).resolve().parents[1]
VENDOR = Path("vendor/lemus808/core")
GLUE = Path("native/dm808")
BUILD = Path("build/dm808")
CORE = BUILD / "core"
GENERATED = BUILD / "include/tr808/netlists.h"
os.chdir(ROOT)


def write_if_changed(path, data):
    if path.exists() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(f".{os.getpid()}.tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def prepare_port():
    # Keep upstream files byte-identical; patch the copy that we compile.
    patches = sorted(GLUE.glob("*.patch"))
    upstream = sorted(p for p in VENDOR.rglob("*") if p.is_file())
    digest = sha256()
    for patch in patches:
        digest.update(patch.read_bytes())
    for path in upstream:
        digest.update(str(path.relative_to(VENDOR)).encode() + b"\0")
        digest.update(sha256(path.read_bytes()).digest())
    revision = digest.hexdigest()
    marker = CORE / ".port-revision"
    if marker.is_file() and marker.read_text() == revision:
        return
    # Replacing the intermediate copy also drops any files removed by a pin update.
    if CORE.exists():
        shutil.rmtree(CORE)
    shutil.copytree(VENDOR, CORE)
    for patch in patches:
        subprocess.run(["patch", "-s", "-p1", "-i", str(patch.resolve())], cwd=CORE, check=True)
    write_if_changed(marker, revision.encode())


def embed_netlists():
    circuits = sorted((CORE / "netlists").glob("*.cir"))
    if not circuits:
        sys.exit("Missing 808 netlists")
    text = ["#pragma once", "namespace tr808::netlists {"]
    for path in circuits:
        text.append(f'inline constexpr const char *{path.stem} = R"cir({path.read_text()})cir";')
    text.append("}")
    write_if_changed(GENERATED, ("\n".join(text) + "\n").encode())


def build(target, llvm_only):
    objdir = BUILD / target
    objdir.mkdir(parents=True, exist_ok=True)
    flags = ["-std=c++17", "-O3", "-DNDEBUG", "-ffp-contract=off",
             "-I" + str(CORE), "-I" + str(GENERATED.parents[1])]
    if target == "native":
        cxx = os.environ.get("CXX", "c++")
        flags += ["-fPIC"]
        link = ["-shared"]
        dest = Path("build/native") / ("dm808.dylib" if sys.platform == "darwin" else "dm808.so")
    else:
        sdk = Path(os.environ.get("WASI_SDK_PATH") or installed()[0] or "/opt/wasi-sdk")
        cxx = str(sdk / "bin/clang++")
        if not Path(cxx).is_file():
            sys.exit("Run make toolchain or set WASI_SDK_PATH to WASI SDK 34")
        flags += ["--target=wasm32-wasip1", "-fwasm-exceptions", "-flto",
                  "-I" + str(GLUE / "wasm"), "-mno-simd128" if target == "scalar" else "-msimd128"]
        # The DAP module has no WASI start: dap_init runs the constructors (native/dm808/dap.cpp). Its memory never
        # grows after dap_init, so a host's views of its buffers stay valid; the 32 MiB it starts with hold the board.
        model = ["-nostartfiles", "-Wl,--no-entry"] if target == "dap" else ["-mexec-model=reactor"]
        link = [*model, "-lunwind", "-Wl,--strip-all,--gc-sections,-z,stack-size=1048576",
                "-Wl,--initial-memory=33554432,--max-memory=134217728"]
        dest = Path("engines") / f"dm808-{target}.wasm"

    inputs = sorted(CORE.glob("*.h")) + sorted(GLUE.rglob("*.h")) + [GENERATED, GLUE / "engine.cpp", Path(__file__)]
    compiler = subprocess.check_output([cxx, "--version"])
    signature = sha256(compiler + repr(flags).encode() + b"".join(p.read_bytes() for p in inputs)).hexdigest()
    marker = objdir / "flags"
    write_if_changed(marker, signature.encode())
    # the DAP module wraps the engine in dap.cpp (which includes engine.cpp) and defines the WASI functions the C++
    # runtime links in native/dap_wasi.c, so it imports nothing (VERIFIED: tests/dap.test.mjs)
    glue = [GLUE / "dap.cpp", Path("native/dap_wasi.c")] if target == "dap" else [GLUE / "engine.cpp"]
    sources = sorted(CORE.glob("*.cpp")) + glue

    def compile_one(source):
        obj = objdir / (source.stem + source.suffix.replace(".", "-") + ".o")
        if not obj.exists() or obj.stat().st_mtime_ns < max(source.stat().st_mtime_ns, marker.stat().st_mtime_ns):
            extra = ["-fno-builtin-memcpy", "-fno-builtin-memmove"] if source.stem == "circuit" else []
            # oversampler.cpp uses standard algorithms exposed transitively by libstdc++.
            if source.stem == "oversampler":
                extra += ["-include", "algorithm"]
            tmp = obj.with_suffix(f".{os.getpid()}.tmp")
            if source.suffix == ".c":
                extra += ["-x", "c", "-std=c11"]
            subprocess.run([cxx, *flags, *extra, "-c", source, "-o", tmp], check=True)
            tmp.replace(obj)
        return obj

    jobs = max(1, int(os.environ.get("JOBS", 4)))
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        objects = list(pool.map(compile_one, sources))
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = objdir / f"linked.{os.getpid()}{dest.suffix}"
    subprocess.run([cxx, *flags, *objects, *link, "-o", tmp], check=True)
    if target != "native" and not llvm_only:
        opt = os.environ.get("WASM_OPT") or installed()[1] or shutil.which("wasm-opt")
        if not opt:
            sys.exit("Run make toolchain or set WASM_OPT")
        features = ["bulk-memory", "bulk-memory-opt", "nontrapping-float-to-int", "mutable-globals",
                    "sign-ext", "exception-handling", "reference-types", "multivalue"]
        if target != "scalar":
            features.append("simd")
        optimized = tmp.with_suffix(".opt.wasm")
        subprocess.run([opt, "-O3", *["--enable-" + f for f in features], tmp, "-o", optimized], check=True)
        tmp.unlink()
        tmp = optimized
    tmp.replace(dest)
    print(f"{dest}: {dest.stat().st_size} bytes", flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("targets", nargs="*", default=["simd", "scalar"])
    p.add_argument("--llvm-only", action="store_true", help="skip Binaryen's final -O3 pass")
    a = p.parse_args()
    if any(t not in ("simd", "scalar", "native", "dap") for t in a.targets):
        p.error("supported targets: simd, scalar, native, dap")
    prepare_port()
    embed_netlists()
    for target in a.targets:
        build(target, a.llvm_only)
