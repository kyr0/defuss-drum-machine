# Drum-machine verification

## DM-808

The shipped open ROM reassembles to exactly 2,048 bytes. Digital tests clock the emulated CPU at its hardware rate and observe the instrument latches, multiplexed LEDs, write-protect switch and battery RAM. The independent stock-ROM run verified 22 full RAM snapshots and bidirectional playback through track ends, continuation and wrap. The browser test drives a physical step key, downloads RAM, observes the same bit flip with both ROMs, and compares one second of live AudioWorklet samples to the offline circuit. [Hardware test protocol](DM808.md) · [Stock/open interchange](evidence/dm808/track-interchange.md)

All 116 Fischer recordings have per-setting spectral, duration and relative level comparisons. Tonal pitch is reported for 82 recordings. Scalar/SIMD PCM and native/Wasm agreement have separate checks because the standard libraries differ in how they generate analog noise. [Audio measurements and audition](evidence/dm808/README.md)

`make verify` on 2026-12-10 passed 39 Node tests with both stock-fixture sets present, five standalone disassembler tests, TypeScript checks, and clean-package and panel workflows in Chromium 141. The reference-rate 909 worklet matched 288,000 offline stereo frames. The 1× 808 matched 48,000 frames with no missing samples, and its panel exported a 144,000-frame stereo WAV. The instrumented 808 browser test also checked the rear I/O stream and RAM edits on each ROM. [808 binary hashes, benchmark, and browser output](evidence/dm808/runtime.json)

A second machine reproduced the release on 2026-12-10 (macOS, Apple clang, WASI SDK 34, Chromium 159, no ROM images). `firmware/dm808/build.py` reassembled `engines/dm808-free.bin` byte for byte. `scripts/build-808.py simd scalar` produced modules whose bytes differ from the shipped Linux builds but whose PCM matched every `model_pcm_sha256` in `fischer.json`, `fischer-1x.json` and `fischer-scalar.json` (116 of 116 takes each). The shipped modules stay, because the evidence pins their hashes. `make verify` passed with the three ROM-dependent tests skipped, and the 808 panel test reproduced the 144,000-frame export and the worklet peak listed in `runtime.json`.

## DM-909

The three synthesizer binaries in 0.2.0 retain the SHA-256 values measured for 0.1.0 below. Microphone tests, comparison algorithms and the new capture kernel are covered in [TAPPING.md](./TAPPING.md).

Tested 2026-12-04 on Linux x86-64, AMD EPYC 9V45, Node 24.22.3 (V8 13.6.233.17), Chromium for Testing 158.0.8127.107, GCC 14.2.0 and WASI SDK 34.0 (Clang 23.1.0). Both WebAssembly and native C++ used the reference oversampling setting. At 44.1 and 48 kHz it runs the voice circuits at twice the output rate.

## Firmware, voices and audio agreement

The private-input run loaded the original v4 program, the v1 factory initializer, and the original IC69 hi-hat, IC62 crash and IC54 ride images. All five matched the byte lengths and SHA-1 values in the [MAME driver](https://github.com/mamedev/mame/blob/master/src/mame/roland/roland_tr909.cpp). The v4 firmware received serial MIDI, changed voice latches, responded to front-panel controls and played a factory pattern. The RAM save/restore test compared all 8,192 bytes.

Each Wasm variant rendered the same two-second all-voices bar. Both stereo channels were byte-identical across scalar, SIMD and threaded SIMD. A separate event-ordering test compared 113-frame render calls with a single 14,001-frame render, also with identical stereo PCM. The native comparison built the same C++ core with GCC and the system math library. The error below is measured in Float32 PCM units. Relative RMS is the RMS difference divided by the RMS of the native audio.

| Output rate | Stereo frames | Changed native/Wasm latch writes | Native vs. SIMD peak error | Native vs. SIMD relative RMS |
| ---: | ---: | ---: | ---: | ---: |
| 44,100 Hz | 88,200 | 63 / 63 | 0.000362694 | 0.0000785304 |
| 48,000 Hz | 96,000 | 63 / 63 | 0.000156373 | 0.0000521167 |

A second native program drove the board's bass-drum accent and trigger latches directly, bypassing the host MIDI adapter. Compared with the same kick triggered through the public Wasm MIDI API, its relative RMS error was 6.63 × 10⁻⁸ at 44.1 kHz and 3.68 × 10⁻⁶ at 48 kHz. These checks use software references. No recording of a physical 909 was compared in this release.

The Node suite passed 9/9 with the five images. With no external files it passed 8 tests and skipped the original-firmware test. The public suite also exercises each of the seven analog voices independently, the sample slots with generated replacement images, 1× oversampling, concurrent instances, malformed inputs, frame ordering and buffer ownership.

## Live audio

A real Chromium AudioContext ran the threaded producer, connected its stereo AudioWorklet to a second recording worklet and captured 288,000 frames per channel at 48 kHz. The score used all eleven instruments and the original ROMs. The reference was single-threaded SIMD rendering of the same events in the browser. Capacity is the software lookahead budget. Device output latency is additional.

| Ring capacity | Capacity at 48 kHz | Underruns | Missing frames | Live vs. offline PCM |
| ---: | ---: | ---: | ---: | --- |
| 4,096 (default), two runs | 85.3 ms | 0 in each | 0 in each | Identical on both channels in both runs |
| 2,048, first run | 42.7 ms | 0 | 0 | Identical on both channels |
| 2,048, repeat | 42.7 ms | 1 | 128 | First difference at frame 235,136 |
| 1,024 | 21.3 ms | 10 | 1,280 | First difference at frame 1,280 |

An additional 1,024-frame run with 1× oversampling also dropped audio, with 21 underruns and 2,688 missing frames. Both circuit rates missed deadlines at 21.3 ms on this host.

The browser UI test edited the kick grid, loaded a ZIP containing the five ROMs, started and stopped playback, and downloaded a 48 kHz stereo PCM16 WAV containing 162,000 frames.

## Optimization measurements

The Node benchmark preloaded three 120 BPM bars. After two seconds of warm-up with ringing cymbals it measured the remaining four seconds (192,000 frames) using 512-frame calls into caller-owned buffers. Results are one run per variant on the same host. Wall time includes dispatch, circuit solving, mixing and copying both output buffers.

| Release variant | Wall time | Audio / wall time | Process CPU time | p99 per block | Max per block |
| --- | ---: | ---: | ---: | ---: | ---: |
| Scalar | 6,871.64 ms | 0.58× | 6,871.12 ms | 36.94 ms | 63.26 ms |
| SIMD128 | 6,070.93 ms | 0.66× | 6,062.03 ms | 37.21 ms | 62.00 ms |
| SIMD128 + two voice workers | 3,269.86 ms | 1.22× | 6,413.86 ms | 12.97 ms | 16.57 ms |

The CPU-dispatch diagnostic replayed the same dense score and executed the firmware, host event and latch paths while skipping audio circuit rendering. It took **67.94 ms** for the measured four seconds, including **113 changed latch writes**, versus 6,070.93 ms for full single-threaded SIMD. The idle-firmware control took 65.86 ms. On this workload the entire diagnostic path occupied about 1.1% of the full single-thread time. The release retains the guest CPU interpreter and parallelizes the circuit solver.

Clang compiled each release with `-O3 -flto -ffp-contract=off`, followed by Binaryen 134 `wasm-opt -O3`. Disassembly of each SIMD binary contained 605 `f64x2.mul`, 433 `f64x2.add` and 1,888 `v128.load` instructions. The scalar build contained zero of each. Only the parallel binary contained `memory.atomic.wait32`.

| Wasm binary | Bytes | SHA-256 |
| --- | ---: | --- |
| `dm909-scalar.wasm` | 1,224,598 | `c8c8a73ce2308bac8a79f8ed8269003a5f9c38fac90fb632042ca55c0f97d47d` |
| `dm909-simd.wasm` | 1,235,706 | `5cb9deef4424e4b010cad3f73bec0b9052e7492fd070cf2f5119296c893c00fa` |
| `dm909-parallel.wasm` | 1,250,936 | `a768b4f387c4bd3e6089d2a32921cc2a7ec66ce2f1a35f3eed4d0d8fb619bdb0` |

A second clean build from the included C++ and netlists reproduced all three SHA-256 values. On 2026-12-06 the files took their `dm909-` names with unchanged bytes.

A rebuild on macOS arm64 (2026-12-06, `make wasm` with the pinned WASI SDK 34.0 and Binaryen `version_134.a` from `make toolchain`) gave binaries that differ in bytes, not in sound: each kept a `target_features` section and its code section differed by about 0.1%. Rendering 3 s of all eleven voices with custom sample ROMs and two knob moves gave a maximum absolute sample difference of 0 against the shipped binaries in each of the three variants. The shipped binaries are the Linux builds above. A clean consumer installed the local npm tarball, imported both documented subpaths and rendered an 8,192-frame kick with each shipped variant.

## Reproduce

Install the prerequisites listed in the [README](./README.md). For tests with original inputs, export `DM909_ROM_DIR` pointing to the five named files. For the public test run, unset that variable.

```sh
bun install --frozen-lockfile
bun run build
make toolchain
bun run build:wasm
bun run test
python3 scripts/build.py native
python3 tests/native_parity.py
python3 scripts/build.py --cpu-profile simd
bun run bench
python3 tests/browser.py
LATENCY_FRAMES=2048 python3 tests/browser.py
```

The diagnostic build is written under `build/cpu-profile/`. The demo and both package entry points use the three files under `engines/`.
