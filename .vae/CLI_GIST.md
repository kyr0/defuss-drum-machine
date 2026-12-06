# CLI gist

<!-- Commands future agents need that the Makefile verbs do not cover (setup, env, data, deploy):
- VERIFIED[purpose] `cmd`: only after an observed success
- UNKNOWN[purpose] BC gap
Budget 2 KiB (`vae.py doctor --repo .`); entries are injected at session start. -->
- VERIFIED[native link@macOS] `SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk make native`: the default 27.0 SDK fails to link (CLT 26.6 ld rejects its .tbd)
- VERIFIED[start] `make start` serves docs/ on 4909; `PORT=<n> make start` for another port; a taken port exits with EADDRINUSE (see `make log`)
- VERIFIED[wasm@macOS] `make wasm` (pulls the pinned toolchain via `make toolchain`, 625 MB in .cache/) rebuilt all engines 2026-12-06: bytes differ from the shipped Linux builds, PCM identical (max abs diff 0); keep the shipped ones unless C++ changes
- VERIFIED[vendor] `make vendor CHECK=1` (network) = vendor/lemus/ is pinned upstream + vendor/lemus-port.patch; edit upstream files only via that patch
- UNKNOWN[roms] `DM909_ROM_DIR=<dir> make test e2e` BC no original ROM images here
