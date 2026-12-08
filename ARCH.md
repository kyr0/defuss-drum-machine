# Architecture: defuss-drum-machine

The package turns a circuit-level 909 model in C++ into WebAssembly engines and wraps them in three JavaScript entry points: offline rendering, live playback and microphone tap input. The demo (`demo/`) and the docs site (`docs/`) are consumers of those entry points, not part of the package API. Usage is in [README.md](./README.md); measurements are in [VERIFICATION.md](./VERIFICATION.md).

## Why this design

- **The circuit model stays upstream C++.** The voice board and the uPD7810 CPU come from Lemus and MAME (`vendor/lemus/`); `THIRD_PARTY.md` lists the port's changes (scalar and SIMD kernels, a selectable circuit rate, parallel voice dispatch). Keeping the pinned upstream, with the port's changes as one patch that `make vendor` re-applies to a fresh copy, avoids re-validating its circuit model, and native and Wasm builds come from one source, compared by `tests/native_parity.py`.
- **Three Wasm builds instead of one.** Scalar, SIMD and threaded SIMD render byte-identical PCM (checked by the Node suite and by `make e2e`), so a host picks the fastest one it can run. In `make bench` on 2026-12-05 (Apple M5 Max, Node 26), they rendered a dense score at 0.99, 1.16 and 2.08 seconds of audio per second of wall-clock time.
- **The audio thread never solves circuits.** Live playback renders ahead in a dedicated worker into a shared ring; the AudioWorklet only copies from it. A slow block therefore costs lookahead, not a glitch, until the ring runs dry.
- **The firmware runs in an interpreter.** Its CPU path took about 1.1 % of single-thread render time in the measured workload (VERIFICATION.md), so a guest JIT could save at most that share.
- **The docs site copies the build instead of linking to it.** `make docs` places `dist/` and `engines/` under `docs/lib/` in the package's own layout, so `docs/` is a self-contained static folder and loads the engine the way any consumer does.
- **The docs site plays recordings where no ROM is loaded.** The hi-hats, crash and ride need the original sample ROMs, which the project cannot ship. Without them, `docs/samples.js` plays the 1995 recordings in `samples/` through Web Audio. They are scheduled from the engine's frame clock, at the peak level measured for the emulated voice. Converting the recordings into ROM images was the alternative. It was rejected because they were taken from the 909's analog output, so the emulated filters and VCAs would process them a second time, and because the set's notice forbids changing the samples.
- **The docs site plays with a small ring and steps up when it must.** What a hand on the panel waits for is the live ring plus the AudioContext's own buffers. The site opens the context with `latencyHint: 0` and a 1,024-frame ring (the package default is 4,096). VERIFIED in Chromium on 2026-12-06: the measured signal chain delay fell from 108.9 ms to 34.1 ms, and 20 s of dense playback ran without a dropout at 512, 1,024 and 2,048 frames. A slower machine can still fall behind. Then the ring grows one size, playback carries on from the same step, and the choice is remembered on that device. A fixed large ring was the alternative: always safe, but a tenth of a second late for everyone.
- **Record sets up every input in place, and inputs are not exclusive.** Record opens one dialog that asks for the microphone and MIDI and sets up the computer keyboard, a MIDI keyboard and Tap-to-program; the microphone card that did part of this before is gone. Every input set up stays on after the dialog closes: keys and MIDI notes play their instrument, and while recording all inputs write steps together. The computer keyboard uses the middle letter row by physical key (`KeyboardEvent.code`), so every layout gets the same positions, labelled from the user's layout where the browser reports it. MIDI input asks for the keyboard's lowest key: the lowest white key plays the bass drum, the white keys above follow the most-played voices first, and black keys play the selected instrument. A fixed General MIDI drum map was the alternative. It was rejected because keyboards differ in range and many cannot reach those notes, while every keyboard has a lowest key.
- **The microphone keeps its own AudioContext.** The panel's Record button places each tap on the step it was played against. A shared context would put taps and steps on one clock, but it was rejected: VERIFIED in the docs browser test on 2026-12-06, live takes aborted with a sample clock discontinuity while the engine played in the same context. So taps and steps meet on the `performance.now()` clock. The tap loses the input latency, the step gains the machine's processing and output latency, and the tap goes on the nearest step. Recording adds steps; it never removes them.
- **GitHub Pages gets cross-origin isolation from a service worker.** The live engine needs a cross-origin-isolated page, and GitHub Pages cannot send the COOP and COEP headers that `make start` sends. `docs/coi.js` registers a service worker that adds them to every same-origin response, then reloads the page once. VERIFIED in the docs browser test on 2026-12-06: served without the headers, the page is isolated after that reload, loads every preset and plays; with `coi.js` blocked, it never becomes isolated. A host that can set headers would need no worker, but the site would leave the repository's own Pages. The Pages workflow (`.github/workflows/pages.yml`) runs `make docs` before it deploys, because `docs/lib/` is a build output and not in git.
- **Presets are plain data with load-time checks.** `docs/patterns.js` (176 patterns: 15 styles of 8 grooves, then breakdowns, builds and fills) and `docs/kits.js` (knob settings) are tables that `docs/app.js` validates once at load: a malformed row, a repeated pattern, a closed and open hat on one step, or an unknown knob stops the page with an error instead of playing something wrong.

## How it works

Two builds feed one package: the C++ core becomes the Wasm engines, the TypeScript host becomes `dist/`, and the demo, the docs site and the tests load `dist/` with the engines beside it.

```mermaid
flowchart LR
  core["vendor/lemus C++ core<br/>native/engine.cpp"] -->|"scripts/build.py"| wasm["engines/dm909-*.wasm"]
  fft["native/tap_fft.c"] -->|"scripts/build-tap.py"| tap["engines/tap-fft.wasm"]
  ts["src/*.ts"] -->|"tsc"| dist["dist/: offline, live, tapping"]
  wasm --> dist
  tap --> dist
  dist --> demo["demo/"]
  dist -->|"make docs copies"| docs["docs/lib/ for docs/"]
  samples["samples/ 1995 recordings"] -->|"make docs copies unchanged"| docs
  dist --> tests["tests/ and make e2e"]
```

- **Offline** (`src/offline.ts`): one Wasm instance per session renders exactly the frames asked for; events at the same frame keep submission order.
- **Live** (`src/live.ts`, `worker.ts`, `ring.ts`, `worklet.ts`): the worker renders ahead into a ring sized by `latencyFrames`; `stats()` reports rendered, played, missing and late frames.
- **Tapping** (`src/tapping/`): a capture worklet passes microphone PCM to a worker (`capture-worker.ts`), and tap detection uses the small FFT module (`spectrum.ts`, `engines/tap-fft.wasm`). Tempo estimation and quantization (`rhythm.ts`) are pure functions over tap times.
- **Parallel mode** (`native/voice_jobs.h`, `src/threads.ts`): two persistent voice workers and the producer share one Wasm memory and split the independent voice groups.

## Operations

- **Configuration and policy:** `.env.example` lists every key the code reads; the package, the demo and the docs site run without any of them. The Makefile verbs are the interface for humans, agents and CI.
- **Deployment and scaling:** the npm tarball ships `dist/` and `engines/` side by side, which the loaders rely on. Threaded rendering and the live ring need cross-origin isolation, so a static host must send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`, as `scripts/serve.mjs` does.
- **Complexity and resources:** the circuit rate sets the cost: the reference setting runs the circuits at twice the output rate below 80 kHz, and `1x` trades some fidelity for CPU (README).
- **Reliability and SRE:** a late event runs on the next unrendered frame and is counted; a dry ring plays silence, counts the missing frames and resumes at the next musical frame.
- **Observability:** sessions expose `stats()`; the docs page reports missing frames and shows an output level meter.

## Security and privacy

ROM images, recordings and calibration stay in the browser or process that loads them: the package and the docs page request only their own files. The ROM loader accepts files and ZIPs up to 8 MiB and identifies images by length and SHA-1. `scripts/serve.mjs` listens on 127.0.0.1 only and refuses paths outside its root. The microphone path processes audio in memory; the docs page and the demo store only the derived calibration profile (band levels and tap templates) in the browser's local storage, and the docs page also stores the user's saved sound presets and patterns there. No personal data is collected.
