// Hi-hats, crash and ride from Rob Roy Recordings' 1995 909 sample set (samples/TR909SET.TXT), played whenever the
// matching sample ROM is not loaded. `make docs` copies the whole set, unchanged and with its notice, to lib/samples/.
//
// Why play the recordings instead of turning them into ROM images for the engine: they were taken dry from a real
// 909's output, i.e. after its VCAs and filters, so feeding them back as ROM data would run them through the emulated
// analog path a second time; and the set's notice forbids changing the samples.
const DIR = new URL("./lib/samples/", import.meta.url);
// The set records each knob at 0, 2, 4, 6, 8 and 10 of 10, named 0 2 4 6 8 A (TR909SET.TXT, "Sample Listing Notation").
const POSITIONS = ["0", "2", "4", "6", "8", "A"];
// Rows follow score.js `tracks`. `peak` [normal, accent] is the engine's own voice at the panel's default knobs (level
// 0.75, volume 0.7) for velocity 82 and 108. VERIFIED: rendered 2026-12-05 with the full-scale test ROMs
// (tests/fixtures.mjs testSamples); the level knobs and master volume scale that peak linearly through zero, so a
// normalized recording times peak * level/0.75 * volume/0.7 sits where the emulated voice would.
export const SAMPLED = {
  7: { file: "HHCD", pick: "chDecay", level: "hhLevel", voice: "hat", peak: [0.28, 0.58] },
  8: { file: "HHOD", pick: "ohDecay", level: "hhLevel", voice: "hat", peak: [0.322, 0.682] },
  9: { file: "CSHD", pick: "crTune", level: "crLevel", voice: "crash", peak: [0.302, 0.643] },
  10: { file: "RIDED", pick: "rdTune", level: "rdLevel", voice: "ride", peak: [0.29, 0.626] },
};
const ACCENT = 95; // score.js plays 108 on beats and 82 between them; pads and taps send 110

const kits = new WeakMap();
// Every variation of the four instruments, decoded once per audio context (and resampled to its rate by the browser).
export function loadKit(context) {
  if (!kits.has(context)) {
    const names = Object.values(SAMPLED).flatMap((s) => POSITIONS.map((p) => s.file + p + ".WAV"));
    const loading = Promise.all(
      names.map(async (name) => {
        const response = await fetch(new URL(name, DIR));
        if (!response.ok) throw new Error(`Sample ${name}: HTTP ${response.status}`);
        return [name, await context.decodeAudioData(await response.arrayBuffer())];
      }),
    ).then((entries) => new Map(entries));
    loading.catch(() => kits.delete(context)); // a failed load can be retried by the next call
    kits.set(context, loading);
  }
  return kits.get(context);
}

// One playback session. Each voice sounds one hit at a time: a new hit cuts the previous one, as on the 909, where
// the open and closed hats share one voice (a closed hat chokes a ringing open hat). VERIFIED: the emulated circuit is
// one HiHat with a CLOSED/OPEN input (vendor/lemus/tr909/core/hihat.h).
export class SampleVoices {
  constructor(context, destination) {
    this.context = context;
    this.destination = destination;
    this.sounding = new Map();
    this.active = new Set();
  }
  play(kit, row, velocity, when, knobs) {
    const s = SAMPLED[row];
    const position = Math.round(Math.min(1, Math.max(0, knobs[s.pick])) * 5);
    const buffer = kit.get(s.file + POSITIONS[position] + ".WAV");
    const level = s.peak[velocity >= ACCENT ? 1 : 0] * (knobs[s.level] / 0.75) * (knobs.volume / 0.7);
    const gain = new GainNode(this.context, { gain: level });
    const source = new AudioBufferSourceNode(this.context, { buffer });
    source.connect(gain).connect(this.destination);
    const previous = this.sounding.get(s.voice);
    if (previous) {
      previous.gain.gain.setTargetAtTime(0, when, 0.003); // a 3 ms release avoids a click at the cut
      previous.source.stop(when + 0.03);
    }
    this.sounding.set(s.voice, { source, gain });
    this.active.add(source);
    source.onended = () => this.active.delete(source);
    source.start(when);
  }
  stopAll() {
    for (const source of this.active) source.stop();
    this.active.clear();
    this.sounding.clear();
  }
}
