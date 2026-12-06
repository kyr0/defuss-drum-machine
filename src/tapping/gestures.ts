import {
  learnTapSpectrum,
  type RoomProfile,
  type TapProfile,
  type RollModel,
} from "./calibration.js";
import { detectTaps, type Tap } from "./detector.js";
import { clamp, quantile } from "./spectrum.js";
/** Each positive calibration window represents one intended gesture, even if several fingers land. */
export async function learnTaps(
  room: RoomProfile,
  examples: readonly Float32Array[],
): Promise<TapProfile> {
  const profile = await learnTapSpectrum(room, examples),
    spans: number[] = [],
    gaps: number[] = [];
  for (const window of examples) {
    const hits = await detectTaps(window, profile);
    if (hits.length < 2 || hits.length > 6) continue;
    const intervals = hits.slice(1).map((t, i) => t.time - hits[i].time),
      span = hits.at(-1)!.time - hits[0].time;
    // Widely separated strikes are distinct examples. This model is for a short clustered gesture.
    if (span > 0.24 || intervals.some((x) => x > 0.145)) continue;
    spans.push(span);
    gaps.push(...intervals);
  }
  if (spans.length >= Math.max(3, Math.ceil(0.65 * examples.length)))
    profile.roll = {
      gapSeconds: clamp(quantile(gaps, 0.95) + 0.025, 0.06, 0.155),
      spanSeconds: clamp(quantile(spans, 0.95) + 0.04, 0.08, 0.25),
      examples: spans.length,
    };
  return profile;
}
/** Stateful optional grouping. The first contact timestamps the kick. Input retains every contact. */
export class TapGestureGrouper {
  private first = -Infinity;
  private last = -Infinity;
  constructor(private model?: RollModel) {}
  accept(tap: Tap) {
    const t = tap.time;
    if (!Number.isFinite(t) || t <= this.last)
      throw new RangeError("Tap contacts must be ordered");
    const continuation =
      this.model &&
      t - this.last <= this.model.gapSeconds &&
      t - this.first <= this.model.spanSeconds;
    this.last = t;
    if (continuation) return false;
    this.first = t;
    return true;
  }
}
export function groupTaps(taps: readonly Tap[], model: RollModel) {
  const grouper = new TapGestureGrouper(model);
  return taps.filter((t) => grouper.accept(t));
}
