#!/usr/bin/env python3
"""Compare the released Wasm modules with a separately compiled native core, both stereo channels."""
from pathlib import Path
import array
import ctypes as C
import json
import math
import os
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
ROMS = os.environ.get("DM909_ROM_DIR")
NAMES = ["tr909_v4.ic609", "hn61256p__c43.ic69", "hn61256p__c42.ic62", "hn61256p__c44.ic54", "tr909_v1.ic609"]
lib_name = "dm909.dylib" if sys.platform == "darwin" else "dm909.so"
library = ROOT / "build/native" / lib_name
if not library.exists():
    subprocess.run([sys.executable, ROOT/"scripts/build.py", "native"], check=True)
lib = C.CDLL(str(library))
for func in ("dm_slot", "dm_midi_buffer", "dm_left", "dm_right"):
    getattr(lib, func).restype = C.c_void_p
lib.dm_open.argtypes = [C.c_int,C.c_uint,C.c_int]
lib.dm_writes.restype = C.c_uint32

def native(directory, rate, frames):
    flags = 0
    for i, name in enumerate(NAMES):
        if ROMS:
            data = (Path(ROMS) / name).read_bytes()
        elif i in (1,2,3):
            data = (directory / (("hihat", "crash", "ride")[i-1] + ".bin")).read_bytes()
        else:
            continue
        assert len(data) == (8192 if i in (0,4) else 32768)
        C.memmove(lib.dm_slot(i), data, len(data))
        flags |= 1 << i
    assert lib.dm_open(rate, flags, 0) == 1
    try:
        stereo = array.array("f")
        events = json.loads((directory / "events.json").read_text())
        i = at = 0
        while at < frames:
            while i < len(events) and events[i][0] == at:
                data = bytes(events[i][1:])
                C.memmove(lib.dm_midi_buffer(), data, len(data))
                lib.dm_midi(len(data))
                i += 1
            n = min(lib.dm_block_size(), frames-at, events[i][0]-at if i < len(events) else frames-at)
            assert lib.dm_render(n) == n
            left = (C.c_float*n).from_address(lib.dm_left())
            right = (C.c_float*n).from_address(lib.dm_right())
            for l, r in zip(left,right):
                stereo.extend((l,r))
            at += n
        return stereo, lib.dm_writes()
    finally:
        lib.dm_close()

def compare(a,b):
    if len(a) != len(b) or not all(math.isfinite(x) for x in b):
        raise AssertionError("Invalid PCM")
    diff = [x-y for x,y in zip(a,b)]
    power = sum(x*x for x in a)
    assert power > 1
    return {"peak_error":max(map(abs,diff)), "relative_rms":math.sqrt(sum(x*x for x in diff)/power)}

for rate in (44100,48000):
    with tempfile.TemporaryDirectory() as temporary:
        d=Path(temporary)
        outputs={}
        for variant in ("scalar", "simd", "parallel"):
            subprocess.run(["node",ROOT/"tests/render-case.mjs",d,variant,str(rate),*([ROMS] if ROMS else [])], check=True)
            data=array.array("f")
            data.frombytes((d/(variant+".f32")).read_bytes())
            outputs[variant]=data
        reference,writes=native(d,rate,2*rate)
        err=compare(reference,outputs["simd"])
        result={"rate":rate,"frames":rate*2,"firmware":bool(ROMS),"native_vs_simd":err,
                "scalar_simd_identical":outputs["simd"].tobytes()==outputs["scalar"].tobytes(),"parallel_simd_identical":outputs["parallel"].tobytes()==outputs["simd"].tobytes(), "native_latch_changes":writes}
        print(json.dumps(result), flush=True)
        assert result["scalar_simd_identical"] and result["parallel_simd_identical"]
        assert writes == json.loads((d/"simd.json").read_text())["changedLatchWrites"]
        # The nonlinear circuit's phase can diverge between system libm implementations.
        # This port's regression envelope for this 2 s all-voice phrase.
        assert err["relative_rms"] < 0.001 and err["peak_error"] < 0.003

# A second oracle drives the native board's physical latch API directly, without engine.cpp.
with tempfile.TemporaryDirectory() as temporary:
    executable = Path(temporary)/"board-kick"
    objects = [ROOT/"build/native"/(name+".o") for name in ("voiceboard","circuit","oversampler","hihat","cymbals","noise")]
    subprocess.run([os.environ.get("CXX","c++"), "-std=c++17","-pthread","-I"+str(ROOT/"vendor/lemus"),
                    ROOT/"tests/board-kick.cpp",*objects,"-o",executable], check=True)
    for rate in (44100,48000):
        a,b = array.array("f"),array.array("f")
        a.frombytes(subprocess.check_output([executable,str(rate)]))
        b.frombytes(subprocess.check_output(["node",ROOT/"tests/board-kick.mjs",str(rate)]))
        err = compare(a,b)
        print(json.dumps({"rate":rate,"independent_bd_latches":err}), flush=True)
        assert err["relative_rms"] < 0.001 and err["peak_error"] < 0.003
