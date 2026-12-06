import { writeFile } from "node:fs/promises";
import { measureRoom, learnTaps } from "../dist/tapping.js";
import {
  rate,
  wav,
  marks,
  cut,
  scaleRms,
  grain,
  calibration,
  backdrop,
  add,
} from "../tests/tapping/fixtures.mjs";
import { encodeWav } from "../demo/wav.js";
const out = new URL("../demo/", import.meta.url),
  room = scaleRms(await wav("709869"), 0.0026),
  raw = await wav("563819");
const sounds = marks["563819"].map((t) => grain(raw, t)),
  profile = await learnTaps(
    await measureRoom(cut(room, 0, 2.4), rate),
    calibration(room, sounds.slice(0, 3)),
  );
const pcm = backdrop(room, 7, 5.25);
for (const [i, t] of [0, 0.5, 1, 1.5, 2, 2.375, 2.75, 3, 3.375, 3.75].entries())
  add(pcm, sounds[3 + (i % 4)], 0.6 + t - 0.012, 0.15);
await writeFile(
  new URL("tap-example-profile.json", out),
  JSON.stringify(profile, null, 2) + "\n",
);
await writeFile(
  new URL("tap-example.wav", out),
  new Uint8Array(encodeWav(pcm, pcm, rate)),
);
