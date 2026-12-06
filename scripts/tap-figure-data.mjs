import { measureRoom, learnTaps, detectTaps } from "../dist/tapping.js";
import { Spectrum, toDb } from "../dist/tapping/spectrum.js";
import {
  marks,
  rate,
  wav,
  cut,
  grain,
  scaleRms,
  calibration,
} from "../tests/tapping/fixtures.mjs";
const desk = await wav("563819"),
  hit = marks["563819"][3];
const room = await measureRoom(cut(desk, 0.35, 1.56), rate);
const learned = await learnTaps(
  room,
  marks["563819"].slice(0, 3).map((t) => cut(desk, t - 0.2, t + 0.25)),
);
const start = 4.2,
  samples = cut(desk, start, hit + 0.18),
  detected = (await detectTaps(samples, learned))[0];
const fft = await Spectrum.open(rate),
  spectrum = [],
  envelope = [];
fft.push(samples, (end, v) => {
  const t = (start + end / rate - hit) * 1000;
  if (t < -55 || t > 155) return;
  spectrum.push([t, toDb(v[0] + v[1] + v[2])]);
  for (let k = 0; k < 4; k++)
    envelope.push([
      t - (((3.5 - k) * fft.hop) / 4 / rate) * 1000,
      toDb(v[7 + k]),
    ]);
});
const ambient = scaleRms(await wav("709869"), 0.0026),
  floor = await measureRoom(cut(ambient, 0, 2.4), rate),
  profiles = [];
for (const [id, bright] of [
  ["563819", false],
  ["180623", true],
]) {
  const pcm = await wav(id),
    grains = marks[id].slice(0, 3).map((t) => grain(pcm, t, bright));
  profiles.push(
    (await learnTaps(floor, calibration(ambient, grains))).bandSnrDb,
  );
}
console.log(
  JSON.stringify({
    spectrum,
    envelope,
    profiles,
    timestamp: (start + detected.time - hit) * 1000,
    decision: (start + detected.reportedFrame / rate - hit) * 1000,
  }),
);
