import { performance } from "node:perf_hooks";
import {
  measureRoom,
  learnTaps,
  learnDistractors,
  detectTaps,
  fitCountIn,
  refineCountIn,
  groupTaps,
  quantizeKicks,
  estimatePulse,
} from "defuss-drum-machine/tapping";
import { quantile } from "../../dist/tapping/spectrum.js";
import {
  rate,
  wav,
  marks,
  cut,
  grain,
  add,
  scaleRms,
  calibration,
  scene,
  backdrop,
  match,
} from "./fixtures.mjs";
import { baseline, kurtosisTaps } from "./baseline.mjs";
const ambient = scaleRms(await wav("709869"), 0.0026),
  keyboard = await wav("215744"),
  quiet = await measureRoom(cut(ambient, 0, 2.4), rate);
const models = ["lowBand", "kurtosis", "roomOnly", "calibrated"];
const totals = Object.fromEntries(
  models.map((m) => [m, { tp: 0, fp: 0, fn: 0, errors: [], lags: [] }]),
);
const transcriptions = [],
  groups = {},
  negatives = [],
  nuisanceTests = [],
  holdoutTakes = [];
let cpuMs = 0,
  seconds = 0;
for (const id of ["563819", "180623"]) {
  const raw = await wav(id);
  for (const bright of [false, true]) {
    const label = id + (bright ? "-highpass" : "-original"),
      grains = marks[id].slice(0, 7).map((t) => grain(raw, t, bright));
    const trained = await learnTaps(
      quiet,
      calibration(ambient, grains.slice(0, 3)),
    );
    groups[label] = Object.fromEntries(
      models.map((m) => [m, { tp: 0, fp: 0, fn: 0 }]),
    );
    for (const [j, bpm] of [74, 103, 127, 162].entries()) {
      const data = scene(
        ambient,
        grains.slice(3),
        bpm,
        1001 + 719 * j + Number(id) + (bright ? 37 : 0),
      );
      const out = {
        lowBand: await baseline(data.pcm, quiet),
        kurtosis: kurtosisTaps(data.pcm, rate),
        roomOnly: await detectTaps(data.pcm, quiet),
      };
      const start = performance.now();
      out.calibrated = await detectTaps(data.pcm, trained);
      cpuMs += performance.now() - start;
      seconds += data.pcm.length / rate;
      for (const m of models) {
        const r = match(
          data.times,
          out[m].map((t) => t.time),
        );
        let g = groups[label][m],
          a = totals[m];
        for (const k of ["tp", "fp", "fn"]) {
          a[k] += r[k];
          g[k] += r[k];
        }
        for (const [i, j] of r.mapped) {
          const hit = out[m][j];
          a.errors.push(1000 * Math.abs(hit.time - data.times[i]));
          if (hit.reportedFrame !== undefined)
            a.lags.push(((hit.reportedFrame - hit.frame) * 1000) / rate);
        }
      }
      const taps = out.calibrated,
        count = taps.slice(0, 4).map((t) => t.time),
        kick = taps.slice(4),
        clock = refineCountIn(count, kick);
      const free = estimatePulse(kick.map((x) => x.time));
      const row = {
        label,
        bpm,
        freeState: free.state,
        freeBpm: free.candidates[0]?.bpm ?? null,
        freeCandidates: free.candidates.map((c) => +c.bpm.toFixed(2)),
        hits: taps.length,
        expected: data.times.length,
        estimate: clock?.bpm ?? null,
        correctSteps: 0,
        expectedSteps: data.steps.length - 4,
      };
      if (clock) {
        const kicks = quantizeKicks(kick, clock);
        const assoc = match(
          data.times.slice(4),
          kick.map((t) => t.time),
        );
        for (const [i, j] of assoc.mapped)
          if (kicks[j].step === data.steps[i + 4]) row.correctSteps++;
      }
      transcriptions.push(row);
    }
    const typing = backdrop(ambient, 4, keyboard.length / rate);
    add(typing, scaleRms(keyboard, 0.019), 0, 1);
    // Learn eight unwanted examples from the first 4 s. Evaluate separate keyboard audio from 5 s onward.
    const trainingKeys = Array.from({ length: 8 }, (_, i) =>
      cut(typing, i * 0.5, (i + 1) * 0.5),
    );
    let rejected = trained,
      overlap = false;
    try {
      rejected = await learnDistractors(trained, trainingKeys);
    } catch (error) {
      if (!String(error).includes("overlap")) throw error;
      overlap = true;
    }
    const unseenKeys = cut(typing, 5, typing.length / rate);
    const before = (await detectTaps(unseenKeys, trained)).length,
      after = (await detectTaps(unseenKeys, rejected)).length;
    const held = scene(
      ambient,
      grains.slice(3),
      bright ? 138 : 88,
      25879 + Number(id) + (bright ? 11 : 0),
      [2, 4, 7, 10, 12, 15],
      2,
    );
    const holdResult = async (profile) => {
      const hs = await detectTaps(held.pcm, profile),
        m = match(
          held.times,
          hs.map((x) => x.time),
        );
      const count = hs.slice(0, 4).map((x) => x.time),
        perf = hs.slice(4),
        clock = refineCountIn(count, perf);
      const scored = clock ? quantizeKicks(perf, clock) : [];
      const mapped = match(
        held.times.slice(4),
        perf.map((t) => t.time),
      ).mapped;
      return {
        tp: m.tp,
        fp: m.fp,
        fn: m.fn,
        estimatedBpm: clock?.bpm ?? null,
        correctSteps: mapped.filter(
          ([i, j]) => scored[j]?.step === held.steps[i + 4],
        ).length,
        expectedSteps: held.steps.length - 4,
      };
    };
    const hBefore = await holdResult(trained),
      hAfter = await holdResult(rejected);
    nuisanceTests.push({
      label,
      overlap,
      seconds: unseenKeys.length / rate,
      before,
      after,
    });
    holdoutTakes.push({
      label,
      bpm: held.bpm,
      positiveProfile: hBefore,
      withDistractors: hAfter,
    });
    const hum = backdrop(ambient, 7, 10);
    for (let i = 0; i < hum.length; i++) {
      const t = i / rate;
      hum[i] += 0.02 * Math.min(1, t / 1.5) * Math.sin(2 * Math.PI * 50 * t);
    }
    for (const [source, pcm] of [
      ["room", cut(ambient, 3, 40)],
      ["keyboard", typing],
      ["hum", hum],
    ]) {
      const counts = {};
      for (const m of models)
        counts[m] = (
          m === "lowBand"
            ? await baseline(pcm, quiet)
            : m === "kurtosis"
              ? kurtosisTaps(pcm, rate)
              : await detectTaps(pcm, m === "calibrated" ? trained : quiet)
        ).length;
      negatives.push({ label, source, seconds: pcm.length / rate, ...counts });
    }
  }
}
const raw = await wav("563819"),
  annotations = marks["563819"];
const noise = await measureRoom(cut(raw, 0.35, 1.56), rate);
const positive = annotations
  .slice(0, 3)
  .map((t) => cut(raw, t - 0.2, t + 0.25));
const p = await learnTaps(noise, positive);
const suffix = 4.2,
  rect = cut(raw, suffix, raw.length / rate),
  expected = annotations.slice(3).map((t) => t - suffix);
const heldout = { expected: expected.length };
for (const m of models) {
  const r = match(
    expected,
    (m === "lowBand"
      ? await baseline(rect, noise)
      : m === "kurtosis"
        ? kurtosisTaps(rect, rate)
        : await detectTaps(rect, m === "calibrated" ? p : noise)
    ).map((t) => t.time),
  );
  heldout[m] = { tp: r.tp, fp: r.fp, fn: r.fn };
}
const natural = {};
for (const id of ["440172", "678902"]) {
  const x = await wav(id),
    isolated = id === "440172";
  const intervals = isolated
    ? [
        [0.13, 0.81],
        [1.25, 2.09],
      ]
    : [
        [0.65, 1.28],
        [1.8, 2.5],
        [2.92, 3.76],
      ];
  const noisePCM = Float32Array.from(
    intervals.flatMap(([a, b]) => Array.from(cut(x, a, b))),
  );
  const floor = await measureRoom(noisePCM, rate),
    examples = isolated
      ? marks[id].slice(0, 3).map((t) => cut(x, t - 0.18, t + 0.25))
      : marks["678902_groups"]
          .slice(0, 3)
          .map(([a, b]) => cut(x, a - 0.08, b + 0.1));
  const learned = await learnTaps(floor, examples),
    from = isolated ? 4.1 : 4.7,
    pcm = cut(x, from, x.length / rate);
  natural[id] = {};
  if (!isolated && learned.roll) {
    const contacts = await detectTaps(pcm, learned),
      hits = groupTaps(contacts, learned.roll).map((t) => t.time + from),
      gs = marks["678902_groups"].slice(3);
    natural[id].grouped = {
      model: learned.roll,
      perGesture: gs.map(
        ([a, b]) => hits.filter((t) => t >= a && t <= b).length,
      ),
      total: hits.length,
    };
  }
  for (const m of models) {
    const events = (
      m === "lowBand"
        ? await baseline(pcm, floor)
        : m === "kurtosis"
          ? kurtosisTaps(pcm, rate)
          : await detectTaps(pcm, m === "calibrated" ? learned : floor)
    ).map((t) => t.time + from);
    if (isolated) {
      const r = match(marks[id].slice(3), events);
      natural[id][m] = { tp: r.tp, fp: r.fp, fn: r.fn };
    } else {
      const groups = marks["678902_groups"].slice(3),
        emitted = groups.map(
          ([a, b]) => events.filter((t) => t >= a && t <= b).length,
        );
      natural[id][m] = {
        perGesture: emitted,
        extrasOutside: events.length - emitted.reduce((a, b) => a + b, 0),
      };
    }
  }
}
for (const a of Object.values(totals)) {
  a.f1 = +((2 * a.tp) / (2 * a.tp + a.fp + a.fn)).toFixed(4);
  a.medianAbsMs = +quantile(a.errors, 0.5).toFixed(2);
  a.p95AbsMs = +quantile(a.errors, 0.95).toFixed(2);
  if (a.lags.length) a.p95DecisionMs = +quantile(a.lags, 0.95).toFixed(1);
  delete a.errors;
  delete a.lags;
}
const fits = transcriptions.filter((s) => s.estimate !== null),
  correctSteps = transcriptions.reduce((s, x) => s + x.correctSteps, 0),
  expectedSteps = transcriptions.reduce((s, x) => s + x.expectedSteps, 0);
const maxBpmError = fits.length
  ? Math.max(...fits.map((x) => Math.abs(x.estimate - x.bpm)))
  : null;
console.log(
  JSON.stringify(
    {
      runtime: process.version,
      platform: process.platform,
      arch: process.arch,
      scenes: transcriptions.length,
      totals,
      groups,
      transcriptions,
      natural,
      holdoutTakes,
      nuisanceTests,
      tempo: {
        accepted: fits.length,
        maxBpmError,
        correctSteps,
        expectedSteps,
      },
      heldout,
      negatives,
      performance: {
        analysedSeconds: seconds,
        wallMs: cpuMs,
        speed: (seconds * 1000) / cpuMs,
      },
    },
    null,
    2,
  ),
);
