import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { OfflineDrumMachine } from "../dist/offline.js";
import { originals, score, testSamples } from "./fixtures.mjs";
const [dir, variant, rateArg, romDir] = process.argv.slice(2);
const rate = Number(rateArg);
const roms = romDir ? await originals(romDir) : testSamples();
const session = await OfflineDrumMachine.open({
  sampleRate: rate,
  variant,
  roms,
  allowCustomSampleRoms: !romDir,
});
const events = score(rate);
session.schedule(events);
const { left, right } = session.render(rate * 2);
const stereo = new Float32Array(left.length * 2);
for (let i = 0; i < left.length; i++) {
  stereo[2 * i] = left[i];
  stereo[2 * i + 1] = right[i];
}
await writeFile(join(dir, variant + ".f32"), new Uint8Array(stereo.buffer));
await writeFile(
  join(dir, "events.json"),
  JSON.stringify(events.map((e) => [e.frame, ...e.bytes])),
);
if (!romDir)
  for (const [k, v] of Object.entries(roms))
    await writeFile(join(dir, k + ".bin"), v);
await writeFile(join(dir, variant + ".json"), JSON.stringify(session.panel()));
session.close();
