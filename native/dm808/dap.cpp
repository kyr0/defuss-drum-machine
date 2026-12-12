// SPDX-License-Identifier: AGPL-3.0-only
// The 808 behind defuss-audio-processors' processor ABI (the dap_* exports its Engine drives): a producer without
// inputs and with two outputs (the mix on both, as the 808's one output), whose parameters are the eleven voices'
// triggers, the five selector switches that turn the toms, rim shot and clap into congas, claves and maracas, and the
// board's 23 knobs. A trigger's value is a MIDI velocity: a write of 1 to 127 strikes the voice at that frame, accented
// from 101 up (src/dm808-types.ts ACCENT808_VELOCITY), 0 does nothing. The knobs take 0 to 1, as dm808_event's do.
// No program ROM: the sequencer is the host's, so the board plays only what its triggers strike.
// Why one more build rather than the WASI reactor: the DAP host instantiates a module without imports and drives it
// through fixed buffers at sample offsets (its wasm/abi.h); the WASI functions this C++ links are defined in
// native/dap_wasi.c.
// VERIFIED: tests/dap.test.mjs renders it through defuss-audio-processors: no import, no memory growth, the accent.
#include "engine.cpp"

namespace {
constexpr uint32_t kDapBlock = 256;
static_assert(kDapBlock <= kBlock, "dap_process renders a DAP block in one engine block");
constexpr int kTriggers = tr808::kVoices, kSwitches = int(std::size(switches)), kKnobs = int(std::size(knobs));
constexpr int kAccentVelocity = 101;
Engine *dap = nullptr;
float dapLeft[kDapBlock], dapRight[kDapBlock], dapStereo[2 * kDapBlock];
} // namespace

extern "C" void __wasm_call_ctors(void);

#define DAP(name) extern "C" __attribute__((export_name(#name)))

DAP(dap_init) int dap_init(float sampleRate, uint32_t, float) {
    if (dap) return 1;
    const int rate = int(std::lround(sampleRate));
    if (!(sampleRate == float(rate)) || rate < 32000 || rate > 192000) return 2;
    __wasm_call_ctors();
    try { dap = new Engine(rate); } catch (...) { return 3; }
    return 0;
}
DAP(dap_block) uint32_t dap_block() { return kDapBlock; }
DAP(dap_param_count) uint32_t dap_param_count() { return uint32_t(kTriggers + kSwitches + kKnobs); }
DAP(dap_input_channels) uint32_t dap_input_channels() { return 0; }
DAP(dap_output_channels) uint32_t dap_output_channels() { return 2; }
DAP(dap_input) float *dap_input(uint32_t) { return nullptr; }
DAP(dap_output) float *dap_output(uint32_t c) { return c == 0 ? dapLeft : c == 1 ? dapRight : nullptr; }
DAP(dap_set) void dap_set(uint32_t param, float value) {
    if (!dap || !std::isfinite(value)) return;
    int p = int(param);
    if (p < kTriggers) {
        const int velocity = int(std::lround(std::clamp(value, 0.f, 127.f)));
        if (velocity > 0) dap->hit(p, velocity >= kAccentVelocity);
        return;
    }
    p -= kTriggers;
    if (p < kSwitches) {
        if (dap->controls.*switches[p] == (value >= 0.5f)) return;
        dap->controls.*switches[p] = value >= 0.5f;
        dap->board.setControls(dap->controls);
        return;
    }
    p -= kSwitches;
    if (p >= kKnobs) return;
    // The host writes single precision: a knob's 0.8 arrives as 0.8f, which is the setting the board already has.
    // A write the board's double rounds to changes nothing, so writing a module's defaults renders the same samples.
    const double v = std::clamp(double(value), 0.0, 1.0);
    if (float(dap->controls.*knobs[p]) == float(v)) return;
    dap->controls.*knobs[p] = v;
    dap->board.setControls(dap->controls);
}
// Every circuit and the trigger lines back to rest; the knobs and switches keep their settings.
DAP(dap_reset) void dap_reset() {
    if (!dap) return;
    dap->resetDigital();
    dap->board.reset();
}
DAP(dap_process) void dap_process(uint32_t offset, uint32_t frames) {
    if (!dap || offset > kDapBlock || frames > kDapBlock - offset || frames == 0) return;
    dap->block(dapStereo, int(frames));
    for (uint32_t i = 0; i < frames; ++i) {
        dapLeft[offset + i] = dapStereo[2 * i];
        dapRight[offset + i] = dapStereo[2 * i + 1];
    }
}
