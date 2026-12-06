import test from "node:test";
import assert from "node:assert/strict";
import {
  TapDetector,
  detectTaps,
  measureRoom,
  learnTaps,
  learnDistractors,
  estimatePulse,
  fitCountIn,
  anchoredClock,
  groupTaps,
  quantizeKicks,
  kickEvents,
  refineCountIn,
} from "defuss-drum-machine/tapping";
import {
  marks,
  rate,
  wav,
  rng,
  cut,
  scaleRms,
  grain,
  calibration,
  scene,
  match,
} from "./tapping/fixtures.mjs";
const ambient = scaleRms(await wav("709869"), 0.0026),
  raw = await wav("563819");
const room = await measureRoom(cut(ambient, 0, 2.4), rate),
  waves = marks["563819"].map((t) => grain(raw, t));
const trained = await learnTaps(room, calibration(ambient, waves.slice(0, 3)));
const makeTap = (time) => ({
  time,
  frame: Math.round(time * rate),
  reportedFrame: Math.round((time + 0.042) * rate),
  velocity: 90,
  similarity: 1,
  lowHighDb: 4,
  snrDb: 27,
});
test("captured room and individual tap calibration are serializable, reject silence, clipping and mismatched examples", async () => {
  assert.equal(trained.floorDb.length, 7);
  assert.equal(trained.bandSnrDb.length, 7);
  assert(trained.templates.length >= 3);
  await assert.rejects(measureRoom(new Float32Array(rate * 2), rate), /silent/);
  await assert.rejects(
    measureRoom(new Float32Array(rate * 2).fill(1), rate),
    /clipped|silent/,
  );
  await assert.rejects(learnTaps(room, [cut(raw, 0, 0.2)]), /3–32/);
  await assert.rejects(
    learnTaps(room, Array(8).fill(new Float32Array(rate / 2))),
    /three/,
  );
  await assert.rejects(
    TapDetector.open({ ...trained, templates: [[]] }),
    /Invalid/,
  );
  const d = await TapDetector.open(JSON.parse(JSON.stringify(trained)));
  assert.equal(d.frame, 0);
});
test("sample clock and FFT state are invariant to caller block sizes, including the final contact", async () => {
  const dat = scene(ambient, waves.slice(3), 113, 903, [0, 3, 6, 9, 12, 15], 2),
    expected = await detectTaps(dat.pcm, trained),
    d = await TapDetector.open(trained),
    found = [];
  for (let i = 0; i < dat.pcm.length; ) {
    const n = 1 + (i % 271);
    found.push(...d.push(dat.pcm.subarray(i, i + n)));
    i += n;
  }
  found.push(...d.finish());
  assert.deepEqual(found, expected);
  assert.deepEqual(d.finish(), []);
  assert.throws(() => d.push(new Float32Array(2)), /finished/);
  const r = match(
    dat.times,
    found.map((x) => x.time),
  );
  assert(r.tp >= dat.times.length - 1);
  assert.equal(d.frame, dat.pcm.length);
  const end = Math.round((dat.times.at(-1) + 0.018) * rate),
    tail = await detectTaps(dat.pcm.subarray(0, end), trained);
  assert(Math.abs(tail.at(-1).time - dat.times.at(-1)) < 0.025);
});
test("seven analysis bands and timestamp backtracking work at microphone sample rates", async () => {
  for (const fs of [16000, 24000, 44100, 48000, 96000]) {
    const rand = rng(8835),
      noise = Float32Array.from(
        { length: Math.ceil(fs * 1.3) },
        () => 0.001 * (rand() - 0.5),
      );
    const floor = await measureRoom(noise, fs);
    const sample = (t, amp = 0.16) =>
      t < 0 || t > 0.18
        ? 0
        : amp *
          (Math.sin(2 * Math.PI * 114 * t) +
            0.18 * Math.sin(2 * Math.PI * 985 * t)) *
          Math.exp(-t * 47);
    const clip = (offset) =>
      Float32Array.from(
        { length: Math.round(fs * 0.45) },
        (_, i) => noise[i] + sample(i / fs - 0.12, offset),
      );
    const prof = await learnTaps(floor, [0.06, 0.12, 0.19, 0.25].map(clip));
    const times = [0.2, 0.69, 1.08];
    const x = Float32Array.from(
      { length: Math.ceil(fs * 1.4) },
      (_, i) =>
        noise[i % noise.length] +
        times.reduce((a, t) => a + sample(i / fs - t), 0),
    );
    const hs = await detectTaps(x, prof);
    assert.equal(hs.length, 3, `${fs} Hz`);
    for (let i = 0; i < 3; i++) {
      assert(Math.abs(hs[i].time - times[i]) < 0.009);
      assert(hs[i].reportedFrame > hs[i].frame);
    }
  }
});
test("an untouched tabletop performance yields its four held-out contacts; fan noise alone stays quiet", async () => {
  const floor = await measureRoom(cut(raw, 0.35, 1.56), rate),
    p = await learnTaps(
      floor,
      marks["563819"].slice(0, 3).map((t) => cut(raw, t - 0.2, t + 0.25)),
    );
  const out = await detectTaps(cut(raw, 4.2, raw.length / rate), p);
  assert.equal(
    match(
      marks["563819"].slice(3).map((t) => t - 4.2),
      out.map((e) => e.time),
    ).tp,
    4,
  );
  assert.equal(out.length, 4);
  assert.equal((await detectTaps(cut(ambient, 3, 10), trained)).length, 0);
});
test("free tempo keeps half- and double-time candidates, and starts a new phrase after silence", () => {
  assert.equal(estimatePulse([0, 0.5]).state, "insufficient");
  const t = Array.from({ length: 12 }, (_, i) => 0.3 + i * 0.5),
    e = estimatePulse(t);
  assert.equal(Math.round(e.candidates[0].bpm), 120);
  for (const bpm of [60, 240])
    assert(e.candidates.some((p) => Math.abs(p.bpm - bpm) < 0.5));
  assert.equal(estimatePulse([...t, 20, 20.5]).state, "insufficient");
  assert.throws(() => estimatePulse([0, 0.5, 0.5]), /increasing/);
  assert.equal(fitCountIn([0, 0.5, 0.65, 1.5]), null);
});
test("declared count-in preserves leading rests, offbeat kicks and timing offsets at 88 and 138 BPM", () => {
  for (const bpm of [88, 138]) {
    const p = 60 / bpm,
      count = [0, 0.011, -0.009, 0.008].map((e, i) => e + i * p),
      target = [2, 4, 7, 10, 12, 15, 18, 20, 23, 26],
      taps = target.map((step, i) =>
        makeTap(4 * p + (step * p) / 4 + ((i % 3) - 1) * 0.008),
      );
    const c = refineCountIn(count, taps);
    assert(c);
    assert(Math.abs(c.bpm - bpm) < 0.5);
    const kicks = quantizeKicks(taps, c);
    assert.deepEqual(
      kicks.map((k) => k.step),
      target,
    );
    assert(kicks.every((k, i) => k.tap === taps[i]));
    const events = kickEvents(kicks, 48000, c.downbeat);
    assert(events[0].frame > 0);
    assert.deepEqual(Array.from(events[0].bytes), [153, 36, 90]);
  }
});
test("grid supports pickups, strength, swing and triplets, preserves flams and off-grid notes", () => {
  const clock = anchoredClock(120, 1),
    ts = [0.875, 1.002, 1.011, 1.06, 1.126].map(makeTap),
    k = quantizeKicks(ts, clock);
  assert.deepEqual(
    k.map((x) => x.status),
    ["snapped", "collision", "collision", "off-grid", "snapped"],
  );
  assert.equal(k[0].step, -1);
  assert.equal(quantizeKicks([makeTap(0.999)], clock)[0].step, 0);
  assert.equal(k[1].time, ts[1].time);
  assert.equal(
    quantizeKicks([makeTap(1.02)], clock, { strength: 0 })[0].time,
    1.02,
  );
  assert.equal(
    quantizeKicks([makeTap(1 + 1 / 3)], clock, { division: 2, swing: 2 / 3 })[0]
      .step,
    1,
  );
  assert.equal(
    quantizeKicks([makeTap(1 + 1 / 6)], clock, { division: 3 })[0].step,
    1,
  );
  assert.throws(
    () => quantizeKicks([], clock, { division: 3, swing: 0.7 }),
    /Invalid/,
  );
});
test("negative examples can be learned separately without mutating the positive profile", async () => {
  const keys = scaleRms(await wav("215744"), 0.019);
  const examples = Array.from({ length: 8 }, (_, i) =>
    cut(keys, i * 0.5, (i + 1) * 0.5),
  );
  const p = await learnDistractors(trained, examples);
  await assert.rejects(
    learnDistractors(trained, calibration(ambient, waves.slice(0, 3))),
    /overlap/,
  );
  assert(p.distractors.length >= 3);
  assert.equal(trained.distractors, undefined);
  const d = await TapDetector.open(p);
  assert.equal(d.sampleRate, rate);
});

test("one learned multi-finger gesture can mean one kick while every raw contact remains available", async () => {
  const raw = await wav("678902"),
    g = marks["678902_groups"];
  const quietWindows = [
    [0.65, 1.28],
    [1.8, 2.5],
    [2.92, 3.76],
  ].flatMap(([a, b]) => Array.from(cut(raw, a, b)));
  const floor = await measureRoom(Float32Array.from(quietWindows), rate);
  const calibrated = await learnTaps(
    floor,
    g.slice(0, 3).map(([a, b]) => cut(raw, a - 0.08, b + 0.1)),
  );
  assert(calibrated.roll);
  assert.equal(trained.roll, undefined);
  const hits = await detectTaps(cut(raw, 4.7, raw.length / rate), calibrated);
  const grouped = groupTaps(hits, calibrated.roll);
  assert.equal(hits.length, 14);
  assert.equal(grouped.length, 5);
  const windows = g.slice(3);
  assert(
    grouped.every(
      (t, i) => t.time + 4.7 >= windows[i][0] && t.time + 4.7 <= windows[i][1],
    ),
  );
});

test("the shipped recorded example renders its six transcribed kicks through the offline 909", async () => {
  const { readFile } = await import("node:fs/promises");
  const { OfflineDrumMachine } = await import("defuss-drum-machine/offline");
  const bytes = await readFile(
    new URL("../demo/tap-example.wav", import.meta.url),
  );
  const profile = JSON.parse(
    await readFile(
      new URL("../demo/tap-example-profile.json", import.meta.url),
    ),
  );
  const pcm = Float32Array.from(
    { length: bytes.readUInt32LE(40) / 4 },
    (_, i) => bytes.readInt16LE(44 + 4 * i) / 32768,
  );
  const taps = await detectTaps(pcm, profile),
    beat = refineCountIn(
      taps.slice(0, 4).map((t) => t.time),
      taps.slice(4),
    ),
    kicks = quantizeKicks(taps.slice(4), beat);
  assert.deepEqual(
    kicks.map((k) => k.step),
    [0, 3, 6, 8, 11, 14],
  );
  const synth = await OfflineDrumMachine.open({
    sampleRate: 48000,
    initialEvents: kickEvents(kicks, 48000, beat.downbeat),
  });
  try {
    const pcm = synth.render(96000);
    assert(pcm.left.some((x) => Math.abs(x) > 0.1));
    assert(pcm.right.some((x) => Math.abs(x) > 0.1));
  } finally {
    synth.close();
  }
});
