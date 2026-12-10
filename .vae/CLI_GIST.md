# CLI gist

<!-- Commands future agents need that the Makefile verbs do not cover (setup, env, data, deploy):
- VERIFIED[purpose] `cmd`: only after an observed success
- UNKNOWN[purpose] BC gap
Budget 2 KiB (`vae.py doctor --repo .`); entries are injected at session start. -->
- VERIFIED[c++ link@macOS] `export SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk` before `make native|test|verify` (tests/firmware808 compiles C++): the default 27.0 SDK fails to link (CLT 26.6 ld rejects its .tbd)
- VERIFIED[start] `make start` serves docs/ on 4909; `PORT=<n> make start` for another port; a taken port exits with EADDRINUSE (see `make log`)
- VERIFIED[wasm@macOS] `make wasm` (pulls the pinned toolchain via `make toolchain`, 625 MB in .cache/) rebuilt all engines 2026-12-06: bytes differ from the shipped Linux builds, PCM identical (max abs diff 0); keep the shipped ones unless C++ changes. 808 likewise 2026-12-10: `scripts/build-808.py simd scalar` PCM = shipped on 116/116 takes (`compare-808.py --engine <wasm>` model_pcm_sha256 vs evidence/dm808)
- VERIFIED[vendor] `make vendor CHECK=1` (network) = vendor/lemus/ is pinned upstream + vendor/lemus-port.patch; edit upstream files only via that patch
- UNKNOWN[roms] `DM909_ROM_DIR=<dir> make test e2e` BC no original ROM images here
- VERIFIED[gate] never leave a `vae.py gate` running in the background across a turn end: the Stop hook starts its own gate, and the two runs overlapped and one failed in `make e2e` with "Current directory does not exist" (2026-12-10; HYPOTHESIS: the other run's `rm -rf tmp/e2e` removed its working directory); run the gate in the foreground or let the Stop hook run it
