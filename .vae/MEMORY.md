# Agent memory

<!-- One tagged line per durable fact NOT derivable from code, git or docs:
- VERIFIED[scope] fact BC evidence
- HYPOTHESIS[scope] claim BC observation; falsifier=`cmd`
- UNKNOWN[scope] gap BC missing evidence
[scope] = the narrowest path|module|command|condition the evidence covers, not a topic: the entry decides nothing
outside it, and recurrence inside one subsystem never widens it.
Every line carries its BC and stays within 240 chars. Replace stale lines instead of appending.
Mechanizable lessons belong in tests or .vae/VERIFY.py.
Budget 4 KiB (`vae.py doctor --repo .`); entries are injected at session start. -->
- VERIFIED[git] `git init` 2026-12-05, no commit yet; until one, VAE treats edits to package.json or bun.lock as a new package and fails BC its toolchain/package checks read HEAD
- VERIFIED[make native@macOS] parity fails: native vs SIMD rel RMS 0.0243, peak 0.224 against a <0.001/<0.003 envelope set on Linux GCC+glibc BC run 2026-12-05, Apple clang 21, SDK 26.5
