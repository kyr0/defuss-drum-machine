#!/usr/bin/env python3
"""Render the same individual-jack protocol through the native C ABI on Linux, macOS or Windows."""
import ctypes as c
import json
from pathlib import Path
import sys

import numpy as np


def main(library, manifest, directory):
    api = c.CDLL(library)
    sample_ptr = c.POINTER(c.c_float)
    api.dm808_create.argtypes, api.dm808_create.restype = [c.c_int], c.c_void_p
    api.dm808_destroy.argtypes, api.dm808_destroy.restype = [c.c_void_p], None
    api.dm808_event.argtypes = [c.c_void_p, c.c_int, c.c_int, c.c_int, c.c_double]
    api.dm808_jack.argtypes = [c.c_void_p, c.c_int]
    api.dm808_render.argtypes = [c.c_void_p, c.c_int, sample_ptr]
    block = np.empty((512, 2), dtype=np.float32)
    ptr = block.ctypes.data_as(sample_ptr)

    def check(value, action):
        if value != 1:
            raise RuntimeError(f"{action} returned {value}")

    def render(board, frames, capture=None):
        for start in range(0, frames, len(block)):
            count = min(frames - start, len(block))
            if api.dm808_render(board, count, ptr) != count:
                raise RuntimeError("Incomplete native render")
            if capture is not None:
                left, right = block[:count, 0], block[:count, 1]
                if not np.all(np.isfinite(left)) or not np.array_equal(left, right):
                    raise ValueError("Expected finite dual-mono isolated output")
                capture[start:start + count] = left

    for case in json.loads(Path(manifest).read_text()):
        rate, voice = case["sampleRate"], case["voice"]
        board = api.dm808_create(rate)
        if not board:
            raise RuntimeError("Cannot create the emulated board")
        try:
            if case["oversampling"] == "1x":
                check(api.dm808_event(board, 4, 0, 0, 1), "Select host rate")
            check(api.dm808_jack(board, voice), "Select individual output")
            for knob, value in case["knobs"]:
                check(api.dm808_event(board, 1, knob, 0, value), "Set knob")
            if case["alternate"] is not None:
                check(api.dm808_event(board, 2, case["alternate"], 1, 0), "Select alternate voice")
            render(board, round(rate * .050))
            check(api.dm808_event(board, 0, voice, case.get("accent", 0), 0), "Trigger voice")
            mono = np.empty(case["frames"], dtype="<f4")
            render(board, len(mono), mono)
            mono.tofile(Path(directory) / (case["id"] + ".f32"))
        finally:
            api.dm808_destroy(board)


if __name__ == "__main__":
    main(*sys.argv[1:])
