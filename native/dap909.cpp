// SPDX-License-Identifier: AGPL-3.0-only
// The 909's voice mode behind defuss-audio-processors' processor ABI (the dap_* exports its Engine drives): a producer
// without inputs and with two outputs, whose parameters are the eleven instruments' triggers and the voice board's 27
// knobs. A trigger's value is a MIDI velocity: a write of 1 to 127 plays the instrument at that frame with the accent
// level that velocity gives in voice mode (Engine::noteOn), 0 does nothing. The knobs take 0 to 1, as dm_knob does.
// No firmware and no sample ROM: the sequencer is the host's, and the hi-hats and cymbals, which play sample ROMs that
// this project cannot ship, stay silent.
// Why one more build rather than the WASI reactor: the DAP host instantiates a module without imports and drives it
// through fixed buffers at sample offsets (its wasm/abi.h); the WASI functions this C++ links are defined in dap_wasi.c.
// VERIFIED: tests/dap.test.mjs renders it through defuss-audio-processors: no import, no memory growth, a hit on its frame.
#include "engine.cpp"

namespace {
constexpr uint32_t kDapBlock = 256;
static_assert(kDapBlock <= blockSize, "dap_process renders a DAP block in one engine render");
constexpr int kTriggers = 11;
// The instruments in trigger order, by their canonical General MIDI note (src/types.ts NOTES).
constexpr int triggerNote[kTriggers] = {36, 37, 38, 39, 43, 47, 50, 42, 46, 49, 51};
constexpr int kKnobs = int(sizeof(knobs) / sizeof(*knobs));
float dapLeft[kDapBlock], dapRight[kDapBlock];
bool dapReady = false;
} // namespace

extern "C" void __wasm_call_ctors(void);

#define DAP(name) extern "C" __attribute__((export_name(#name)))

DAP(dap_init) int dap_init(float sampleRate, uint32_t, float) {
    if (dapReady) return 1;
    const int rate = int(std::lround(sampleRate));
    if (!(sampleRate == float(rate)) || rate < 32000 || rate > 192000) return 2;
    __wasm_call_ctors();
    engine = std::make_unique<Engine>(rate, 0u, false);
    dapReady = true;
    return 0;
}
DAP(dap_block) uint32_t dap_block() { return kDapBlock; }
DAP(dap_param_count) uint32_t dap_param_count() { return uint32_t(kTriggers + kKnobs); }
DAP(dap_input_channels) uint32_t dap_input_channels() { return 0; }
DAP(dap_output_channels) uint32_t dap_output_channels() { return 2; }
DAP(dap_input) float *dap_input(uint32_t) { return nullptr; }
DAP(dap_output) float *dap_output(uint32_t c) { return c == 0 ? dapLeft : c == 1 ? dapRight : nullptr; }
DAP(dap_set) void dap_set(uint32_t param, float value) {
    if (!dapReady || !std::isfinite(value)) return;
    if (param < uint32_t(kTriggers)) {
        const int velocity = int(std::lround(std::clamp(value, 0.f, 127.f)));
        if (velocity > 0) engine->noteOn(triggerNote[param], velocity);
        return;
    }
    const int k = int(param) - kTriggers;
    if (k >= kKnobs) return;
    // The host writes single precision: a knob's 0.75 arrives as 0.75f, which is the setting the board already has.
    // A write the board's double rounds to changes nothing, so writing a module's defaults renders the same samples.
    const double v = std::clamp(double(value), 0.0, 1.0);
    if (float(engine->controls.*knobs[k]) == float(v)) return;
    engine->controls.*knobs[k] = v;
    engine->board.setControls(engine->controls);
    engine->sleeping = false;
}
// Every circuit back at its operating point and every trigger low; the knobs keep their values.
DAP(dap_reset) void dap_reset() {
    if (!dapReady) return;
    engine->pulse.fill(0);
    for (int reg : {9, 10}) engine->board.write(reg, 0);
    engine->board.reset();
    engine->sleeping = false;
}
DAP(dap_process) void dap_process(uint32_t offset, uint32_t frames) {
    if (!dapReady || offset > kDapBlock || frames > kDapBlock - offset) return;
    if (frames == 0) return;
    engine->render(int(frames));
    std::copy_n(left.data(), frames, dapLeft + offset);
    std::copy_n(right.data(), frames, dapRight + offset);
}
