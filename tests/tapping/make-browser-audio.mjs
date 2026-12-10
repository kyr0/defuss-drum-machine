import { writeFile } from "node:fs/promises";
import {
  wav,
  marks,
  rate,
  scaleRms,
  grain,
  add,
  backdrop,
} from "./fixtures.mjs";
import { encodeWav } from "../../demo/wav.js";
const [micFile, takeFile, overdubFile] = process.argv.slice(2);
const room = scaleRms(await wav("709869"), 0.0026),
  raw = await wav("563819");
const clips = marks["563819"].map((t) => grain(raw, t));
// 40 s of room tone: the docs test measures the room once more after the second phrase.
const pcm = backdrop(room, 0, 40),
  performance = backdrop(room, 7, 5.25),
  overdub = new Float32Array(performance.length);
for (let i = 0; i < 8; i++)
  add(
    pcm,
    clips[i % 3],
    4.35 + i * 0.85 - 0.012,
    [0.075, 0.15, 0.25, 0.1, 0.32, 0.2, 0.07, 0.15][i],
  );
const phrase = [0, 0.5, 1, 1.5, 2, 2.375, 2.75, 3, 3.375, 3.75];
for (const [i, t] of phrase.entries()) {
  add(pcm, clips[3 + (i % 4)], 12.6 + t - 0.012, 0.15);
  add(performance, clips[3 + (i % 4)], 0.6 + t - 0.012, 0.15);
  add(overdub, clips[3 + (i % 4)], 0.6 + t - 0.012, 0.15);
}
// The docs overdub schedules overdubFile on an observed sequencer step. It holds the taps alone: the
// physical fake mic already supplies the room (calibrated at its level) after this phrase, including the
// subsequent room recalibration, and a second room tone mixed in would raise the floor above that level.
await writeFile(micFile, new Uint8Array(encodeWav(pcm, pcm, rate)));
await writeFile(
  takeFile,
  new Uint8Array(encodeWav(performance, performance, rate)),
);
if (overdubFile) await writeFile(overdubFile, new Uint8Array(encodeWav(overdub, overdub, rate)));
