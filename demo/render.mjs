import { writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { OfflineDrumMachine, ROM_SPECS } from "../dist/offline.js";
import { barEvents, tracks } from "./score.js";
import { encodeWav } from "./wav.js";
const rate = 48000,
  bpm = 138,
  roms = {},
  pattern = tracks.map(([, , steps]) =>
    Array.from({ length: 16 }, (_, i) => steps.includes(i)),
  );
if (process.env.DM909_ROM_DIR) {
  for (const [slot, spec] of Object.entries(ROM_SPECS)) {
    try {
      roms[slot] = new Uint8Array(
        await readFile(resolve(process.env.DM909_ROM_DIR, spec.file)),
      );
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  }
}
const events = [{ frame: 0, knob: "volume", value: 0.44 }];
for (let bar = 0; bar < 4; bar++) {
  const p = pattern.map((row) => row.slice());
  if (bar === 0) p[9][0] = true;
  if (bar % 2 === 1) {
    p[10][6] = true;
    p[10][10] = true;
  }
  if (bar === 3) {
    for (const [row, step] of [
      [2, 10],
      [3, 12],
      [4, 14],
      [1, 15],
    ])
      p[row][step] = true;
  }
  for (const event of barEvents(p, rate, bpm))
    events.push({
      ...event,
      frame: event.frame + Math.round(((bar * 4 * 60) / bpm) * rate),
    });
}
const s = await OfflineDrumMachine.open({
  sampleRate: rate,
  roms,
  initialEvents: events,
});
try {
  const { left, right } = s.render(Math.ceil(((16 * 60) / bpm + 1.5) * rate));
  const file = process.argv[2] ?? "defuss-909-demo.wav";
  await writeFile(file, new Uint8Array(encodeWav(left, right, rate)));
  console.log(file, left.length + " frames", s.variant);
} finally {
  s.close();
}
