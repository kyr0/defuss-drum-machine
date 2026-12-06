import { performance } from "node:perf_hooks";
import { cpuUsage, versions } from "node:process";
import { cpus } from "node:os";
import { existsSync } from "node:fs";
import { OfflineDrumMachine } from "../dist/offline.js";
import { originals, score, testSamples } from "../tests/fixtures.mjs";
const real = await originals(),
  rate = 48000;
const roms = real ?? testSamples(),
  options = { sampleRate: rate, roms, allowCustomSampleRoms: !real };
const rounded = (x) => Math.round(x * 100) / 100;
console.log(
  JSON.stringify({
    runtime: versions.node,
    v8: versions.v8,
    cpu: cpus()[0]?.model,
    rate,
    input: real
      ? "v4 + stock IC69/62/54 + v1 factory RAM"
      : "generated sample ROMs, voice mode",
    blockFrames: 512,
  }),
);
function measure(s) {
  const block = 512,
    left = new Float32Array(block),
    right = new Float32Array(block),
    durations = [];
  const total = 4 * rate,
    start = performance.now(),
    cpu = cpuUsage();
  let sum = 0;
  for (let offset = 0; offset < total; offset += block) {
    const n = Math.min(block, total - offset),
      t = performance.now();
    s.renderInto(left, right, n);
    durations.push(performance.now() - t);
    sum += left[0];
  }
  const elapsed = performance.now() - start,
    used = cpuUsage(cpu);
  durations.sort((a, b) => a - b);
  return {
    wallMs: rounded(elapsed),
    speed: rounded(4000 / elapsed),
    cpuMs: rounded((used.user + used.system) / 1000),
    p99BlockMs: rounded(durations[Math.ceil(0.99 * durations.length) - 1]),
    maxBlockMs: rounded(durations.at(-1)),
    sum: rounded(sum),
  };
}
for (const variant of ["scalar", "simd", "parallel"]) {
  const s = await OfflineDrumMachine.open({ ...options, variant });
  try {
    s.schedule(score(rate, 3));
    s.render(2 * rate); // first complete bar warms the engine and starts the cymbal tails
    console.log(JSON.stringify({ variant, workload: "dense", ...measure(s) }));
  } finally {
    s.close();
  }
}
if (real) {
  const s = await OfflineDrumMachine.open({ ...options, variant: "simd" });
  try {
    s.render(2 * rate);
    const before = s.panel().changedLatchWrites;
    const result = measure(s);
    console.log(
      JSON.stringify({
        variant: "simd",
        workload: "idle firmware",
        latchChanges: s.panel().changedLatchWrites - before,
        ...result,
      }),
    );
  } finally {
    s.close();
  }
}

const profileBase = new URL("../build/cpu-profile/", import.meta.url);
if (real && existsSync(new URL("dm909-simd.wasm", profileBase))) {
  const s = await OfflineDrumMachine.open({
    ...options,
    variant: "simd",
    assetBase: profileBase,
  });
  try {
    s.schedule(score(rate, 3));
    s.render(2 * rate);
    const before = s.panel().changedLatchWrites;
    const result = measure(s);
    console.log(
      JSON.stringify({
        variant: "simd",
        workload: "dense firmware, circuit render omitted",
        latchChanges: s.panel().changedLatchWrites - before,
        ...result,
      }),
    );
  } finally {
    s.close();
  }
}
