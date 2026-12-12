#!/usr/bin/env python3
"""Build the native oracle, the three WebAssembly reactors or the defuss-audio-processors module (dap) from the included
C++ and netlists."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os
import shutil
import subprocess
import sys

from toolchain import installed

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("targets", nargs="*", default=["scalar", "simd", "parallel"])
parser.add_argument("--llvm-only", action="store_true", help="skip the Binaryen release pass")
parser.add_argument("--cpu-profile", action="store_true", help="build a SIMD diagnostic with circuit rendering omitted")
args = parser.parse_args()
if args.cpu_profile and args.targets != ["simd"]:
    parser.error("--cpu-profile requires the simd target")
if any(t not in ("native", "simd", "scalar", "parallel", "dap") for t in args.targets):
    parser.error("targets: native, scalar, simd, parallel, dap")
VENDOR = Path("vendor/lemus")
CORE = VENDOR / "tr909/core"
GENERATED = Path("build/include/tr909/netlists.h")
GENERATED.parent.mkdir(parents=True, exist_ok=True)
netlists = sorted((CORE / "netlists").glob("*.cir"))
table = ',\n'.join('    {"%s", %s}' % (f.stem, f.stem) for f in netlists)
parts = ['#pragma once\n#include <cstring>\nnamespace tr909::netlists {']
for f in netlists:
    parts.append('inline constexpr const char *%s = R"cir(%s)cir";' % (f.stem, f.read_text()))
parts.append('inline const char *find(const char *name) {\n'
             '    static constexpr struct { const char *name, *text; } all[] = {\n' + table +
             '\n    };\n    for (const auto &e : all) if (!std::strcmp(e.name, name)) return e.text;\n'
             '    return nullptr;\n}\n}')
text = '\n'.join(parts) + '\n'
if not GENERATED.exists() or GENERATED.read_text() != text:
    temporary_header = GENERATED.with_suffix(f".{os.getpid()}.tmp")
    temporary_header.write_text(text)
    temporary_header.replace(GENERATED)
core = sorted(CORE.glob("*.cpp")) + sorted((CORE / "upd7810").glob("*.cpp"))
headers = [GENERATED, *CORE.rglob("*.h"), *Path("native").glob("*.h"), Path("native/engine.cpp"), Path(__file__)]
stamp = max(f.stat().st_mtime for f in headers)
for target in args.targets:
    build = Path("build") / target
    build.mkdir(parents=True, exist_ok=True)
    # The DAP module wraps the engine in dap909.cpp (which includes engine.cpp) and defines the WASI functions the C++
    # runtime links in dap_wasi.c, so it imports nothing (native/dap909.cpp). VERIFIED: tests/dap.test.mjs.
    sources = core + ([Path("native/dap909.cpp"), Path("native/dap_wasi.c")] if target == "dap" else [Path("native/engine.cpp")])
    flags = ["-std=c++17", "-O3", "-DNDEBUG", "-ffp-contract=off", "-Inative", "-Ivendor/lemus", "-Ibuild/include"]
    if target == "native":
        cxx = os.environ.get("CXX", "c++")
        flags += ["-pthread", "-fPIC"]
    else:
        sdk = Path(os.environ.get("WASI_SDK_PATH") or installed()[0] or "/opt/wasi-sdk")
        cxx = str(sdk / "bin/clang++")
        if not Path(cxx).is_file():
            sys.exit("Run `make toolchain`, or set WASI_SDK_PATH to an extracted WASI SDK 34 directory")
        triple = "wasm32-wasip1-threads" if target == "parallel" else "wasm32-wasip1"
        flags += ["--target=" + triple, "-fwasm-exceptions", "-flto", "-mno-simd128" if target == "scalar" else "-msimd128"]
        if target == "parallel":
            flags += ["-pthread", "-DDEFUSS_PARALLEL"]
    def compile_one(source):
        profile = args.cpu_profile and source.name == "engine.cpp"
        obj = build / (source.stem + source.suffix.replace(".", "-") + (".profile.o" if profile else ".o"))
        local_flags = ["-DDEFUSS_PROFILE_CPU_ONLY"] if profile else []
        if not obj.exists() or obj.stat().st_mtime < max(source.stat().st_mtime, stamp):
            part = obj.with_suffix(f".{os.getpid()}.tmp")
            language = ["-x", "c", "-std=c11"] if source.suffix == ".c" else []
            subprocess.run([cxx, *flags, *local_flags, *language, "-c", str(source), "-o", str(part)], check=True)
            part.replace(obj)
        return str(obj)
    with ThreadPoolExecutor(max_workers=int(os.environ.get("JOBS", "4"))) as pool:
        objects = list(pool.map(compile_one, sources))
    if target == "native":
        output = build / ("dm909.dylib" if sys.platform == "darwin" else "dm909.so")
        link = ["-shared"]
    else:
        output = (Path("build/cpu-profile") if args.cpu_profile else Path("engines")) / ("dm909-" + target + ".wasm")
        output.parent.mkdir(exist_ok=True)
        # The DAP module has no WASI start: dap_init runs the constructors. Its memory never grows after dap_init, so a
        # host's views of its buffers stay valid (the host's contract); the 32 MiB it starts with hold the engine.
        model = ["-nostartfiles", "-Wl,--no-entry"] if target == "dap" else ["-mexec-model=reactor"]
        link = [*model, "-lunwind", "-Wl,--strip-all,--gc-sections,-z,stack-size=1048576",
                "-Wl,--initial-memory=33554432,--max-memory=134217728"]
    if target == "parallel":
        link += ["-Wl,--import-memory,--export-memory,--export=wasi_thread_start"]
    linked = build / f"{output.stem}.{os.getpid()}.linked{output.suffix}"
    subprocess.run([cxx, *flags, *objects, *link, "-o", str(linked)], check=True)
    if target != "native" and not args.llvm_only:
        opt = os.environ.get("WASM_OPT") or installed()[1] or shutil.which("wasm-opt")
        if not opt:
            sys.exit("Run `make toolchain`, or put Binaryen 134 wasm-opt on PATH, or set WASM_OPT")
        features = ["bulk-memory", "bulk-memory-opt", "nontrapping-float-to-int", "mutable-globals",
                    "sign-ext", "exception-handling", "reference-types", "multivalue"]
        if target != "scalar":
            features.append("simd")
        if target == "parallel":
            features.append("threads")
        optimized = build / f"{output.stem}.{os.getpid()}.opt.wasm"
        subprocess.run([opt, "-O3", *["--enable-" + f for f in features],
                        str(linked), "-o", str(optimized)], check=True)
        linked.unlink()
        linked = optimized
    linked.replace(output)
    print(f"{output}: {output.stat().st_size} bytes", flush=True)
