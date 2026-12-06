// SPDX-License-Identifier: AGPL-3.0-only
import {
  affinity,
  checkProfile,
  signature,
  type RoomProfile,
  type TapProfile,
} from "./calibration.js";
import { bands, clamp, quantile, Spectrum, toDb, toPower } from "./spectrum.js";
export interface Tap {
  frame: number;
  time: number;
  reportedFrame: number;
  velocity: number;
  snrDb: number;
  similarity: number | null;
  lowHighDb: number;
}
interface Candidate {
  start: number;
  db: number[];
  level: number;
}
export class TapDetector {
  private floor: number[];
  private history: number[][];
  private lastHit = -Infinity;
  private pending?: Candidate;
  private fastTime = new Float64Array(256);
  private fastPower = new Float64Array(256);
  private count = 0;
  private received = 0;
  private finished = false;
  private constructor(
    private fft: Spectrum,
    private profile: RoomProfile | TapProfile,
  ) {
    this.floor = profile.floorDb.slice();
    this.history = [this.floor.slice(), this.floor.slice()];
  }
  static async open(profile: RoomProfile | TapProfile) {
    checkProfile(profile);
    // An opened instance owns its calibration even if the caller changes a form during capture.
    return new TapDetector(
      await Spectrum.open(profile.sampleRate),
      structuredClone(profile),
    );
  }
  get sampleRate() {
    return this.fft.rate;
  }
  get frame() {
    return this.received;
  }
  private update(end: number, f: Float32Array, out: Tap[]) {
    const { rate, hop, size } = this.fft;
    for (let q = 0; q < 4; q++) {
      const slot = this.count++ & 255;
      this.fastTime[slot] = end - hop + Math.ceil((q * hop) / 4);
      this.fastPower[slot] = f[bands + q];
    }
    const db = Array.from(f.subarray(0, bands), toDb);
    const prev = this.history.shift()!;
    this.history.push(db);
    const trained = "templates" in this.profile ? this.profile : null;
    const snr = db.map((x, b) => x - this.floor[b] - this.profile.spreadDb[b]);
    const evidence = db
      .map((x, b) => {
        const growth = Math.max(0, x - Math.max(prev[b], this.floor[b]));
        const weight = trained
          ? 0.65 + 0.35 * clamp(trained.bandSnrDb[b] / 18, 0, 1)
          : b < 3
            ? 1
            : 0.86;
        return Math.min(Math.max(0, snr[b]), growth) * weight;
      })
      .sort((a, b) => b - a);
    const novelty = (evidence[0] + 0.5 * evidence[1]) / 1.5;
    if (
      !this.pending &&
      end - this.lastHit >= 0.055 * rate &&
      novelty >= 4.0 &&
      Math.max(...snr) >= 7
    ) {
      this.pending = { start: end, db: db.slice(), level: -140 };
    }
    if (this.pending) {
      const p = this.pending;
      for (let b = 0; b < bands; b++) p.db[b] = Math.max(p.db[b], db[b]);
      p.level = Math.max(
        p.level,
        toDb(f.subarray(0, bands).reduce((a, b) => a + b, 0)),
      );
      if (end - p.start >= size * 0.5 + 0.008 * rate) {
        const peakSnr = Math.max(
          ...p.db.map((v, b) => v - this.floor[b] - this.profile.spreadDb[b]),
        );
        const shape = signature(p.db, this.floor);
        const match = trained
          ? Math.max(...trained.templates.map((t) => affinity(shape, t)))
          : null;
        const rival =
          trained?.distractors?.reduce(
            (top, v) => Math.max(top, affinity(shape, v)),
            0,
          ) ?? 0;
        const frame = this.attack(p.start, end);
        if (
          frame >= 0 &&
          frame - this.lastHit >= 0.055 * rate &&
          peakSnr >= (trained?.minSnrDb ?? 13) &&
          (!trained ||
            (match! >= trained.similarityFloor &&
              (rival < 0.9 || match! > rival + 0.008)))
        ) {
          const power = p.db.map((x, b) =>
            Math.max(0, toPower(x) - toPower(this.floor[b])),
          );
          const low = power.slice(0, 3).reduce((a, b) => a + b, 0),
            high = power.slice(3).reduce((a, b) => a + b, 0);
          const scaled = trained
            ? clamp(
                (p.level - trained.softDb) / (trained.firmDb - trained.softDb),
                -0.45,
                1.35,
              )
            : clamp((peakSnr - 12) / 32, 0, 1);
          out.push({
            frame,
            time: frame / rate,
            reportedFrame: end,
            velocity: Math.round(clamp(52 + 55 * scaled, 1, 127)),
            snrDb: peakSnr,
            similarity: match,
            lowHighDb: toDb(low) - toDb(high),
          });
          this.lastHit = frame;
        }
        this.pending = undefined;
      }
    } else if (
      end - this.lastHit > 0.2 * rate &&
      novelty < 2.8 &&
      Math.max(...snr) < 9
    ) {
      // Adapt slowly and only in quiet frames. A session can move at most 8 dB from calibration.
      for (let b = 0; b < bands; b++)
        this.floor[b] = clamp(
          this.floor[b] + 0.0015 * clamp(db[b] - this.floor[b], -3, 3),
          this.profile.floorDb[b] - 8,
          this.profile.floorDb[b] + 8,
        );
    }
  }
  private attack(start: number, end: number) {
    const { rate, size } = this.fft,
      left = Math.max(0, this.lastHit + rate * 0.05, start - size * 0.72),
      right = Math.min(end, start + rate * 0.017);
    const times: number[] = [],
      energy: number[] = [],
      background: number[] = [];
    for (let i = Math.max(0, this.count - 256); i < this.count; i++) {
      const j = i & 255,
        t = this.fastTime[j],
        p = this.fastPower[j];
      if (t >= left - 0.045 * rate && t < left) background.push(p);
      else if (t >= left && t <= right) {
        times.push(t);
        energy.push(p);
      }
    }
    if (!times.length) return -1;
    const ambient = Math.max(
      this.profile.fastFloor,
      background.length ? quantile(background, 0.6) : 0,
      1e-14,
    );
    const peak = Math.max(...energy),
      threshold = Math.max(ambient * 3.1, peak * 0.009);
    if (peak < ambient * 3.6) return -1;
    for (let i = 0; i < times.length; i++)
      if (
        energy[i] >= threshold &&
        (energy[i] >= 2 * threshold || (energy[i + 1] ?? 0) >= threshold)
      )
        return times[i];
    return -1;
  }
  push(pcm: Float32Array): Tap[] {
    if (this.finished) throw new Error("Tap detector was finished");
    const events: Tap[] = [];
    this.fft.push(pcm, (t, f) => this.update(t, f, events));
    this.received += pcm.length;
    return events;
  }
  finish(): Tap[] {
    if (this.finished) return [];
    this.finished = true;
    const out: Tap[] = [];
    this.fft.push(new Float32Array(this.fft.size * 2), (t, f) =>
      this.update(t, f, out),
    );
    return out.filter((x) => x.frame < this.received);
  }
}
export async function detectTaps(
  pcm: Float32Array,
  profile: RoomProfile | TapProfile,
): Promise<Tap[]> {
  const detector = await TapDetector.open(profile);
  return [...detector.push(pcm), ...detector.finish()];
}
