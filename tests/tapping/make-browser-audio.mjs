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
const [micFile, takeFile] = process.argv.slice(2);
const room = scaleRms(await wav("709869"), 0.0026),
  raw = await wav("563819");
const clips = marks["563819"].map((t) => grain(raw, t));
// 40 s of room tone: the docs test measures the room once more after the second phrase.
const pcm = backdrop(room, 0, 40),
  performance = backdrop(room, 7, 5.25);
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
}
// The phrase again at 20 s, for the docs site's Record button: after the 17.2 s end of both browser tests' first take,
// so their takes still hold exactly the ten taps above.
for (const [i, t] of phrase.entries())
  add(pcm, clips[3 + (i % 4)], 20 + t - 0.012, 0.15);
await writeFile(micFile, new Uint8Array(encodeWav(pcm, pcm, rate)));
await writeFile(
  takeFile,
  new Uint8Array(encodeWav(performance, performance, rate)),
);
