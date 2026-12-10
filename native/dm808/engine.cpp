// SPDX-License-Identifier: AGPL-3.0-only
// CPU board, clock, shared trigger bus and calibrated analog board in one sample clock.
// Trigger timing follows the Lemus 808 driver at the revision in vendor/lemus808.
#include "machine.h"
#include "rear_io.h"
#include "voiceboard.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>

#if defined(__wasm__)
#define EXPORT(fn) extern "C" __attribute__((export_name(#fn)))
#else
#define EXPORT(fn) extern "C"
#endif

namespace {
using tr808::Controls;
using tr808::Machine;
using tr808::Voice;
constexpr int kBlock = 256;
constexpr double Controls::*knobs[] = {
    &Controls::accent, &Controls::bdLevel, &Controls::bdTone, &Controls::bdDecay,
    &Controls::sdLevel, &Controls::sdTone, &Controls::sdSnappy,
    &Controls::ltLevel, &Controls::ltTuning, &Controls::mtLevel, &Controls::mtTuning,
    &Controls::htLevel, &Controls::htTuning, &Controls::rsLevel, &Controls::cpLevel,
    &Controls::cbLevel, &Controls::cyLevel, &Controls::cyTone, &Controls::cyDecay,
    &Controls::ohLevel, &Controls::ohDecay, &Controls::chLevel, &Controls::volume
};
constexpr bool Controls::*switches[] = {
    &Controls::lc, &Controls::mc, &Controls::hc, &Controls::cl, &Controls::ma
};

struct Engine {
    Machine machine;
    tr808::VoiceBoard board;
    tr808::TempoClock clock;
    Controls controls;
    const int rate;
    const int gateSamples;
    dm808::RearIO rear;
    uint64_t frame = 0; // elapsed output samples, including time spent powered down
    double bpm = 120.0;
    bool external = false, clockLevel = false, running = false, power = true;
    bool panelFill = false, footFill = false, footStart = false;
    bool isHostRate = false, rendered = false;
    int jack = -1;
    int cpuGate = 0, directGate = 0;
    uint16_t directBits = 0, triggerMask = 0, previousCpuData = 0;
    bool directEdge = false;
    std::array<float, kBlock> main{}, isolated{};

    explicit Engine(int sampleRate) : rate(sampleRate), gateSamples(std::max(1, int(0.0012 * rate))), rear(sampleRate) {
        machine.writeFactoryRhythms();
        machine.setMode(Machine::Mode::ManualPlay);
        const auto cal = tr808::unitCalibration();
        board.setControls(controls);
        board.prepare(rate, false, &cal);
    }

    void resetDigital() {
        clock.reset();
        machine.setRun(false);
        machine.setClock(false);
        machine.setResetStart(false);
        machine.setFillIn(false);
        machine.setClearKey(false);
        for (int i = 0; i < 16; ++i) machine.setStepKey(i, false);
        machine.powerOn();
        running = clockLevel = directEdge = false;
        panelFill = footFill = footStart = false;
        rear.resetTriggers();
        previousCpuData = 0;
        cpuGate = directGate = 0;
        directBits = triggerMask = 0;
        board.setLines(false, 0);
    }

    void hit(int voice, bool accent) {
        if (!power) return;
        // Pending hits at the same sample share a single common-trigger pulse.
        if (!directEdge) directBits = 0;
        directBits |= uint16_t(1u << voice);
        if (accent) directBits |= tr808::kBitAC;
        directGate = gateSamples;
        directEdge = true;
    }

    void block(float *out, int n) {
        if (!power) {
            rear.sample(frame, false, false);
            frame += n;
            std::fill_n(out, 2 * n, 0.f);
            return;
        }
        int done = 0;
        auto audioTo = [&](int end) {
            if (end <= done) return;
            float *jacks[tr808::kVoices]{};
            if (jack >= 0) jacks[jack] = isolated.data() + done;
            board.render(main.data() + done, end - done, jack >= 0 ? jacks : nullptr);
            done = end;
        };
        bool previousPulse = false;
        // board.setLines remembers whether the preceding input was high. Always transmit the
        // low edge at the next sample, including when a block boundary falls inside the pulse.
        for (int i = 0; i < n; ++i) {
            bool edge = directEdge;
            uint16_t struck = directEdge ? directBits : 0;
            directEdge = false;
            const bool internal = clock.advance(1.0 / rate, bpm, running);
            if (machine.romLoaded()) {
                const auto before = machine.stepPulses();
                machine.setClock(external ? clockLevel : internal);
                machine.tick(rate);
                if (before != machine.stepPulses()) {
                    edge = true;
                    cpuGate = gateSamples;
                    triggerMask = machine.instrumentData();
                    struck |= triggerMask;
                }
            }
            if (cpuGate || directGate || previousPulse) {
                audioTo(i);
                const uint16_t cpuData = cpuGate ? machine.instrumentData() : 0;
                // The CPU can assert a voice line after PI2 starts the common trigger.
                struck |= uint16_t(cpuData & ~previousCpuData);
                previousCpuData = cpuData;
                const uint16_t data = uint16_t(cpuData | (directGate ? directBits : 0));
                board.setLines(edge, data);
                if (cpuGate && !--cpuGate) previousCpuData = 0;
                if (directGate) --directGate;
                if (!cpuGate && !directGate) {
                    audioTo(i + 1);
                    board.setLines(false, 0);
                }
            }
            if (struck) rear.trigger(frame, struck);
            rear.sample(frame, !external && running, !external && internal);
            ++frame;
            previousPulse = edge;
        }
        audioTo(n);
        const auto &pcm = jack < 0 ? main : isolated;
        for (int i = 0; i < n; ++i) out[2 * i] = out[2 * i + 1] = pcm[i];
    }
};

bool whole(double value, int lo, int hi) {
    return value >= lo && value <= hi && value == std::floor(value);
}

bool panel(Engine &e, int control, int index, double v) {
    auto &m = e.machine;
    switch (control) {
    case 0:
        if (!whole(v, 0, 5)) return false;
        m.setMode(static_cast<Machine::Mode>(int(v)));
        break;
    case 1:
        if (!whole(v, 0, 11)) return false;
        m.setInstrument(int(v));
        break;
    case 2:
        if (!whole(v, 0, 5)) return false;
        m.setAutoFill(static_cast<Machine::AutoFill>(int(v)));
        break;
    case 3:
        if (!whole(v, 0, 2)) return false;
        m.setVariation(static_cast<Machine::Variation>(int(v)));
        break;
    case 4:
        if (!whole(v, 0, 3)) return false;
        m.setPrescale(int(v));
        break;
    case 12:
        if (v < 20 || v > 400) return false;
        e.bpm = v;
        break;
    default:
        if (!whole(v, 0, 1)) return false;
        const bool on = v != 0;
        switch (control) {
        case 5: m.setIfVariationB(on); break;
        case 6: e.running = on && e.power; m.setRun(e.running); break;
        case 7: e.panelFill = on; m.setFillIn(e.panelFill || e.footFill); break;
        case 8: m.setClearKey(on); break;
        case 9: m.setResetStart(on); break;
        case 10: e.external = on; break;
        case 11: e.clockLevel = on; break;
        case 13:
            if (index < 0 || index >= 16) return false;
            m.setStepKey(index, on);
            break;
        case 14:
            if (on == e.power) break;
            e.power = on;
            e.resetDigital();
            if (on) e.board.coldStart();
            break;
        case 15: // DP-2 START/STOP: closing the momentary contact clocks the run flip-flop.
            if (on && !e.footStart && e.power && !e.external) { e.running = !e.running; m.setRun(e.running); }
            e.footStart = on;
            break;
        case 16: e.footFill = on; m.setFillIn(e.panelFill || e.footFill); break;
        default: return false;
        }
    }
    return true;
}
} // namespace

EXPORT(dm808_alloc) void *dm808_alloc(uint32_t bytes) { return bytes ? std::malloc(bytes) : nullptr; }
EXPORT(dm808_free) void dm808_free(void *p) { std::free(p); }
EXPORT(dm808_create) Engine *dm808_create(int rate) {
    if (rate < 32000 || rate > 192000) return nullptr;
    try { return new Engine(rate); } catch (...) { return nullptr; }
}
EXPORT(dm808_destroy) void dm808_destroy(Engine *e) { delete e; }

EXPORT(dm808_rom) int dm808_rom(Engine *e, const uint8_t *data, int bytes) {
    if (!e || !data || bytes != 2048) return 0;
    try {
        if (!e->machine.setRom(data, size_t(bytes))) return 0;
        e->resetDigital();
        return 1;
    } catch (...) { return 0; }
}
EXPORT(dm808_event) int dm808_event(Engine *e, int op, int a, int b, double value) {
    if (!e || !std::isfinite(value)) return 0;
    try {
        switch (op) {
        case 0:
            if (a < 0 || a >= tr808::kVoices || (b != 0 && b != 1)) return 0;
            e->hit(a, b != 0);
            break;
        case 1:
            if (a < 0 || a >= int(std::size(knobs)) || value < 0 || value > 1) return 0;
            e->controls.*knobs[a] = value;
            e->board.setControls(e->controls);
            break;
        case 2:
            if (a < 0 || a >= int(std::size(switches)) || (b != 0 && b != 1)) return 0;
            e->controls.*switches[a] = b != 0;
            e->board.setControls(e->controls);
            break;
        case 3: return panel(*e, a, b, value) ? 1 : 0;
        case 4:
            if (e->rendered || !whole(value, 0, 1)) return 0;
            if (e->isHostRate != (value != 0)) {
                e->isHostRate = value != 0;
                e->board.prepare(e->rate, e->isHostRate);
            }
            break;
        default: return 0;
        }
        return 1;
    } catch (...) { return 0; }
}
EXPORT(dm808_pattern) int dm808_pattern(Engine *e, int slot, int variation, const uint16_t *masks,
                                        int first, int second, int prescale) {
    if (!e || !masks || slot < 0 || slot > 15 || variation < 0 || variation > 1 ||
        first < 1 || first > 16 || second < 0 || second > 16 || prescale < 0 || prescale > 3) return 0;
    if (std::any_of(masks, masks + first + second, [](uint16_t m) { return m >= 4096; })) return 0;
    try {
        e->machine.writePattern(slot, variation, {masks, masks + first},
                                {masks + first, masks + first + second}, prescale);
    } catch (...) { return 0; }
    return 1;
}
EXPORT(dm808_render) int dm808_render(Engine *e, int frames, float *out) {
    if (!e || frames < 0 || (frames && !out)) return -1;
    if (frames) e->rendered = true;
    for (int done = 0; done < frames;) {
        const int n = std::min(frames - done, kBlock);
        e->block(out + static_cast<size_t>(done) * 2, n);
        done += n;
    }
    return frames;
}
EXPORT(dm808_ram) int dm808_ram(Engine *e, uint8_t *data, int write) {
    if (!e || !data || (write != 0 && write != 1)) return 0;
    constexpr int n = Machine::kRamNibbles;
    if (write) {
        if (std::any_of(data, data + n, [](uint8_t v) { return v > 15; })) return 0;
        e->machine.setRam(data, n);
    } else std::memcpy(data, e->machine.ram().data(), n);
    return n;
}
EXPORT(dm808_led) float dm808_led(const Engine *e, int index) {
    if (!e || !e->power || index < 0 || index >= 20) return 0.f;
    if (index < 16) return e->machine.stepLed(index);
    return e->machine.led(static_cast<Machine::Led>(index - 16));
}
EXPORT(dm808_pulses) uint32_t dm808_pulses(const Engine *e) { return e ? e->machine.stepPulses() : 0; }
EXPORT(dm808_last_mask) uint32_t dm808_last_mask(const Engine *e) { return e ? e->triggerMask : 0; }
EXPORT(dm808_jack) int dm808_jack(Engine *e, int v) {
    if (!e || v < -1 || v >= tr808::kVoices) return 0;
    if (e->jack >= 0) e->board.setPlugged(static_cast<Voice>(e->jack), false);
    e->jack = v;
    if (v >= 0) e->board.setPlugged(static_cast<Voice>(v), true);
    return 1;
}

EXPORT(dm808_io_enable) int dm808_io_enable(Engine *e, int on) {
    if (!e || (on != 0 && on != 1)) return 0;
    e->rear.enable(on != 0);
    return 1;
}
EXPORT(dm808_io_read) int dm808_io_read(Engine *e, uint8_t *data, int capacity) {
    if (!e || capacity < 0 || (capacity && !data)) return -1;
    return e->rear.read(data, capacity);
}
EXPORT(dm808_io_lost) uint32_t dm808_io_lost(const Engine *e) {
    return e ? e->rear.dropped() : 0;
}
