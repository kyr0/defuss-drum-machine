// A reproducible version of the proposed low-band peak detector for the comparison.
import {
  Spectrum,
  toDb,
  toPower,
  quantile,
} from "../../dist/tapping/spectrum.js";
export async function baseline(pcm, room) {
  const f = await Spectrum.open(room.sampleRate),
    series = [],
    times = [];
  const floor = room.floorDb.map(toPower);
  f.push(pcm, (end, v) => {
    const factor = (from, to) => {
      let p = 0,
        n = 0;
      for (let i = from; i < to; i++) {
        p += v[i];
        n += floor[i];
      }
      return toDb(Math.max(1, p / Math.max(n, 1e-14)));
    };
    const low = factor(0, 3),
      high = factor(3, 7);
    const slices = [0, 1, 2].map((b) =>
      Math.max(0, toDb(v[b]) - room.floorDb[b]),
    );
    // Room-relative levels in each low slice plus a soft preference for quieter upper bands.
    series.push(
      0.5 * low + 0.5 * quantile(slices, 0.5) - 0.28 * Math.max(0, high - low),
    );
    times.push((end - f.size / 2) / f.rate);
  });
  const hits = [];
  for (let i = 3; i < series.length - 3; i++) {
    if (
      series[i] < 10 ||
      series[i] < Math.max(...series.slice(i - 3, i + 4)) ||
      series[i] - Math.min(...series.slice(Math.max(0, i - 24), i)) < 5
    )
      continue;
    if (hits.length && times[i] - hits.at(-1).time < 0.055) {
      if (series[i] > hits.at(-1).v)
        hits[hits.length - 1] = { time: times[i], v: series[i] };
    } else hits.push({ time: times[i], v: series[i] });
  }
  return hits;
}

// Reference implementation of the positive kurtosis-change detector from Hanna & Robine (ICASSP 2009).
// The paper describes 512 samples at 8 kHz, a 4.5 derivative threshold and a 512-sample exclusion.
export function kurtosisTaps(pcm, rate) {
  if (rate !== 24000) throw new Error("The benchmark resampler expects 24 kHz");
  const fir = [],
    radius = 36,
    cutoff = 3600 / rate;
  for (let k = -radius; k <= radius; k++) {
    const sinc =
      k === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * k) / (Math.PI * k);
    fir.push(sinc * (0.5 + 0.5 * Math.cos((Math.PI * k) / radius)));
  }
  const norm = fir.reduce((a, b) => a + b, 0),
    x = new Float64Array(Math.floor(pcm.length / 3));
  for (let i = 0; i < x.length; i++) {
    let s = 0;
    for (
      let j = Math.max(0, radius - 3 * i);
      j < Math.min(fir.length, pcm.length - 3 * i + radius);
      j++
    )
      s += fir[j] * pcm[3 * i + j - radius];
    x[i] = s / norm;
  }
  const n = 512,
    hop = 64,
    hits = [];
  let previous;
  for (let stop = n; stop <= x.length; stop += hop) {
    let mean = 0,
      v = 0,
      m4 = 0;
    for (let i = stop - n; i < stop; i++) mean += x[i];
    mean /= n;
    for (let i = stop - n; i < stop; i++) {
      const sq = (x[i] - mean) ** 2;
      v += sq;
      m4 += sq * sq;
    }
    const k = v > 1e-14 ? (n * m4) / (v * v) : 3,
      d = previous === undefined ? 0 : k - previous;
    previous = k;
    if (d <= 4.5) continue;
    const time = stop / 8000;
    if (hits.length && time - hits.at(-1).time < 0.064) {
      if (d > hits.at(-1).v) hits[hits.length - 1] = { time, v: d };
    } else hits.push({ time, v: d });
  }
  return hits;
}
