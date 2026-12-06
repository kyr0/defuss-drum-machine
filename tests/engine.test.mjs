import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  OfflineDrumMachine,
  identifyRom,
  ROM_SPECS,
} from "defuss-drum-machine/offline";
import { LiveDrumMachine } from "defuss-drum-machine/live";
import {
  hit,
  notes,
  originals,
  peak,
  score,
  testSamples,
} from "./fixtures.mjs";
const rate = 48000;
const original = await originals();
const open = (extra = {}) =>
  OfflineDrumMachine.open({ sampleRate: rate, ...extra });

test("separate package exports and all three shipping Wasm modules load", async () => {
  assert.equal(typeof LiveDrumMachine.open, "function");
  for (const variant of ["scalar", "simd", "parallel"]) {
    const bytes = await readFile(
      new URL("../engines/dm909-" + variant + ".wasm", import.meta.url),
    );
    assert(WebAssembly.validate(bytes));
    const s = await open({ variant });
    try {
      assert.equal(s.variant, variant);
      assert.equal(s.render(0).right.length, 0);
    } finally {
      s.close();
    }
    assert.throws(() => s.render(1), /closed/);
  }
});
test("reject malformed inputs before playback", async () => {
  await assert.rejects(open({ sampleRate: 0 }), /sampleRate/);
  await assert.rejects(open({ variant: "other" }), /variant/);
  await assert.rejects(open({ roms: { hihat: new Uint8Array(4) } }), /32768/);
  await assert.rejects(
    open({ roms: { crash: new Uint8Array(32768) } }),
    /hash/,
  );
  await assert.rejects(
    open({
      roms: { firmware: new Uint8Array(8192) },
      allowCustomSampleRoms: true,
    }),
    /hash/,
  );
  await assert.rejects(open({ ram: new Uint8Array(8192) }), /firmware/);
});
test("audio-frame scheduling, small render buffers, copy ownership and atomic batches", async () => {
  const events = [hit(137, 36), hit(4017, 38), hit(7481, 39)];
  const a = await open(),
    b = await open();
  try {
    assert.throws(
      () => a.schedule([hit(0, 51), { frame: -1, bytes: Uint8Array.of(0xf8) }]),
      /frame/,
    );
    const packet = Buffer.from(events[0].bytes);
    a.schedule([{ frame: 137, bytes: packet }]);
    packet.fill(0);
    a.schedule(events.slice(1));
    b.schedule(events);
    const expected = b.render(14001);
    const left = new Float32Array(expected.left.length),
      right = new Float32Array(left.length);
    for (let i = 0; i < left.length; i += 113)
      a.renderInto(left.subarray(i, i + 113), right.subarray(i, i + 113));
    assert.equal(a.frame, left.length);
    assert.deepEqual(left, expected.left);
    assert.deepEqual(right, expected.right);
    assert(peak(left) > 0.15);
    a.schedule([hit(0, 36)]);
    a.render(1);
    assert.equal(a.lateEvents, 1);
    a.schedule([hit(a.frame + 5, 37)]);
    a.clear();
    assert.throws(() => a.saveRam(), /firmware/);
    assert.throws(
      () => a.schedule([{ frame: a.frame, key: "start", down: true }]),
      /firmware/,
    );
    assert.throws(
      () => a.renderInto(new Float32Array(2), new Float32Array(1)),
      /Short/,
    );
  } finally {
    a.close();
    b.close();
  }
});
test("scalar, SIMD and parallel agree on all eleven instruments and custom hardware ROMs", async () => {
  const roms = testSamples(),
    events = notes.map((n, i) => hit(31 + 1300 * i, n, 70 + i * 5));
  events.push(
    { frame: 321, knob: "bdDecay", value: 0.85 },
    { frame: 7305, knob: "sdTone", value: 0.18 },
  );
  const outputs = [];
  for (const variant of ["scalar", "simd", "parallel"]) {
    const s = await open({
      roms,
      variant,
      allowCustomSampleRoms: true,
      initialEvents: events,
    });
    try {
      outputs.push(s.render(22000));
    } finally {
      s.close();
    }
  }
  assert.deepEqual(outputs[0], outputs[1]);
  assert.deepEqual(outputs[0], outputs[2]);
  assert(outputs[0].left.every(Number.isFinite));
  assert(peak(outputs[0].left) > 0.1);
});
test("each hardware sample slot reaches its own voice; open and closed hats share IC69", async () => {
  const payloads = testSamples(),
    slots = [
      ["hihat", 42],
      ["hihat", 46],
      ["crash", 49],
      ["ride", 51],
    ];
  const audible = [];
  for (const [slot, note] of slots) {
    const s = await open({
      roms: { [slot]: payloads[slot] },
      allowCustomSampleRoms: true,
    });
    const empty = await open();
    try {
      const events = [hit(50, note, 110)];
      s.schedule(events);
      empty.schedule(events);
      const full = s.render(8000).left,
        missing = empty.render(8000).left;
      const diff = full.map((x, i) => x - missing[i]);
      assert(peak(diff) > 0.03, slot + " produced no sample signal");
      audible.push(full);
    } finally {
      s.close();
      empty.close();
    }
  }
  assert.notDeepEqual(audible[0], audible[1]);
});
test("1x and reference are selectable and keep the output clock", async () => {
  for (const sampleRate of [32000, 44100, 48000, 96000]) {
    const s = await open({
      sampleRate,
      oversampling: "1x",
      initialEvents: [hit(0, 36)],
    });
    try {
      const x = s.render(4096).left;
      assert.equal(s.frame, 4096);
      assert(x.every(Number.isFinite));
      assert(peak(x) > 0.02);
    } finally {
      s.close();
    }
  }
});
test(
  "v4, v1 factory RAM, panel sequencing and both stereo channels",
  { skip: !original },
  async () => {
    for (const [key, bytes] of Object.entries(original))
      assert.equal(await identifyRom(bytes), key);
    await assert.rejects(
      open({ roms: { firmware: original.factory } }),
      /hash/,
    );
    const a = await open({ roms: original }),
      b = await open({
        roms: { firmware: original.firmware },
        ram: a.saveRam(),
      });
    try {
      assert(a.firmware);
      assert.equal(a.saveRam().length, 8192);
      const copy = a.saveRam();
      copy.fill(0);
      assert.notDeepEqual(copy, a.saveRam());
      assert.deepEqual(b.saveRam(), a.saveRam());
      a.schedule([
        { frame: 0, key: "track1", down: true },
        { frame: 4800, key: "track1", down: false },
        { frame: 14400, key: "start", down: true },
        { frame: 19200, key: "start", down: false },
      ]);
      const out = a.render(rate * 1.25);
      assert(a.panel().changedLatchWrites > 10);
      assert(peak(out.left) > 0.1);
      assert(peak(out.right) > 0.1);
      assert.equal(a.panel().leds.length, 40);
      b.schedule(score(rate));
      b.render(24000);
      assert(b.panel().changedLatchWrites > 0);
    } finally {
      a.close();
      b.close();
    }
  },
);
test("seven analog voices sound independently without ROM images", async () => {
  const traces = [];
  for (const note of [36, 38, 43, 47, 50, 37, 39]) {
    const s = await open({ variant: "simd" });
    s.send(Uint8Array.of(0x99, note, 100));
    try {
      const pcm = s.render(4800).left;
      assert(peak(pcm) > 0.025);
      traces.push(Buffer.from(pcm.buffer).toString("base64"));
    } finally {
      s.close();
    }
  }
  assert.equal(new Set(traces).size, 7);
});
test("concurrent instances own their ROMs, voices and clocks", async () => {
  const [a, b] = await Promise.all([
    open({ variant: "parallel" }),
    open({ variant: "simd" }),
  ]);
  try {
    a.send(Uint8Array.of(0x99, 36, 108));
    assert(peak(a.render(4096).left) > 0.1);
    assert.equal(b.frame, 0);
    assert(peak(b.render(4096).left) < 0.005);
    a.close();
    b.send(Uint8Array.of(0x99, 38, 108));
    assert(peak(b.render(4096).left) > 0.05);
  } finally {
    a.close();
    b.close();
  }
});
