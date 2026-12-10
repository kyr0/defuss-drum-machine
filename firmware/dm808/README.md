# DM-808 sequencer firmware

The default 2,048-byte image runs on the emulated NEC µCOM-43. The assembler and controller program are independently written, AGPL-3.0-only. Neither the build nor the program uses a commercial ROM, disassembly, or SuperOS firmware. The external references describe the board interface, instruction encoding, and panel behavior.

- [Board wiring and pattern RAM format](https://github.com/lemus-dev/lemus/blob/295a68f5f30896d67d532f4cdf606d0aaae00189/machines/tr808/docs/firmware.md)
- [Panel behavior and manual references](https://github.com/lemus-dev/lemus/blob/295a68f5f30896d67d532f4cdf606d0aaae00189/machines/tr808/docs/sequencer.md)
- [µCOM-4 instruction definitions](https://github.com/mamedev/mame/blob/master/src/devices/cpu/ucom4/ucom4op.cpp)

## Build and verification

Run from the repository root with Python 3, Node, and a C++17 compiler.

```sh
python3 firmware/dm808/build.py
python3 firmware/dm808/build.py --check
python3 firmware/dm808/build.py --check --listing /tmp/dm808.lst
node --test tests/firmware808.test.mjs
```

The first command writes `engines/dm808-free.bin`. The check byte-compares the assembled image with that file. The optional listing gives symbol addresses, encoded instructions, and operands. Only Python's standard library is needed for assembly.

The CPU polls the physical panel matrix and DIN status, reads and writes external nibbles through the address and data buses, scans the LED columns, and presents the three voice nibbles on PD/PE/PF before pulsing PI2. The µCOM timer holds the data for 126 machine cycles, approximately 1 ms at 125 kHz. The renderer consumes those trigger pins.

## Panel operation

| Mode or control | Behavior |
| --- | --- |
| Pattern Clear | Select one of 16 rhythm keys and A or B, then press CLEAR. AB clears both. Length resets to 16 + 0 steps. |
| First / Second Part | Select a rhythm while stopped. Start, select a voice or accent, and press a step key to toggle it. Hold CLEAR with a step key to set the part length. CLEAR also latches the selected pre-scale. |
| TAP in write mode | Write the selected instrument into the nearest step of the selected part. The midpoint rounds forward to the resolution of the incoming 24 PPQN clock. |
| Manual Play | Keys 1–12 select a basic rhythm. A selection made during the first beat takes effect at beat two. Later selections take effect at the next bar. Keys 13–16 select a fill. |
| A / AB / B | Choose either variation or alternate each bar. The fill has a separately selected variation. |
| TAP in Manual Play | Arm an intro while stopped, or replace the next bar with a fill while running. Automatic fills support 2, 4, 8, 12, and 16 bars. |
| Compose | Select track 1–12 with the instrument selector, then CLEAR while stopped. START records one rhythm number per measure until STOP. Starting an existing composition allows overwriting an individual measure. Recording beyond 64 bars continues into the next track, with track 1 following track 12. |
| Play | Start from the chosen track. The final measure loops to that starting track. A rhythm key overrides one measure during playback. SW1b write protection preserves the recording. |

## Compatibility

**Verified** on the vendored board and CPU with `tests/firmware808-board.cpp`: all 12 trigger bits, the four prescales, multi-part playback, edited pattern RAM, variation, intros, automatic fills, TAP rounding, DIN transport, tempo above 300 BPM, track record/edit/loop/chain, write protection, and part/variation LED pins. The tests inject levels at panel inputs, clock the CPU, and inspect trigger edges, LEDs, and external RAM.

The replacement stores pattern steps on the three voice RAM chips. On chip 3 the first and second part lengths occupy addresses `0x000 + rhythm` and `0x100 + rhythm`, with 16 encoded as zero. The low three scale bits at `0x200 + rhythm` encode clocks per step modulo eight. Bit 3 disables the second part regardless of its stored length. For example, a 16-step second part at eight clocks per step uses zero in both fields. Setting the scale nibble to eight disables that part.

For zero-based track `t` and measure `b` within the track, the chip-3 rhythm address is `((b >> 4) << 8) | ((4 + t) << 4) | (b & 15)`. The inclusive last measure has a low nibble at `0x014 + t` and a high nibble at `0x114 + t`. A high nibble of eight and a low nibble of zero chains the next track after 64 bars. CLEAR arms recording internally. STOP commits the final length to battery RAM.

Across 22 independently recorded panel sequences, both firmware choices produced byte-identical 4,096-nibble battery RAM. Both replayed the other's recordings with matching endings and loops. Cases ranged from 1 to 129 bars and included track 12 wrapping to track 1. Six additional cases checked the eight-clock scale and the second-part enable bit. The optional comparison runs through panel inputs and requires a separately supplied original image. [Procedure and evidence](../../evidence/dm808/track-interchange.md)

**Unverified** on physical silicon. Cycle-identical switch scanning, LED duty cycles, and behavior under switch bounce have not been compared against an original unit. Button presses are edge-detected in the matrix scan and should span a full scan.
