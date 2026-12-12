# defuss drum machines

DM-808 and DM-909 run in WebAssembly in browsers, Node and Bun. The 808 boots a bundled, independently written 2,048-byte sequencer ROM on its emulated NEC controller. It drives eleven analog voice channels with sixteen instrument sounds. The 909 emulates seven analog voices and its digital percussion path, supports an optional original controller ROM and includes calibrated microphone tap input. The public offline and live imports serve both machines.

| Import | Entry point | Output |
| --- | --- | --- |
| `defuss-drum-machine/offline` | `Offline808.open({sampleRate, ...})` | Interleaved stereo Float32 PCM from the master or an individual jack |
| `defuss-drum-machine/live` | `Live808.open({context, ...})` | A stereo AudioWorklet output from the same 808 board |
| `defuss-drum-machine/offline` | `OfflineDrumMachine.open({sampleRate, ...})` | Stereo Float32 PCM, pulled in frames |
| `defuss-drum-machine/live` | `LiveDrumMachine.open({context, ...})` | Stereo `AudioWorkletNode`, rendered ahead by a dedicated worker |
| `defuss-drum-machine/tapping` | `TapMicrophone.open({context})` or `detectTaps(pcm, profile)` | Sample-timestamped taps, pulse alternatives, and quantized MIDI kicks |

## Play it in the browser

The docs site serves both panels: the 909 at its root, the 808 at `/dm808/` (or follow **DM-808**). GitHub Pages publishes it from `make docs` on every push to `main`. In a Git checkout, `make start` compiles the TSX views and serves the site on port 4909. [808 firmware, API and audio measurements](./DM808.md)

### DM-909 panel

`make start` builds the site in `docs/` and serves it at <http://127.0.0.1:4909/>. `make stop` ends it. The site is a hardware-style panel that loads the package the way any consumer does:

- **Panel.** Every voice has its knobs, 36 sound presets set them, and 176 pattern presets fill the grid. The sound presets are grouped by the same 18 styles as the patterns, so each pattern has a kit of its style. Choosing a pattern of another style also chooses that style's first sound preset. If you changed a knob since choosing the sound preset, a dialog asks first: **Keep my sound** keeps it for the next patterns too, until you choose a sound preset. Pick an instrument, set its 16 steps on the step keys, or edit every instrument at once in **Full Pattern**. **Start** turns into **Pause** while the pattern plays. After a pause it splits in two: a restart key plays from step 1, a play key resumes after the last step heard. The Space key pauses and resumes from anywhere on the page except a text field.
- **Your presets.** Once a knob differs from the chosen sound preset, the save key beside the preset chooser asks for a name and stores the knob settings. Once the steps or the tempo differ from the chosen pattern, **Save** in the transport does the same for the pattern. Saved presets stay in this browser and head their lists under **User presets**; saving under an existing user preset's name replaces it.
- **Your samples.** Drop a WAV file on an instrument key or pad, and that instrument plays the file instead of its circuit or recording: in the sequencer, from pads, keys and MIDI, and in the exported bar. It plays at the file's own level, scaled by the voice's Level knob and the master volume. The file stays in this browser (IndexedDB); the list under **Sound and export** brings the factory sound back.
- **Hi-hats and cymbals.** They need the original sample ROMs, which the project cannot ship. Until you load them, the site plays a 1995 recording of a real 909 in their place. **Load ROMs or ZIP** runs loaded ROMs through the emulated DAC; they stay on your device.
- **Latency.** The line under the display shows the signal chain delay: the render-ahead ring plus the browser's output buffers. The **Latency** setting sizes that ring and starts at 1,024 frames, where the delay measured 34.1 ms in Chromium on the test machine. If the engine falls behind, the site moves it to the next larger size and remembers it.
- **Export bar as WAV** renders the current bar plus a 1.5-second tail at 48 kHz in a worker.
- **MIDI in** plays the instruments from drum pads or a DAW's drum track with the General MIDI drum map on any channel: 35/36 bass drum, 37 rim shot, 38/40 snare, 39 clap, 41/43, 45/47 and 48/50 the low, mid and high tom, 42/44 closed hat, 46 open hat, 49 crash, 51 ride. Velocity sets the accent level, and while Record records, the notes are written to their steps like any other input. The first click asks the browser for MIDI access and starts the audio; once access is granted, the page reconnects on later visits by itself. The 808 panel has the same control.

### Record

**Record** opens a dialog for the selected instrument. It asks for microphone and MIDI permission and sets up each input in place:

| Input | Setup | What plays what |
| --- | --- | --- |
| Keyboard | Open it and try the keys | The middle letter row, in the panel's instrument order from the bass drum to the ride. Keys are matched by position, so every layout works, and the dialog shows your layout's characters where the browser reports them. |
| MIDI keyboard layout (optional; without it MIDI notes follow the General MIDI drum map) | Press the lowest key of your keyboard; **Recalibrate** asks again | For this session, the lowest white key plays the bass drum. The white keys above play snare, closed hat, open hat, clap, rim shot, low, mid and high tom, crash and ride, and the order repeats up the keyboard. Black keys play the selected instrument. The dialog draws the mapping on a keyboard and remembers the lowest key. |
| Tap-to-program | Stay quiet during the room measurement's 2.4-second countdown, then tap eight single taps; learning waits for each one. **Recalibrate** forgets the calibration and measures the room again | While recording, each tap on your desk is added to the selected instrument. The calibration is remembered for that microphone. Use headphones, so the microphone hears only your taps. |

Inputs are not exclusive. Every input you set up stays on after the dialog closes, and keys and MIDI notes play their instrument at any time. **Start recording** plays the pattern, and while it plays, every hit from any input is added to the step it was played on. Steps already set stay set, so takes add up. Press **Record** again to stop recording; **Clear** empties the selected instrument.

## Repository demo

The repository also has a smaller demo that runs without an install or a compiler. From the extracted project directory, run it with Node 24:

```sh
node scripts/serve.mjs
```

Open [the demo](http://127.0.0.1:4173/demo/). Click an instrument to audition it, edit its 16 steps, or play the pattern. **Export WAV** renders the edited bar plus a 1.5-second tail at 48 kHz in a separate worker. Seven analog voices work immediately. The hi-hats, crash and ride play only once you load their sample ROMs: open and closed hi-hats share one, and crash and ride each use their own. **Load ROMs or ZIP** recognizes images by their contents and accepts individual raw files or a ZIP containing them. Loading v4 routes the step grid's MIDI notes through the emulated serial input, and the panel API also reaches the original factory sequencer.

**Tap a kick pattern** composes a whole bar from a take. **Try recorded example** analyzes a four-count and a syncopated kick pattern without microphone permission. To record your desk, enable the microphone, measure the room for 2.4 seconds, then tap once per cue at several strengths. The default workflow uses four quarter-note count-in taps and starts bar one on the following beat. Free capture offers tempo alternatives and lets you mark a downbeat. **Use bar on kick row** copies the selected bar and its tempo to the sequencer, and **Save take JSON** keeps raw times, velocity and off-grid events. [Algorithm, evidence, calibration API and benchmarks](./TAPPING.md)

## Offline rendering

```js
import { OfflineDrumMachine, NOTES } from "defuss-drum-machine/offline";

const drums = await OfflineDrumMachine.open({ sampleRate: 48000 });
try {
  drums.schedule([
    { frame: 0, bytes: Uint8Array.of(0x99, NOTES.kick, 112) },
    { frame: 12000, bytes: Uint8Array.of(0x99, NOTES.snare, 90) },
    { frame: 18000, knob: "bdDecay", value: 0.8 },
    { frame: 24000, bytes: Uint8Array.of(0x99, NOTES.kick, 98) },
  ]);
  const { left, right } = drums.render(48000);
  console.log(left.length, right.length, drums.variant);
} finally {
  drums.close();
}
```

`render(n)` advances the session by exactly `n` output frames. `renderInto(left, right, n)` writes into caller-owned planar buffers. Sessions preserve oscillator, filter, firmware, event and sample-counter state across calls. `initialEvents` schedules a score before musical frame zero. Events at the same frame retain submission order. A late event executes on the next unrendered frame and increments `lateEvents`.

The supported integer output-rate range is 32,000–192,000 Hz. The full-kit native comparison covers 44,100 and 48,000 Hz. At 80 kHz and up, both `oversampling` settings use the host rate.

## Live rendering

Call this function from a user gesture and retain the returned session to stop playback.

```js
import { LiveDrumMachine, NOTES } from "defuss-drum-machine/live";

async function startDrums() {
  const context = new AudioContext({ latencyHint: "interactive" });
  await context.resume();
  const drums = await LiveDrumMachine.open({
    context,
    latencyFrames: 4096,
    initialEvents: [{ frame: 0, bytes: Uint8Array.of(0x99, NOTES.kick, 108) }],
  });
  drums.output.connect(context.destination);
  await drums.send(Uint8Array.of(0x99, NOTES.clap, 96));
  return { context, drums };
}
```

`send(bytes)` targets the next frame the worker can still render. For a score, use `initialEvents` or `schedule([{frame, ...}])` far enough ahead of `stats().renderedFrames`. Frame numbers start at the session's musical epoch. `clear()` removes queued events. PCM already in the output ring will play. `close()` disconnects the node and terminates the renderer. The caller owns the AudioContext and can reuse or close it.

`latencyFrames` is the render-ahead capacity, a power of two from 512 to 65,536. At 48 kHz, 2,048 frames are 42.7 ms and the default 4,096 frames are 85.3 ms. Device and browser output latency are additional. Use `stats()` to observe played, rendered, buffered, missing and late frames/events. When the ring runs dry the worklet fills the gap with zeroes, records it, and resumes at the next musical frame.

Deploy the demo or the package assets under HTTPS or localhost. Set both headers on the page and serve its module workers and Wasm from an origin allowed by the embedding policy.

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Serve `.wasm` as `application/wasm` for streaming compilation. The directory layout keeps `dist/` adjacent to `engines/`. For a bundler that copies assets, preserve the worker and worklet module URLs in `dist/` or rewrite them with the bundler. `assetBase` can point to an absolute Wasm directory URL ending in a slash. Plain offline rendering also works outside a cross-origin-isolated page.

## Firmware and sample inputs

Pass raw image bytes in the `roms` option, keyed by slot. Both renderers use the same loader. The stock validator checks exact byte length and SHA-1 against the image catalog. `identifyRom(bytes)` returns the slot of a recognized image. The source and release contain no original ROM data.

| Slot | Hardware image | Bytes | Effect |
| --- | --- | ---: | --- |
| `firmware` | `tr909_v4.ic609` | 8,192 | Boots v4 on the NEC CPU and enables panel, sequencer and serial MIDI |
| `factory` | `tr909_v1.ic609` | 8,192 | Runs v1's factory loader to initialize battery RAM for v4 |
| `hihat` | `hn61256p__c43.ic69` | 32,768 | Open and closed hats share IC69 |
| `crash` | `hn61256p__c42.ic62` | 32,768 | Crash sample data |
| `ride` | `hn61256p__c44.ic54` | 32,768 | Ride sample data |

Each sample ROM feeds the emulated address counter, DAC and analog signal path. For a custom EPROM image in the hardware's byte layout, pass it in its specific sample slot with `allowCustomSampleRoms: true`. Program ROM identification stays strict. Conversion from an audio file to an EPROM layout is outside this API.

Both renderers accept `{frame, knob, value}` for normalized physical controls and `{frame, key, down}` for the firmware switch matrix. Enumerations are exported as `KNOBS`, `PANEL_KEYS`, and `NOTES`. The tempo and total-accent pots feed the firmware ADC. Without the firmware ROM (voice mode), a complete MIDI note-on packet on any channel drives the voice board directly with the General MIDI drum map exported as `GM909` (note number to instrument), and its velocity sets the accent level. With v4, the CPU receives the submitted MIDI bytes over its 31.25 kbit/s emulated serial line. The hardware's reception and scan latency remain audible. The board powers up to its operating point and the CPU's one-second warm start completes before musical frame zero.

```js
import { readFile } from "node:fs/promises";
import { OfflineDrumMachine } from "defuss-drum-machine/offline";

const roms = {
  firmware: await readFile("./tr909_v4.ic609"),
  factory: await readFile("./tr909_v1.ic609"),
};
const machine = await OfflineDrumMachine.open({ sampleRate: 48000, roms });
try {
  machine.schedule([
    { frame: 0, key: "track1", down: true },
    { frame: 4800, key: "track1", down: false },
    { frame: 14400, key: "start", down: true },
    { frame: 19200, key: "start", down: false },
  ]);
  machine.render(96000);
  console.log(machine.panel().digits, machine.saveRam().byteLength);
} finally {
  machine.close();
}
```

`saveRam()` returns an owned 8 KiB copy. Pass that copy as `ram` on a later open to restore pattern/track memory. It takes precedence over factory initialization. Live panel reads and RAM reads return promises. The audio interface exposes the master L/R mix. Individual MULTI OUT jacks, MIDI OUT, tape and cartridge I/O have no host binding.

## defuss-audio-processors producers

`defuss-drum-machine/dap` describes both machines as [defuss-audio-processors](https://github.com/kyr0/defuss-audio-processors) producers: `dm909Spec` and `dm808Spec`, each with its own Wasm build (`engines/dm909-dap.wasm`, `engines/dm808-dap.wasm`). That host's `defineProcessor` turns a spec into a processor that renders offline and plays live. defuss-audio-processors is an optional peer (0.2.1 or later, below 1): install it beside this package to use the entry. The entry itself imports nothing of it, so the host's one copy runs it.

```js
import { defineProcessor } from "defuss-audio-processors";
import { dm909Spec } from "defuss-drum-machine/dap";

const dm909 = defineProcessor(dm909Spec);
const [left, right] = await dm909.render({ sampleRate: 48000, frames: 24000, events: [{ frame: 0, param: "kick", value: 127 }] });
```

| Parameters | Values |
| --- | --- |
| One trigger per instrument (`kick`, `snare` and the rest on the 909; `bd`, `sd` and the rest on the 808) | A MIDI velocity: 1 to 127 strikes the instrument at its frame, 0 does nothing |
| The 808's selector switches `lc`, `mc`, `hc`, `cl`, `ma` | 0 or 1: the toms, rim shot and clap play congas, claves and maracas |
| The voice board's knobs | 0 to 1, starting at the hardware's settings |

Each spec's `midi` maps a General MIDI drum note-on (any channel) to its trigger, as the machines' own MIDI modes do (`GM909`, `GM808`); an 808 conga, clave or maracas note sets its selector first. The 808 accents a hit from velocity 101 up. `defuss-drum-machine/dap/ui` gives each machine's face for a host view as markup (`figures909`, `figures808`): its voice strips with their knobs, and pads that strike the instruments. Its styles are `defuss-drum-machine/dap/ui.css`.

These builds carry no firmware: the host sequences them, and the board plays what its triggers strike. The 909 plays its hi-hats and cymbals only from the original sample ROMs, which these builds do not load, so those four instruments stay silent; its seven analog voices sound. VERIFIED: `tests/dap.test.mjs` renders both through defuss-audio-processors 0.2.1, checks that neither module imports anything and that neither grows its memory while it plays and resets, and checks the MIDI maps; `tests/dap-ui.test.mjs` finds one control per parameter on each face; the packed consumer plays a General MIDI kick on both.

## Wasm execution modes

| `variant` | Execution |
| --- | --- |
| `"scalar"` | Scalar, single-thread reference |
| `"simd"` | One thread with Wasm SIMD128 double-precision circuit kernels |
| `"parallel"` | SIMD128, two persistent voice workers and the producer sharing one Wasm memory |
| `"auto"` | Selects parallel mode in eligible workers and Node with at least 3 reported hardware threads, otherwise SIMD128 when available, then scalar |

Parallel mode divides the independent voice groups among three threads. The producer waits for the current batch before the serial jack-board mix, latch changes or the next render block. The AudioWorklet only drains the stereo ring. Each open session owns a separate machine and memory. Explicit parallel mode requires Node or a cross-origin-isolated browser **worker**. Browser-main-thread offline rendering selects a single-threaded module.

All three DM-909 release modules use Clang `-O3`, full LTO, Binaryen `wasm-opt -O3` and explicit floating-point contraction control. The SIMD solver uses `f64x2` matrix operations and bounds checks. `oversampling: "reference"` uses the upstream 2× circuit rate below 80 kHz and 1× from 80 kHz up. `oversampling: "1x"` explicitly trades some analog-model fidelity for lower CPU cost. Both DM-909 exports default to reference quality.

The CPU uses the upstream uPD7810 interpreter compiled to Wasm. Circuit calculations and sample playback run directly as compiled C++. The performance measurements and the guest-JIT decision are in [VERIFICATION.md](./VERIFICATION.md).

## Build and verify

To consume the package directly, install the extracted directory as a local package. For development, the Makefile is the interface, and `make` lists every verb. It needs Node 24 to run the code, bun 1.4.3 to install packages (pinned by `packageManager` and `bun.lock`) and Python 3. `make e2e` also needs uv, which fetches the pinned Python Playwright. Optional settings go in a gitignored `.env`; `.env.example` lists them.

| Verb | What it does |
| --- | --- |
| `make setup` | Installs the locked dependencies with `bun install --frozen-lockfile` |
| `make build` | Compiles `src/` to `dist/` with the locked TypeScript |
| `make test` | Runs the Node test suite against `dist/` |
| `make lint` | Type-checks `src/` and syntax-checks every own JavaScript module and Python script |
| `make coverage` | Reports line coverage of `dist/` under the test suite |
| `make e2e` | Packs the tarball with `bun pm pack`, installs it into a clean consumer with `bun add`, renders every engine, then drives the demo and the docs site in Chromium |
| `make verify` | Runs lint, test, coverage and e2e |
| `make start`, `make stop` | Serve the docs site on port 4909 in the background (`PORT` overrides); `make status` and `make log` report on it |
| `make toolchain` | Downloads WASI SDK 34.0 and Binaryen 134 (release `version_134.a`) into `.cache/toolchain/` and checks each archive against its pinned SHA-256 |
| `make wasm` | Rebuilds `engines/*.wasm` with that toolchain, which it fetches first; `WASI_SDK_PATH` and `WASM_OPT` select another copy |
| `make native` | Builds the native C++ library and compares its output with the Wasm engines |
| `make vendor` | Re-creates `vendor/lemus/` from the pinned upstream commit and `vendor/lemus-port.patch`; `CHECK=1` only compares |
| `make bench`, `make metrics` | Time each engine variant; print the size and SHA-256 of each shipped engine |

The package scripts run the same steps with bun: `bun run build`, `bun run test`, `bun run build:wasm` and `bun run bench`.

For the hardware-ROM test suite, point `DM909_ROM_DIR` at a directory containing the five files listed above. Without it, the public tests use generated replacement sample ROMs, and explicitly skip the original-firmware test. The browser test requires Python Playwright, a local Chromium executable or Playwright's default Chromium installation.

```sh
python3 tests/browser.py
node demo/render.mjs preview.wav
```

The browser test serves the project on an ephemeral loopback port, captures both live channels in a real AudioWorklet, compares them with offline PCM, edits the demo grid and checks a downloaded WAV. Optional environment variables are `CHROME_PATH`, `LATENCY_FRAMES` and `OVERSAMPLING`. `node demo/render.mjs` renders four programmed bars at 138 BPM plus their decay tail.

## Source and licenses

The 909 engine ports Lemus `ro-drums-909` 0.2.12 and its MAME-derived CPU. `vendor/lemus/` keeps upstream's names and layout. The port's changes are `vendor/lemus-port.patch`: `make vendor` re-creates the folder from the pinned commit plus that patch, and `make vendor CHECK=1` only compares. The distribution is AGPL-3.0-only, with component notices in [THIRD_PARTY.md](./THIRD_PARTY.md). [Pinned upstream source](https://github.com/lemus-dev/lemus/tree/0c79969fed0d6b3e840e5bbe4cb2b9f3c98b097a/machines/tr909) · [Lemus user guide](https://lemusdev.org/ro-drums-909/guide) · [MAME ROM catalog](https://github.com/mamedev/mame/blob/master/src/mame/roland/roland_tr909.cpp)

The hi-hat and cymbal recordings in `samples/` are the 909 sample set by Jason Baker, Rob Roy Recordings (1995). Their notice, `TR909SET.TXT`, allows copying and distributing the set unchanged and not for profit. Those terms are not AGPL-3.0, so the set is not part of the npm package: only the docs site serves it, complete and unchanged with its notice, and a verify rule checks every file against a SHA-256 manifest. Michael Fischer's 116 CC0 808 recordings in `samples/dm808/` ship in the package and on the docs site under `lib/samples/dm808/`, with their notes and dedication. [THIRD_PARTY.md](./THIRD_PARTY.md) has the full terms.
