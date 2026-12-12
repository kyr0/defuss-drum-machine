// Clean-consumer e2e: `make e2e` copies this file into a fresh project that installed the packed tarball, so every
// import below resolves through the published `exports` map, never through this source tree.
// Usage: node consumer.mjs <output-dir>
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { versions } from "node:process";
import { Offline808, OfflineDrumMachine, NOTES } from "defuss-drum-machine/offline";
import {
  detectTaps,
  kickEvents,
  quantizeKicks,
  refineCountIn,
} from "defuss-drum-machine/tapping";
// the defuss-audio-processors producers, through that package (the optional peer the consumer installs)
import { defineProcessor } from "defuss-audio-processors";
import { dm808Spec, dm909Spec } from "defuss-drum-machine/dap";
import { figures909 } from "defuss-drum-machine/dap/ui";

const out = process.argv[2];
if (!out) throw new Error("usage: node consumer.mjs <output-dir>");
await mkdir(out, { recursive: true });
// The package root inside node_modules; demo assets ship in the tarball (package.json `files`).
const pkg = new URL("../", import.meta.resolve("defuss-drum-machine/offline"));
const { encodeWav } = await import(new URL("demo/wav.js", pkg).href);
const { version } = JSON.parse(await readFile(new URL("package.json", pkg)));
const rate = 48000;
const peak = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const sha256 = (...arrays) => {
  const h = createHash("sha256");
  for (const a of arrays) h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  return h.digest("hex");
};

// Every shipped Wasm module renders the same kick; VERIFICATION.md claims byte-identical output across variants.
const variants = {};
for (const variant of ["scalar", "simd", "parallel"]) {
  const drums = await OfflineDrumMachine.open({
    sampleRate: rate,
    variant,
    initialEvents: [{ frame: 0, bytes: Uint8Array.of(0x99, NOTES.kick, 112) }],
  });
  try {
    assert.equal(drums.variant, variant);
    const { left, right } = drums.render(8192);
    assert(peak(left) > 0.1 && peak(right) > 0.1, `${variant}: kick is silent`);
    variants[variant] = { peak: peak(left), sha256: sha256(left, right) };
  } finally {
    drums.close();
  }
}
const hashes = new Set(Object.values(variants).map((v) => v.sha256));
assert.equal(hashes.size, 1, `variants disagree: ${JSON.stringify(variants)}`);

// The shipped tap recording through /tapping into /offline, as the demo's "Try recorded example" does.
const bytes = await readFile(new URL("demo/tap-example.wav", pkg));
const profile = JSON.parse(await readFile(new URL("demo/tap-example-profile.json", pkg)));
const mono = Float32Array.from(
  { length: bytes.readUInt32LE(40) / 4 },
  (_, i) => bytes.readInt16LE(44 + 4 * i) / 32768,
);
const taps = await detectTaps(mono, profile);
const beat = refineCountIn(taps.slice(0, 4).map((t) => t.time), taps.slice(4));
const kicks = quantizeKicks(taps.slice(4), beat);
assert.deepEqual(kicks.map((k) => k.step), [0, 3, 6, 8, 11, 14]);
const synth = await OfflineDrumMachine.open({
  sampleRate: rate,
  initialEvents: kickEvents(kicks, rate, beat.downbeat),
});
let bar;
try {
  bar = synth.render(2 * rate);
} finally {
  synth.close();
}
assert(peak(bar.left) > 0.1, "tapped kicks are silent");
await writeFile(join(out, "tap-example-kicks.wav"), new Uint8Array(encodeWav(bar.left, bar.right, rate)));

const drums808 = await Offline808.open({sampleRate:rate});
let pcm808;
try {
  assert.equal(drums808.firmware, "open");
  drums808.send({type:"hit", voice:"bd", accent:true});
  pcm808 = drums808.render(8192);
  assert(peak(pcm808) > .01);
  assert.equal(drums808.saveRam().length, 4096);
} finally { drums808.close(); }

// each machine as a DAP producer: a General MIDI note's trigger strikes at its frame, through the host's runtime
const dap = {};
for (const spec of [dm909Spec, dm808Spec]) {
  const [{ param, value }] = spec.midi([0x99, 36, 100]).slice(-1);
  const [left] = await defineProcessor(spec).render({ sampleRate: rate, frames: rate / 4, events: [{ frame: 2400, param, value }] });
  assert(peak(left.subarray(0, 2400)) < 1e-3 && peak(left) > .02, `${spec.name} ${peak(left)}`);
  dap[spec.name] = { param, peak: peak(left) };
}
assert(figures909("v").includes('data-event="kick"'));

const summary = {
  dap,
  dm808: {frames: pcm808.length / 2, peak:peak(pcm808), sha256:sha256(pcm808)},
  at: new Date().toISOString(),
  package: `defuss-drum-machine@${version}`,
  node: versions.node,
  variants,
  tapSteps: kicks.map((k) => k.step),
  tapWav: { frames: bar.left.length, rate, peak: peak(bar.left) },
};
await writeFile(join(out, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify(summary));
