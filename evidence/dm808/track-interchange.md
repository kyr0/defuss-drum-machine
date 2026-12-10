# 808 controller RAM interchange

On December 10, 2026, the NEC µPD650C-085 stock controller and the project's replacement produced **byte-identical 4096-nibble battery RAM images in 22 recording tests**. Each controller played the other's image through the final bar and looped to the selected starting track. CLEAR while stopped preserved a populated track's external RAM until recording. The input stock ROM had SHA-256 `3d8814f6cf9fb93c2196590d5dee84a2466454a46dd7c5b24a0e36c3469a3860`. The open replacement had SHA-256 `7b3a28c7d5b0d5b4ddac51d1869972c3f0e501504ab6fafd104b8dac61782a78`.

The test drove the physical panel and DIN input pins on the emulated board at a 48 kHz host sample clock, with a 10 ms high and 10 ms low DIN clock. Each rhythm contained one six-clock step with an identifiable instrument bit. Keys 3, 6 and 10 selected the rhythms in turn. Longer cases finished on key 8 to distinguish the final bar. The harness observed the external battery SRAM and the instrument data for the 1 ms following each PI2 rising edge. It loaded each controller strictly as an opaque 2048-byte input.

| Starting track | Recording lengths tested in measures |
| --- | --- |
| 1 | 1, 2, 3, 16, 17, 32, 63, 64, 65, 66, 129 |
| 2 | 1, 2, 3, 66 |
| 5 | 1, 2, 3 |
| 12 | 1, 2, 3, 66, including continuation onto track 1 |

**Observed layout on IC9**, using zero-based track `t` and bar `b` within the track. Add `0xc00` to the offsets below for the flattened nibble address in a 4096-byte RAM image.

| Value | Chip-3 offset and encoding |
| --- | --- |
| Rhythm number | `((b >> 4) << 8) \| ((4 + t) << 4) \| (b & 15)`. One nibble per bar. |
| Last recorded bar | Inclusive index, low nibble at `0x014 + t`, high nibble at `0x114 + t`. |
| Continuation | Prior track's high nibble is 8. Its low nibble was 0 in the freshly initialized fixtures. The following track carries the recording on. |

**Eight clocks per step.** Both controllers played a full 16-step second part when its length and scale nibbles were zero. Scale nibble 8 suppressed the second part with length nibble 0, 1 or 15. The harness also exercised two full 16-step parts and checked the wrap on step 33. These observations informed the host pattern writer's encoding of bit 3. Physical-switch timing, arbitrary third-party RAM images and other controller revisions lie outside this comparison.

## Reproduce

Build the optional black-box test with a C++17 compiler. Supply a local stock image in `DM808_ROM` and use the packaged free firmware as the second input.

```sh
mkdir -p build/native
c++ -O2 -std=c++17 -Ivendor/lemus808/core tests/compat808-tracks.cpp \
  vendor/lemus808/core/machine.cpp vendor/lemus808/core/ucom43.cpp \
  -o build/native/compat808-tracks
build/native/compat808-tracks "$DM808_ROM" engines/dm808-free.bin
```

[Comparison harness](../../tests/compat808-tracks.cpp) · [Replacement firmware](../../firmware/dm808/README.md)
