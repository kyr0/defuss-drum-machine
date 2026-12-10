// SPDX-License-Identifier: AGPL-3.0-only
#pragma once

#include <algorithm>
#include <array>
#include <cstdint>
#include <limits>

#include "voiceboard.h"

namespace dm808 {
// Logical pin levels at the output sample clock. The owner's manual, p. 22,
// specifies nominal +15 V, 20 ms pulses from CB, CP/MA and accent. Capture
// reports their gates; it does not simulate output impedance or voltage.
class RearIO {
public:
    explicit RearIO(int sampleRate) : pulseFrames((sampleRate + 25) / 50) {}

    void resetTriggers() { until.fill(0); }

    void trigger(std::uint64_t frame, std::uint16_t voices) {
        constexpr std::array<std::uint16_t, 3> select{tr808::kBitCB, tr808::kBitCP, tr808::kBitAC};
        for (unsigned pin = 0; pin < select.size(); ++pin)
            if (voices & select[pin]) until[pin] = frame + pulseFrames;
    }

    void enable(bool on) {
        if (enabled == on) return;
        enabled = on;
        head = count = last = 0;
    }

    void sample(std::uint64_t frame, bool run, bool clock) {
        if (!enabled) return;
        std::uint32_t mask = (run ? 8u : 0u) | (clock ? 16u : 0u);
        for (unsigned pin = 0; pin < until.size(); ++pin)
            if (frame < until[pin]) mask |= 1u << pin;
        if (mask == last) return;
        last = mask;
        if (count == capacity) {
            head = (head + 1) % capacity;
            --count;
            if (lost != std::numeric_limits<std::uint32_t>::max()) ++lost;
        }
        queue[(head + count++) % capacity] = {std::uint32_t(frame), std::uint32_t(frame >> 32), mask};
    }

    int read(std::uint8_t *bytes, int maxEvents) {
        const unsigned n = std::min(count, unsigned(maxEvents));
        for (unsigned i = 0; i < n; ++i) {
            for (std::uint32_t word : queue[head]) {
                for (unsigned shift = 0; shift < 32; shift += 8)
                    *bytes++ = std::uint8_t(word >> shift);
            }
            head = (head + 1) % capacity;
        }
        count -= n;
        return int(n);
    }

    std::uint32_t dropped() const { return lost; }

private:
    static constexpr unsigned capacity = 1024;
    const unsigned pulseFrames;
    std::array<std::uint64_t, 3> until{};
    std::array<std::array<std::uint32_t, 3>, capacity> queue{};
    unsigned head = 0, count = 0;
    std::uint32_t last = 0, lost = 0;
    bool enabled = false;
};
} // namespace dm808
