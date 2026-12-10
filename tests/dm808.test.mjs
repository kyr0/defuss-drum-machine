import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Offline808 } from "defuss-drum-machine/offline";
import { Live808 } from "defuss-drum-machine/live";
import { ACCENT808, KNOBS808, REAR808, STOCK808_SHA1, VOICES808 } from "defuss-drum-machine/dm808";
import { createHash } from "node:crypto";

const rate = 48000;
const options = {sampleRate: rate, oversampling: "1x"};
const hit = (voice, accent = false) => ({type: "hit", voice, accent});
const field = (name, value) => ({type: "panel", name, value});
const peak = (a) => a.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
const pcm = async (variant, sizes) => {
  const d = await Offline808.open({...options, variant});
  try {
    d.schedule([{frame: 17, command: hit("bd", true)}, {frame: 999, command: hit("sd")},
      {frame: 999, command: hit("cp")}, {frame: 2000, command: {type:"switch", name:"ma", on:true}},
      {frame: 2000, command: hit("cp")}]);
    const samples = new Float32Array(2 * sizes.reduce((n, size) => n + size, 0));
    let offset = 0;
    for (const n of sizes) {
      d.renderInto(samples.subarray(offset, offset + 2 * n), n);
      offset += 2 * n;
    }
    assert.equal(d.frame, samples.length / 2);
    return samples;
  } finally { d.close(); }
};

test("808 public offline and live entries; frame scheduling and SIMD/scalar parity", async () => {
  assert.equal(Offline808, (await import("defuss-drum-machine")).Offline808);
  assert.equal(Live808, (await import("defuss-drum-machine/dm808")).Live808);
  const a = await pcm("scalar", [4096]);
  const b = await pcm("simd", [7,10,1,100,883,999,1,129,1966]);
  assert(peak(a) > .01);
  assert.deepEqual(b, a);
  for (let i = 0; i < a.length; i += 2) assert.equal(a[i], a[i + 1]);
});

test("808 renders all eleven jacks, five alternate circuits and knobs", async () => {
  for (let i = 0; i < VOICES808.length; i++) {
    const voice = VOICES808[i];
    const d = await Offline808.open({...options, outputJack: voice});
    try {
      for (const knob of KNOBS808) d.send({type:"knob", knob, value:.64});
      d.send(hit(voice, true));
      assert(peak(d.render(2400)) > .0001, voice);
      const alt = ["lc", "mc", "hc", "cl", "ma"][i - 2];
      if (alt) {
        d.send({type:"switch", name:alt, on:true});
        d.send(hit(voice));
        assert(peak(d.render(2400)) > .0001, alt);
      }
    } finally { d.close(); }
  }
});

async function playController(firmware) {
  const d = await Offline808.open({...options, firmware});
  try {
    const masks = [ACCENT808 | 1, 2, 4, 8];
    d.send({type:"pattern", slot:0, variation:0, first:masks, prescale:2});
    const ram = d.saveRam();
    assert.equal(ram.length, 4096);
    assert(ram.every((b) => b < 16));
    d.send(field("tempo", 120));
    d.render(9600); // settle the boot scan before starting the DIN transport
    d.send(field("run", 1));
    const hits = [];
    let last = d.panel().pulses, level = 0;
    while (d.frame < 41900) {
      level = Math.max(level, peak(d.render(128)));
      const p = d.panel();
      if (p.pulses !== last) {
        assert.equal(p.pulses, ++last);
        hits.push({frame:d.frame, mask:p.lastTriggerMask});
      }
    }
    assert.deepEqual(hits.map((h) => h.mask), [...masks, masks[0], masks[1]]);
    for (let i = 1; i < hits.length; i++) assert(Math.abs(hits[i].frame - hits[i - 1].frame - 6000) < 280);
    assert(level > .01);
    const panel = d.panel();
    assert.equal(panel.leds.length, 20);
    assert(panel.leds.every((v) => v >= 0 && v <= 1));
    const saved = d.saveRam();
    d.send({type:"pattern", slot:0, variation:0, first:[0]});
    assert.notDeepEqual(d.saveRam(), saved);
    d.loadRam(saved);
    assert.deepEqual(d.saveRam(), saved);
    return {firmware:d.firmware, hits};
  } finally { d.close(); }
}

test("open 2048-byte controller reads the board RAM and drives physical trigger latches at tempo", async () => {
  assert.equal((await playController()).firmware, "open");
});
test("user-supplied stock mask ROM boots and sequences the same pattern as the open ROM", {
  skip: !process.env.DM808_ROM && "set DM808_ROM to a local 2,048-byte stock controller",
}, async () => {
  const bytes = new Uint8Array(await readFile(process.env.DM808_ROM));
  assert.equal(createHash("sha1").update(bytes).digest("hex"), STOCK808_SHA1);
  const original = await playController(bytes);
  const open = await playController();
  assert.equal(original.firmware, "stock");
  for (let i = 0; i < original.hits.length; i++) {
    assert.equal(original.hits[i].mask, open.hits[i].mask);
    assert(Math.abs(original.hits[i].frame - open.hits[i].frame) <= 256);
  }
});

test("808 validates an entire schedule before enqueueing, copies pattern data, rejects bad RAM", async () => {
  for (const bad of [{sampleRate:8000}, {firmware:new Uint8Array(8)}, {outputJack:"invalid"},
    {ram:new Uint8Array(2048)}, {variant:"parallel"}, {oversampling:"bogus"}])
    await assert.rejects(Offline808.open({...options, ...bad}));
  const d = await Offline808.open(options);
  try {
    assert.throws(() => d.schedule([{frame:0,command:field("reset",0)}, {frame:1,command:field("tempo",401)}]));
    const masks = [1,2,4,8];
    d.schedule([{frame:0,command:{type:"pattern",slot:0,variation:1,first:masks}}]);
    masks[0] = 0x1000;
    d.render(2);
    const cells = d.saveRam();
    assert.throws(() => d.loadRam(new Uint8Array(4096).fill(16)));
    assert.deepEqual(d.saveRam(), cells);
    d.schedule([{frame:0,command:hit("bd",true)}]);
    assert(peak(d.render(2048)) > .01);
    assert.equal(d.lateEvents, 1);
    d.schedule([{frame:d.frame,command:field("reset",0)}]);
    d.clear();
    assert(peak(d.render(128)) > .001);
    d.send(field("reset",0));
    assert.equal(peak(d.render(64)), 0);
    assert.throws(() => d.renderInto(new Float32Array(3)));
    assert.throws(() => d.renderInto(new Float32Array(4), 3));
  } finally { d.close(); }
  d.close();
  assert.throws(() => d.render(1), /closed/);
  assert.throws(() => d.saveRam(), /closed/);
});

test("logical trigger jacks retain sample timestamps across partial renders", async () => {
  const d = await Offline808.open({...options, captureOutputs:true});
  try {
    d.schedule([{frame:17, command:hit("cb", true)}, {frame:505, command:hit("cp")}]);
    const edges = [];
    for (const n of [17,1,487,480,500]) {
      d.render(n);
      const result = d.readRearOutputs();
      assert.equal(result.lost, 0);
      edges.push(...result.transitions);
    }
    const pin = (mask) => {
      let high = false;
      return edges.flatMap((e) => {
        const next = Boolean(e.mask & mask);
        if (next === high) return [];
        high = next;
        return [e.frame];
      });
    };
    assert.deepEqual(pin(REAR808.cowbell), [17,977]);
    assert.deepEqual(pin(REAR808.accent), [17,977]);
    assert.deepEqual(pin(REAR808.clapMaracas), [505,1465]);
    assert.equal(d.readRearOutputs().transitions.length, 0);
  } finally { d.close(); }
});
