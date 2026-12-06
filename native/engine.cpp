// SPDX-License-Identifier: AGPL-3.0-only
// One machine per Wasm instance. All run-time audio buffers belong to that instance.
#include "tr909/core/factory.h"
#include "tr909/core/voiceboard.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <memory>

#ifdef __wasm__
#define API(name) extern "C" __attribute__((export_name(#name)))
#else
#define API(name) extern "C"
#endif

namespace {
using namespace tr909;
constexpr int blockSize = 512;
enum Slot { Firmware, Hat, Crash, Ride, Factory, Battery, SlotCount };
constexpr int slotSize[SlotCount] = {8192, 32768, 32768, 32768, 8192, 8192};
std::array<std::array<uint8_t, 32768>, SlotCount> slots{};
std::array<uint8_t, 65536> midiBytes{};
std::array<float, blockSize> left{}, right{};

constexpr double Controls::*knobs[] = {
    &Controls::bdTune,  &Controls::bdLevel, &Controls::bdAttack, &Controls::bdDecay, &Controls::sdTune,
    &Controls::sdLevel, &Controls::sdTone,  &Controls::sdSnappy, &Controls::ltTune,  &Controls::ltLevel,
    &Controls::ltDecay, &Controls::mtTune,  &Controls::mtLevel,  &Controls::mtDecay, &Controls::htTune,
    &Controls::htLevel, &Controls::htDecay, &Controls::rsLevel,  &Controls::hcLevel, &Controls::hhLevel,
    &Controls::chDecay, &Controls::ohDecay, &Controls::crLevel,  &Controls::crTune,  &Controls::rdLevel,
    &Controls::rdTune,  &Controls::volume};
constexpr int dac[kVoices] = {1, 2, 3, 4, 5, 6, 6, 7, 8, 8};
constexpr int triggerBit[kVoices] = {1, 2, 3, 4, 5, 1, 6, 2, 4, 5};
constexpr int trigReg(int v) { return v < int(Voice::RS) ? 9 : 10; }

int noteVoice(int note) {
    switch (note) {
    case 35:
    case 36:
        return int(Voice::BD);
    case 38:
    case 40:
        return int(Voice::SD);
    case 41:
    case 43:
        return int(Voice::LT);
    case 45:
    case 47:
        return int(Voice::MT);
    case 48:
    case 50:
        return int(Voice::HT);
    case 37:
        return int(Voice::RS);
    case 39:
        return int(Voice::HC);
    case 42:
    case 44:
    case 46:
        return int(Voice::HH);
    case 49:
        return int(Voice::CR);
    case 51:
        return int(Voice::RD);
    default:
        return -1;
    }
}

struct Engine {
    Machine cpu;
    VoiceBoard board;
    Controls controls;
    int rate, phase = 0;
    bool sequencer, sleeping = false;
    std::array<int, kVoices> pulse{};
    int framesSinceSpare = 0;
    uint32_t changedWrites = 0;

    Engine(int sampleRate, unsigned flags, bool hostRateOnly) : rate(sampleRate), sequencer(flags & 1u) {
        auto slot = [flags](int i) -> const uint8_t * {
            return (flags & (1u << i)) ? slots[i].data() : nullptr;
        };
        board.setSampleRoms({slot(Hat), slot(Crash), slot(Ride)});
        board.setCalibration(unitCalibration());
        board.setControls(controls);
        board.prepare(rate, hostRateOnly);
        if (!sequencer)
            return;
        cpu.setRom(slot(Firmware), slotSize[Firmware]);
        if (slot(Battery)) {
            cpu.setRam(slot(Battery), slotSize[Battery]);
        } else if (slot(Factory)) {
            std::array<uint8_t, Machine::kRamSize> factory{};
            if (factoryRam(slot(Factory), slotSize[Factory], factory))
                cpu.setRam(factory.data(), factory.size());
        }
        cpu.powerOn();
        cpu.setTempoPot(0.33);
        cpu.setTotalAccentPot(0.5);
        // The shipping plug-in also advances the boot delay with its startup pulses muted.
        cpu.run(int(Machine::kStateHz));
        cpu.takeMidiOutTimed();
    }

    void noteOn(int note, int velocity) {
        const int v = noteVoice(note);
        if (v < 0 || !velocity)
            return;
        // Interpolation of the v4 MIDI accent values measured by the upstream voice-mode driver.
        static constexpr int analog[] = {2, 3, 4, 5, 6, 8, 10, 12, 14, 17, 21, 27, 33, 41, 49, 57, 63};
        static constexpr int sampled[] = {1, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 63};
        const int *law = v >= int(Voice::HH) ? sampled : analog;
        const int i = std::min(velocity / 8, 15);
        const double f = double(velocity - 8 * i) / (i == 15 ? 7 : 8);
        board.write(dac[v], uint8_t(2 * std::lround(law[i] + f * (law[i + 1] - law[i]))));
        const int reg = trigReg(v);
        if (v == int(Voice::HH))
            board.write(10, uint8_t((board.latch(10) & ~8u) | (note == 46 ? 0u : 8u)));
        board.write(reg, uint8_t(board.latch(reg) | (1u << triggerBit[v])));
        pulse[v] = std::max(1, int(std::lround(0.002 * rate)));
        sleeping = false;
    }

    void render(int n) {
        int done = 0;
        auto audioTo = [&](int end) {
            if (done == end)
                return;
#ifdef DEFUSS_PROFILE_CPU_ONLY
            // Measurement build only: run the same MIDI, firmware and latch stream, omit the voice circuits.
            std::fill(left.begin() + done, left.begin() + end, 0.f);
            std::fill(right.begin() + done, right.begin() + end, 0.f);
#else
            if (sleeping) {
                std::fill(left.begin() + done, left.begin() + end, 0.f);
                std::fill(right.begin() + done, right.begin() + end, 0.f);
            } else {
                board.render(left.data() + done, right.data() + done, end - done);
            }
#endif
            done = end;
        };
        if (sequencer) {
            // Fixed audio-frame timebase, independent of host render size. Batch circuit samples
            // between changed latch writes. Integer carry preserves exact CPU time at 44.1 kHz.
            for (int i = 0; i < n; ++i) {
                phase += int(Machine::kStateHz);
                cpu.run(phase / rate);
                phase %= rate;
                for (auto w : cpu.writes()) {
                    if (board.latch(w.reg) == w.value)
                        continue;
                    audioTo(i);
                    board.write(w.reg, w.value);
                    ++changedWrites;
                    sleeping = false;
                }
            }
            cpu.takeMidiOutTimed(); // This instrument exposes audio and the input port.
        } else {
            for (int at = 0; at < n;) {
                int count = n - at;
                for (int remaining : pulse)
                    if (remaining > 0)
                        count = std::min(count, remaining);
                at += count;
                for (int v = 0; v < kVoices; ++v) {
                    if (pulse[v] == 0)
                        continue;
                    pulse[v] -= count;
                    if (pulse[v] == 0) {
                        audioTo(at);
                        const int reg = trigReg(v);
                        board.write(reg, uint8_t(board.latch(reg) & ~(1u << triggerBit[v])));
                    }
                }
            }
        }
        audioTo(n);
        framesSinceSpare += n;
        if (framesSinceSpare >= 64) {
            board.spare(framesSinceSpare / 64);
            framesSinceSpare %= 64;
        }
        sleeping = board.asleep();
    }
};
std::unique_ptr<Engine> engine;
} // namespace

API(dm_slot) uint8_t *dm_slot(int i) { return i >= 0 && i < SlotCount ? slots[i].data() : nullptr; }
API(dm_midi_buffer) uint8_t *dm_midi_buffer() { return midiBytes.data(); }
API(dm_left) float *dm_left() { return left.data(); }
API(dm_right) float *dm_right() { return right.data(); }
API(dm_block_size) int dm_block_size() { return blockSize; }
API(dm_open) int dm_open(int rate, unsigned flags, int hostRateOnly) {
    if (engine || rate < 32000 || rate > 192000 || (hostRateOnly != 0 && hostRateOnly != 1) ||
        flags >= (1u << SlotCount))
        return 0;
    if ((flags & (1u << Factory)) && !(flags & 1))
        return 0;
    engine = std::make_unique<Engine>(rate, flags, hostRateOnly != 0);
    return 1;
}
API(dm_midi) void dm_midi(int n) {
    if (!engine || n <= 0 || size_t(n) > midiBytes.size())
        return;
    if (engine->sequencer)
        engine->cpu.midiIn(midiBytes.data(), size_t(n));
    else if (n == 3 && (midiBytes[0] & 0xf0) == 0x90 && midiBytes[1] < 128 && midiBytes[2] < 128)
        engine->noteOn(midiBytes[1], midiBytes[2]);
}
API(dm_knob) void dm_knob(int k, double v) {
    if (!engine || !std::isfinite(v) || v < 0 || v > 1 || k < 0)
        return;
    constexpr int count = int(sizeof(knobs) / sizeof(*knobs));
    if (k < count) {
        engine->controls.*knobs[k] = v;
        engine->board.setControls(engine->controls);
        engine->sleeping = false;
    } else if (k == count)
        engine->cpu.setTempoPot(v);
    else if (k == count + 1)
        engine->cpu.setTotalAccentPot(v);
}
API(dm_key) void dm_key(int key, int down) {
    if (engine && engine->sequencer && key >= 0 && key < int(Machine::Key::Count))
        engine->cpu.setKey(Machine::Key(key), down != 0);
}
API(dm_digit) int dm_digit(int i) { return engine && engine->sequencer ? engine->cpu.digit(i) : 15; }
API(dm_led) float dm_led(int i) {
    return engine && engine->sequencer && i >= 0 && i < 40 ? engine->cpu.ledLevel(Machine::Led(i)) : 0;
}
API(dm_writes) uint32_t dm_writes() { return engine ? engine->changedWrites : 0; }
API(dm_ram) const uint8_t *dm_ram() {
    return engine && engine->sequencer ? engine->cpu.ram().data() : nullptr;
}
API(dm_render) int dm_render(int n) {
    if (!engine || n < 0 || n > blockSize)
        return 0;
    if (n)
        engine->render(n);
    return n;
}
API(dm_close) void dm_close() { engine.reset(); }
