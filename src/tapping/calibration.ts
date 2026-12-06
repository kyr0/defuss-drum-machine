// SPDX-License-Identifier: AGPL-3.0-only
import { bands, clamp, quantile, Spectrum, toDb, toPower } from "./spectrum.js";
export interface RoomProfile {
  version: 1;
  sampleRate: number;
  floorDb: number[];
  spreadDb: number[];
  fastFloor: number;
  roomSeconds: number;
}
export interface RollModel {
  gapSeconds: number;
  spanSeconds: number;
  examples: number;
}
export interface TapProfile extends RoomProfile {
  roll?: RollModel;
  templates: number[][];
  distractors?: number[][];
  bandSnrDb: number[];
  similarityFloor: number;
  minSnrDb: number;
  softDb: number;
  firmDb: number;
  acceptedTaps: number;
}
export function checkProfile(p: RoomProfile | TapProfile) {
  const vector = (a: unknown, min: number, max: number): a is number[] =>
    Array.isArray(a) &&
    a.length === bands &&
    a.every((x) => Number.isFinite(x) && x >= min && x <= max);
  if (
    !p ||
    p.version !== 1 ||
    !Number.isInteger(p.sampleRate) ||
    p.sampleRate < 16000 ||
    p.sampleRate > 96000 ||
    !vector(p.floorDb, -140, 12) ||
    !vector(p.spreadDb, 0.5, 30) ||
    !Number.isFinite(p.fastFloor) ||
    p.fastFloor < 0 ||
    p.fastFloor > 2 ||
    !Number.isFinite(p.roomSeconds) ||
    !(p.roomSeconds >= 1)
  )
    throw new RangeError("Invalid room calibration");
  if (
    "roll" in p &&
    p.roll !== undefined &&
    (!p.roll ||
      !(p.roll.gapSeconds >= 0.055 && p.roll.gapSeconds <= 0.155) ||
      !(p.roll.spanSeconds >= 0.08 && p.roll.spanSeconds <= 0.25) ||
      !Number.isInteger(p.roll.examples) ||
      p.roll.examples < 3)
  )
    throw new RangeError("Invalid tap gesture calibration");
  if (
    "distractors" in p &&
    p.distractors !== undefined &&
    (!Array.isArray(p.distractors) ||
      p.distractors.length > 32 ||
      !p.distractors.every(
        (a) =>
          vector(a, 0, 1.00001) &&
          Math.abs(a.reduce((s, x) => s + x * x, 0) - 1) < 0.01,
      ))
  )
    throw new RangeError("Invalid distractor templates");
  if (
    "templates" in p &&
    (!Array.isArray(p.templates) ||
      p.templates.length < 3 ||
      p.templates.length > 32 ||
      !p.templates.every(
        (a) =>
          vector(a, 0, 1.00001) &&
          Math.abs(a.reduce((s, x) => s + x * x, 0) - 1) < 0.01,
      ) ||
      !vector(p.bandSnrDb, 0, 170) ||
      !(p.similarityFloor >= 0 && p.similarityFloor <= 1) ||
      !(p.minSnrDb >= 0 && p.minSnrDb <= 80) ||
      !Number.isFinite(p.softDb) ||
      !Number.isFinite(p.firmDb) ||
      p.firmDb <= p.softDb)
  )
    throw new RangeError("Invalid tap calibration");
}
export async function measureRoom(
  pcm: Float32Array,
  rate: number,
): Promise<RoomProfile> {
  if (pcm.length < rate * 1.0)
    throw new RangeError("Record at least one second of room tone");
  const fft = await Spectrum.open(rate),
    bins = Array.from({ length: bands }, () => [] as number[]),
    fast: number[] = [];
  let clipped = 0;
  fft.push(pcm, (end, f) => {
    if (end < fft.size) return;
    for (let b = 0; b < bands; b++) bins[b].push(toDb(f[b]));
    fast.push(f[bands], f[bands + 1], f[bands + 2], f[bands + 3]);
    clipped += f[bands + 4];
  });
  const fastFloor = quantile(fast, 0.8);
  if (!Number.isFinite(fastFloor) || fastFloor < 1e-13)
    throw new Error("Room recording is silent or muted");
  if (clipped > 0.001 * pcm.length)
    throw new Error("Room recording clipped. Reduce input gain.");
  const floorDb = bins.map((x) => quantile(x, 0.5));
  const spreadDb = bins.map((x, b) =>
    clamp((quantile(x, 0.9) - floorDb[b]) / 1.282, 1.25, 18),
  );
  return {
    version: 1,
    sampleRate: rate,
    floorDb,
    spreadDb,
    fastFloor,
    roomSeconds: pcm.length / rate,
  };
}
// Unit vector of compressed, noise-subtracted band energies. Its dot product is a spectral-shape affinity.
export function signature(peak: number[], floor: number[]) {
  const v = peak.map(
    (x, b) => Math.max(0, toPower(x) - toPower(floor[b])) ** 0.33,
  );
  const length = Math.hypot(...v) || 1;
  return v.map((x) => x / length);
}
export const affinity = (a: number[], b: number[]) =>
  a.reduce((s, x, i) => s + x * b[i], 0);
async function observe(room: RoomProfile, examples: readonly Float32Array[]) {
  checkProfile(room);
  if (examples.length < 3 || examples.length > 32)
    throw new RangeError("Supply 3–32 individually labelled tap windows");
  const observations: { shape: number[]; snr: number[]; level: number }[] = [];
  for (const clip of examples) {
    if (clip.length < 0.08 * room.sampleRate) continue;
    const fft = await Spectrum.open(room.sampleRate),
      records: { db: number[]; t: number; power: number }[] = [];
    let clipped = 0;
    fft.push(clip, (t, f) => {
      const power = Array.from(f.subarray(0, bands));
      records.push({
        db: power.map(toDb),
        t,
        power: power.reduce((a, b) => a + b, 0),
      });
      clipped += f[bands + 4];
    });
    if (!records.length || clipped > Math.max(2, 0.0002 * clip.length))
      continue;
    const best = records.reduce((a, b) => (b.power > a.power ? b : a));
    const body = records.filter(
      (x) => Math.abs(x.t - best.t) <= 0.014 * fft.rate,
    );
    const peak = room.floorDb.map((_, b) =>
      Math.max(...body.map((x) => x.db[b])),
    );
    const snr = peak.map((v, b) =>
      Math.max(0, v - room.floorDb[b] - room.spreadDb[b]),
    );
    if (Math.max(...snr) < 10 || !Number.isFinite(best.power)) continue;
    observations.push({
      shape: signature(peak, room.floorDb),
      snr,
      level: toDb(best.power),
    });
  }
  return observations;
}
export async function learnDistractors(
  profile: TapProfile,
  examples: readonly Float32Array[],
): Promise<TapProfile> {
  if (!profile?.templates)
    throw new Error("Learn your taps before teaching distractors");
  const observations = await observe(profile, examples);
  if (observations.length < 3)
    throw new Error(
      "Record at least three clear examples of the unwanted sound.",
    );
  const negatives = observations.map((x) => x.shape);
  function separation(own: number[][], other: number[][]) {
    return own.map((x, i) => {
      const same = Math.max(
        ...own.map((y, j) => (j === i ? 0 : affinity(x, y))),
      );
      const rival = Math.max(...other.map((y) => affinity(x, y)));
      return same - rival;
    });
  }
  // Estimate class overlap from labelled calibration windows before enabling a veto.
  if (
    quantile(separation(profile.templates, negatives), 0.1) < 0.02 ||
    quantile(separation(negatives, profile.templates), 0.25) < 0.012
  )
    throw new Error(
      "Unwanted sounds overlap the taps on this setup. The current tap profile is still active.",
    );
  return { ...profile, distractors: negatives };
}
export async function learnTapSpectrum(
  room: RoomProfile,
  examples: readonly Float32Array[],
): Promise<TapProfile> {
  const observations = await observe(room, examples);
  if (observations.length < 3)
    throw new Error(
      "Fewer than three clear unclipped taps. Retake closer to the microphone or adjust gain.",
    );
  const coherent = observations.filter((x, i) =>
    observations.some((y, j) => j !== i && affinity(x.shape, y.shape) > 0.78),
  );
  if (coherent.length < 3 || coherent.length < Math.ceil(0.6 * examples.length))
    throw new Error(
      "Taps were inconsistent or too quiet. Use the same surface and mic position.",
    );
  const templates = coherent.map((x) => x.shape);
  const neighbor = templates.map((x, i) =>
    Math.max(...templates.map((y, j) => (j === i ? 0 : affinity(x, y)))),
  );
  const levels = coherent.map((x) => x.level),
    softDb = quantile(levels, 0.1);
  return {
    ...room,
    roll: undefined,
    distractors: undefined,
    templates,
    bandSnrDb: room.floorDb.map((_, b) =>
      quantile(
        coherent.map((x) => x.snr[b]),
        0.5,
      ),
    ),
    similarityFloor: clamp(quantile(neighbor, 0.1) - 0.055, 0.79, 0.955),
    minSnrDb: clamp(
      quantile(
        coherent.map((x) => Math.max(...x.snr)),
        0.1,
      ) - 15,
      7,
      32,
    ),
    softDb,
    firmDb: Math.max(softDb + 8, quantile(levels, 0.9)),
    acceptedTaps: coherent.length,
  };
}
