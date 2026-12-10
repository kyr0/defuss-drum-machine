#!/usr/bin/env python3
"""Exercise the shipped uCOM-43 + voice board through native and both optimized Wasm reactors."""
import array
import ctypes as C
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
P, I, D = C.c_void_p, C.c_int, C.c_double
U8, U16, F32 = C.c_uint8, C.c_uint16, C.c_float


def native_library():
    name = "dm808.dylib" if sys.platform == "darwin" else "dm808.so"
    path = ROOT / "build" / "native" / name
    if not path.exists():
        subprocess.run([sys.executable, ROOT / "scripts/build-808.py", "native"], check=True)
    lib = C.CDLL(str(path))
    for fn, result, args in [
        ("create", P, [I]), ("destroy", None, [P]), ("render", I, [P, I, P]),
        ("rom", I, [P, P, I]), ("ram", I, [P, P, I]), ("event", I, [P, I, I, I, D]),
        ("pattern", I, [P, I, I, P, I, I, I]), ("jack", I, [P, I]),
        ("led", F32, [P, I]), ("pulses", C.c_uint32, [P]), ("last_mask", C.c_uint32, [P]),
    ]:
        symbol = getattr(lib, "dm808_" + fn)
        symbol.argtypes, symbol.restype = args, result
    return lib


def native_render(lib, case):
    h = lib.dm808_create(case["rate"])
    assert h
    try:
        if case["program"]:
            rom = (U8 * 2048)(*case["program"])
            assert lib.dm808_rom(h, rom, 2048)
        out = (F32 * (case["frames"] * 2))()
        at = 0
        for time, action, *args in case["events"] + [[case["frames"], "end"]]:
            while at < time:
                n = min(time - at, case["split"])
                assert lib.dm808_render(h, n, C.byref(out, 8 * at)) == n
                at += n
            if action == "jack":
                assert lib.dm808_jack(h, *args)
            if action == "event":
                assert lib.dm808_event(h, *args)
        state = {"pulses": lib.dm808_pulses(h), "mask": lib.dm808_last_mask(h),
                 "leds": [lib.dm808_led(h, i) for i in range(20)]}
        return array.array("f", out), state
    finally:
        lib.dm808_destroy(h)


def api_contract(lib):
    assert not lib.dm808_create(31999) and not lib.dm808_create(192001)
    h = lib.dm808_create(44100)
    assert h
    try:
        assert lib.dm808_render(h, 0, None) == 0
        assert lib.dm808_render(h, 1, None) == -1
        assert not lib.dm808_event(h, 1, 0, 0, float("nan"))
        assert not lib.dm808_event(h, 1, 23, 0, 0.5)
        assert not lib.dm808_event(h, 0, 11, 0, 0)
        assert not lib.dm808_event(h, 3, 13, 16, 1)
        assert not lib.dm808_rom(h, (U8 * 2047)(), 2047)
        ram = (U8 * 4096)()
        assert lib.dm808_ram(h, ram, 1) == 4096
        masks = (U16 * 3)(0x801, 0x300, 0x402)
        assert lib.dm808_pattern(h, 12, 1, masks, 2, 1, 3)
        assert lib.dm808_ram(h, ram, 0) == 4096
        # Absolute 444 RAM addresses, independently decoded from the CPU board wiring.
        assert (ram[0xAC0], ram[0x2C1], ram[0x3C0], ram[0xBC0]) == (12, 6, 1, 2)
        assert (ram[0xC0C], ram[0xD0C], ram[0xE0C]) == (2, 1, 3)
        previous = bytes(ram)
        ram[2048] = 16
        assert lib.dm808_ram(h, ram, 1) == 0
        assert lib.dm808_ram(h, ram, 0) == 4096 and bytes(ram) == previous
        assert not lib.dm808_pattern(h, 12, 1, (U16 * 1)(0x1000), 1, 0, 3)
        # At eight clocks/step the three timing bits are zero. Bit 3 exclusively
        # distinguishes an empty second part from a full 16-step one (both length nibbles = 0).
        all_steps = (U16 * 32)(*[1] * 16, *[2] * 16)
        for part2, encoded_length, encoded_scale in ((16, 0, 0), (1, 1, 0), (0, 0, 8)):
            assert lib.dm808_pattern(h, 0, 0, all_steps, 16, part2, 0)
            assert lib.dm808_ram(h, ram, 0) == 4096
            assert (ram[0xc00], ram[0xd00], ram[0xe00]) == (0, encoded_length, encoded_scale)
        previous = bytes(ram)
        assert lib.dm808_event(h, 4, 0, 0, 1)
        assert lib.dm808_render(h, 1, (F32 * 2)()) == 1
        assert not lib.dm808_event(h, 4, 0, 0, 0)
        assert lib.dm808_event(h, 3, 14, 0, 0)
        out = (F32 * 4)(1, 1, 1, 1)
        assert lib.dm808_render(h, 2, out) == 2 and list(out) == [0] * 4
        assert lib.dm808_event(h, 3, 14, 0, 1)
        assert lib.dm808_ram(h, ram, 0) == 4096 and bytes(ram) == previous
    finally:
        lib.dm808_destroy(h)


def cases():
    # A standalone 7-byte hardware test. PF2+PF3 select BD+AC, then PI2 rises.
    # LDZ F; LI C; OP; LDZ I; LI 5; OP; JCP 6 (spin). Pad with NOPs to 2 KiB.
    pulse = [0x85, 0x9C, 0x0E, 0x88, 0x95, 0x0E, 0xC6]
    result = []
    for rate in (44100, 48000):
        for name, program, events in [
            ("cpu", pulse, [[0, "jack", 0]]),
            ("direct-kick", [], [[0, "jack", 0], [2, "event", 0, 0, 1, 0]]),
            ("cowbell", [], [[0, "jack", 7], [5, "event", 0, 7, 1, 0]]),
            ("snare", [], [[0, "jack", 1], [41, "event", 0, 1, 1, 0]]),
            ("mixture", [], [[2, "event", 0, 0, 1, 0], [2, "event", 0, 9, 0, 0],
                             [333, "event", 2, 4, 1, 0], [338, "event", 0, 6, 0, 0],
                             [577, "event", 0, 10, 0, 0]]),
        ]:
            result.append({"name": f"{name}-{rate}", "rate": rate, "frames": 4096,
                           "events": events, "program": program, "split": 4096})
    result.append(dict(result[0], name="cpu-split-44100", split=37))
    return result


def compare(reference, actual):
    assert len(reference) == len(actual)
    assert all(math.isfinite(x) for x in actual)
    assert actual[::2] == actual[1::2]
    reference = reference[::2]
    actual = actual[::2]
    peak = max(abs(x - y) for x, y in zip(reference, actual))
    p = sum(x*x for x in reference)
    assert p / len(reference) > 1e-9, "silent fixture"
    ratio = math.sqrt(sum(x*x for x in actual) / p)
    error = math.sqrt(sum((x-y)**2 for x, y in zip(reference, actual)) / p)
    return peak, error, ratio


def main():
    lib = native_library()
    api_contract(lib)
    fixtures = cases()
    with tempfile.TemporaryDirectory() as work:
        d = Path(work)
        (d / "cases.json").write_text(json.dumps(fixtures))
        for variant in ("scalar", "simd"):
            subprocess.run(["node", ROOT / "tests/native808-driver.mjs", variant, d], check=True)
        for case in fixtures:
            name = case["name"]
            ref, state = native_render(lib, case)
            raw = (d / f"simd-{name}.f32").read_bytes()
            assert raw == (d / f"scalar-{name}.f32").read_bytes(), name
            for variant in ("scalar", "simd"):
                actual_state = json.loads((d / f"{variant}-{name}.json").read_text())
                assert state == actual_state, (name, state, actual_state)
            expected_pulses = int(name.startswith("cpu-"))
            assert state["pulses"] == expected_pulses and state["mask"] == expected_pulses * 0x801
            simd = array.array("f")
            simd.frombytes(raw)
            peak, error, rms_ratio = compare(ref, simd)
            print(f"{name}: native/Wasm peak={peak:.6g}, relative RMS error={error:.6g}, "
                  f"RMS ratio={rms_ratio:.6g}", flush=True)
            if name.startswith(("snare-", "mixture-")):
                # The standard libraries can implement normal_distribution differently.
                assert 0.80 < rms_ratio < 1.25, name
            else:
                assert error < 0.001 and peak < 0.003, name
        # PF2/PF3 and PI2 are set at MCU cycle six, in host frame two at either rate.
        for rate in (44100, 48000):
            assert (d / f"simd-cpu-{rate}.f32").read_bytes() == (d / f"simd-direct-kick-{rate}.f32").read_bytes()
        assert (d / "simd-cpu-44100.f32").read_bytes() == (d / "simd-cpu-split-44100.f32").read_bytes()


if __name__ == "__main__":
    main()
