// Independent native fixture: drive IC2 and IC1 directly, bypassing the port's MIDI mapping and scheduler.
#include "tr909/core/voiceboard.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>

int main(int argc, char **argv) {
    if (argc != 2)
        return 2;
    const int rate = std::atoi(argv[1]);
    tr909::VoiceBoard board;
    board.setCalibration(tr909::unitCalibration());
    board.prepare(rate);
    board.write(1, 21 << 1); // BD accent code for MIDI velocity 80, on D1–D6
    board.write(9, 1 << 1);  // IC1 BD trigger high
    const int pulse = int(std::lround(0.002 * rate));
    std::array<float, 512> l, r;
    for (int at = 0; at < rate / 4;) {
        if (at == pulse)
            board.write(9, 0);
        const int count = std::min({512, rate / 4 - at, at < pulse ? pulse - at : 512});
        board.render(l.data(), r.data(), count);
        if (std::fwrite(l.data(), sizeof(float), count, stdout) != size_t(count))
            return 1;
        at += count;
    }
    return 0;
}
