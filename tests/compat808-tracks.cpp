// SPDX-License-Identifier: AGPL-3.0-only
// Optional black-box comparison. Only the two input ROMs, the panel pins,
// external SRAM and the trigger bus participate. No ROM contents are printed.
#include "machine.h"

#include <algorithm>
#include <array>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <iterator>
#include <stdexcept>
#include <string>
#include <vector>

using tr808::Machine;
using Ram = std::array<uint8_t, Machine::kRamNibbles>;
using Rom = std::vector<uint8_t>;
using Masks = std::vector<uint16_t>;

static void require(bool condition, const char *why) {
    if (!condition) throw std::runtime_error(why);
}

static Rom loadRom(const char *file) {
    std::ifstream stream(file, std::ios::binary);
    Rom bytes{std::istreambuf_iterator<char>(stream), {}};
    require(bytes.size() == 2048, "Supply two 2048-byte controller ROMs.");
    return bytes;
}

class Panel {
public:
    Machine board;
    Masks hits;

    Panel(const Rom &rom, const Ram &ram) {
        require(board.setRom(rom.data(), rom.size()), "controller load");
        board.setRam(ram.data(), ram.size());
        board.setMode(Machine::Mode::ManualPlay);
        board.powerOn();
        wait(300);
    }

    void clock(int ticks) {
        for (int i = 0; i < ticks; ++i) {
            board.setClock(true); wait(10);
            board.setClock(false); wait(10);
        }
    }

    void key(int index) {
        board.setStepKey(index, true); wait(120);
        board.setStepKey(index, false); wait(90);
    }

    void clear() {
        board.setClearKey(true); wait(120);
        board.setClearKey(false); wait(100);
    }

    void mode(Machine::Mode setting, int track) {
        board.setInstrument(track);
        board.setMode(setting);
        wait(180);
    }

    void run() { board.setRun(true); wait(40); }
    void stop() { board.setRun(false); wait(100); }

private:
    int gateFrames = 0;

    void wait(int milliseconds) {
        for (int i = 0; i < 48 * milliseconds; ++i) {
            const unsigned before = board.stepPulses();
            board.tick(48000);
            if (before != board.stepPulses()) {
                hits.push_back(0);
                gateFrames = 48;
            }
            if (gateFrames > 0) {
                hits.back() |= board.instrumentData();
                --gateFrames;
            }
        }
    }
};

static Ram patterns() {
    Machine image;
    for (int i = 0; i < 12; ++i)
        image.writePattern(i, 0, {uint16_t(1u << i)}, 2); // one step per bar, six clocks per step
    return image.ram();
}

static Ram compose(const Rom &controller, const Ram &source, int track, const std::vector<int> &rhythms) {
    Panel rig(controller, source);
    rig.mode(Machine::Mode::Compose, track);
    rig.clear();
    require(rig.board.ram() == source, "CLEAR changed external RAM before recording");
    rig.key(rhythms[0]);
    rig.run();
    rig.clock(1);
    for (size_t i = 1; i < rhythms.size(); ++i) {
        rig.key(rhythms[i]);
        rig.clock(6);
    }
    rig.stop();
    Masks expected;
    for (int rhythm : rhythms) expected.push_back(uint16_t(1u << rhythm));
    require(rig.hits == expected, "trigger order while recording");
    return rig.board.ram();
}

static void play(const Rom &controller, const Ram &source, int track, const std::vector<int> &rhythms) {
    Panel rig(controller, source);
    rig.mode(Machine::Mode::Play, track);
    const int measures = std::max(8, int(rhythms.size()) + 3);
    rig.run();
    rig.clock(1 + 6 * (measures - 1));
    rig.stop();
    require(rig.hits.size() == size_t(measures), "unexpected number of playback triggers");
    for (int i = 0; i < measures; ++i)
        require(rig.hits[i] == uint16_t(1u << rhythms[i % rhythms.size()]), "track selection, loop or end mismatch");
    require(rig.board.ram() == source, "PLAY modified external RAM");
}

static void verifyTrack(const Rom &stock, const Rom &replacement, const Ram &base, int track, int length) {
    static constexpr int choices[] = {2, 5, 9}; // basic rhythms 3, 6, 10
    std::vector<int> rhythms(length);
    for (int i = 0; i < length; ++i) rhythms[i] = choices[i % 3];
    // Ensure an incorrect start/loop point cannot alias a periodic sequence at the end.
    if (length > 3) rhythms.back() = 7;

    const Ram original = compose(stock, base, track, rhythms);
    const Ram reimplementation = compose(replacement, base, track, rhythms);
    require(original == reimplementation, "4096-nibble battery RAM images differ");
    for (int i = 0; i < length; ++i) {
        const int t = (track + i / 64) % 12, bar = i % 64;
        const int address = 0xc00 | ((bar >> 4) << 8) | ((4 + t) << 4) | (bar & 15);
        require(original[address] == rhythms[i], "physical rhythm address");
    }
    for (int start = 0; start < length; start += 64) {
        const int t = (track + start / 64) % 12;
        const bool more = length - start > 64;
        const int last = length - start - 1;
        require(original[0xc14 + t] == (more ? 0 : (last & 15)), "last-bar low nibble");
        require(original[0xd14 + t] == (more ? 8 : (last >> 4)), "last-bar high nibble or continuation");
    }
    play(stock, reimplementation, track, rhythms);
    play(replacement, original, track, rhythms);
    Panel previous(stock, original);
    previous.mode(Machine::Mode::Compose, track);
    previous.clear();
    require(previous.board.ram() == original, "CLEAR of a populated stock track modified battery RAM");
    std::cout << "Track " << track + 1 << ", " << length << " bars: identical RAM and bidirectional playback\n";
}

static void verifyPartFlag(const Rom &rom) {
    Machine image;
    image.writePattern(0, 0, {1}, Masks(16, 2), 0);
    for (int len : {0, 1, 15}) {
        for (int flag : {0, 8}) {
            auto ram = image.ram();
            ram[0xd00] = uint8_t(len);
            ram[0xe00] = uint8_t(flag);
            Panel rig(rom, ram);
            rig.run(); rig.clock(1 + 8 * 18); rig.stop();
            require(rig.hits.size() == 19, "eight-clock prescale");
            const int bar = flag ? 1 : 1 + (len ? len : 16);
            for (size_t i = 0; i < rig.hits.size(); ++i)
                require(rig.hits[i] == (i % bar == 0 ? 1 : 2), "second part length or flag");
        }
    }
    image.writePattern(0, 0, Masks(16, 1), Masks(16, 2), 0);
    for (int flag : {0, 8}) {
        auto ram = image.ram();
        ram[0xe00] = uint8_t(flag);
        Panel rig(rom, ram);
        rig.run(); rig.clock(1 + 8 * 32); rig.stop();
        require(rig.hits.size() == 33, "32-step sequence clock");
        for (size_t i = 0; i < rig.hits.size(); ++i)
            require(rig.hits[i] == (!flag && i >= 16 && i < 32 ? 2 : 1), "32-step sequence or no second part");
    }
}

int main(int argc, char **argv) {
    if (argc != 3) {
        std::cerr << "usage: compat808-tracks STOCK_ROM REPLACEMENT_ROM\n";
        return 2;
    }
    try {
        const Rom stock = loadRom(argv[1]), replacement = loadRom(argv[2]);
        const Ram base = patterns();
        for (int track : {0, 1, 4, 11})
            for (int length : {1, 2, 3}) verifyTrack(stock, replacement, base, track, length);
        for (int length : {16, 17, 32, 63, 64, 65, 66, 129}) verifyTrack(stock, replacement, base, 0, length);
        for (int track : {1, 11}) verifyTrack(stock, replacement, base, track, 66);
        verifyPartFlag(stock);
        verifyPartFlag(replacement);
        std::cout << "Eight-clock prescale and second-part flag match for all eight RAM fixtures\n";
    } catch (const std::exception &error) {
        std::cerr << error.what() << "\n";
        return 1;
    }
}
