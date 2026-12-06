import { OfflineDrumMachine } from "../dist/offline.js";
import { barEvents } from "./score.js";
import { encodeWav } from "./wav.js";
// `knobs` (optional): [{knob, value}] at frame 0, before the notes, so the export matches the panel's sound.
// VERIFIED: events at one frame run in submission order (README, "Offline rendering").
self.onmessage = async ({ data: { roms, pattern, bpm, knobs = [] } }) => {
  let s;
  try {
    const rate = 48000;
    s = await OfflineDrumMachine.open({
      sampleRate: rate,
      roms,
      initialEvents: [
        ...knobs.map((k) => ({ frame: 0, knob: k.knob, value: k.value })),
        ...barEvents(pattern, rate, bpm),
      ],
    });
    const { left, right } = s.render(Math.ceil(rate * ((4 * 60) / bpm + 1.5)));
    const bytes = encodeWav(left, right, rate);
    self.postMessage({ bytes }, [bytes]);
  } catch (e) {
    self.postMessage({ error: String(e) });
  } finally {
    s?.close();
  }
};
