// The defuss-audio-processors modules (src/dap.ts): each machine's DAP build through that package's own runtime, as a
// host plays it, and its MIDI map.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { defineProcessor } from "defuss-audio-processors";
import { ACCENT808_VELOCITY, dm808Spec, dm909Spec, TRIGGERS909 } from "defuss-drum-machine/dap";

const rate = 48000;
const peak = (x, from = 0, to = x.length) => x.subarray(from, to).reduce((m, v) => Math.max(m, Math.abs(v)), 0);

for (const spec of [dm909Spec, dm808Spec]) {
  test(`${spec.name}: its DAP module imports nothing, answers the ABI and keeps its memory while it plays and resets`, async () => {
    const module = await WebAssembly.compile(await readFile(spec.wasm));
    assert.deepEqual(WebAssembly.Module.imports(module), []);
    const x = new WebAssembly.Instance(module, {}).exports;
    assert.equal(x.dap_init(rate, 2, 0), 0);
    assert.deepEqual([x.dap_param_count(), x.dap_input_channels(), x.dap_output_channels()], [spec.params.length, 0, 2]);
    // a host's views of the buffers stay valid only while the memory never grows after dap_init
    const size = x.memory.buffer.byteLength;
    for (let block = 0; block < 400; block++) {
      if (block % 50 === 0) for (let p = 0; p < 11; p++) x.dap_set(p, 100);
      x.dap_process(0, x.dap_block());
    }
    x.dap_reset();
    x.dap_process(0, x.dap_block());
    assert.equal(x.memory.buffer.byteLength, size);
  });
}

test("dm909: a trigger strikes on its frame; the hats and cymbals stay silent without their sample ROMs", async () => {
  const dm909 = defineProcessor(dm909Spec);
  const hit = (param) => dm909.render({ sampleRate: rate, frames: rate / 2, events: [{ frame: 4800, param, value: 127 }] });
  const [kick] = await hit("kick");
  assert.ok(peak(kick, 0, 4800) < 1e-3, `before the kick: ${peak(kick, 0, 4800)}`);
  assert.ok(peak(kick, 4800, 9600) > 0.1, `the kick: ${peak(kick, 4800, 9600)}`);
  for (const name of ["closedHat", "openHat", "crash", "ride"]) assert.ok(peak((await hit(name))[0]) < 1e-3, name);
  // velocity sets the accent: softer at 30
  const [soft] = await dm909.render({ sampleRate: rate, frames: rate / 2, events: [{ frame: 4800, param: "snare", value: 30 }] });
  const [hard] = await dm909.render({ sampleRate: rate, frames: rate / 2, events: [{ frame: 4800, param: "snare", value: 127 }] });
  assert.ok(peak(hard) > 1.5 * peak(soft), `snare 127 ${peak(hard)}, 30 ${peak(soft)}`);
});

test("a reset silences what sounds: the tail of a hit ends within 64 frames", async () => {
  for (const [spec, param] of [[dm909Spec, "kick"], [dm808Spec, "bd"]]) {
    const [left] = await defineProcessor(spec).render({ sampleRate: rate, frames: 9600, events: [{ frame: 0, param, value: 110 }, { frame: 4800, reset: true }] });
    // observed 2026-12-12: 0.075 (909) and 0.036 (808) at the reset, below 4e-6 from 64 frames on
    assert.ok(peak(left, 4700, 4800) > 0.01 && peak(left, 4864) < 1e-4, `${spec.name}: ${peak(left, 4700, 4800)}, ${peak(left, 4864)}`);
  }
});

test("writing a spec's defaults renders the samples the module renders untouched", async () => {
  // the host writes single precision; the boards hold double settings (0.8, not 0.8f)
  for (const spec of [dm909Spec, dm808Spec]) {
    const p = defineProcessor(spec), events = [{ frame: 100, param: spec.params[0].name, value: 100 }];
    const [plain] = await p.render({ sampleRate: rate, frames: 4800, events });
    const [written] = await p.render({ sampleRate: rate, frames: 4800, events, params: Object.fromEntries(spec.params.map((q) => [q.name, q.default])) });
    assert.ok(plain.every((v, i) => Object.is(v, written[i])), spec.name);
  }
});

test("dm808: a hit from velocity 101 up is accented and louder than at 100", async () => {
  const dm808 = defineProcessor(dm808Spec);
  const at = async (value) => (await dm808.render({ sampleRate: rate, frames: rate / 2, events: [{ frame: 4800, param: "bd", value }] }))[0];
  const plain = await at(ACCENT808_VELOCITY - 1), accented = await at(ACCENT808_VELOCITY);
  assert.ok(peak(plain, 0, 4800) < 1e-3);
  assert.ok(peak(plain) > 0.05 && peak(accented) > 1.2 * peak(plain), `bd ${peak(plain)}, accented ${peak(accented)}`);
});

// the C++ adapters index the knobs, switches and voices by these arrays, so a spec in another order would turn the wrong
// circuit; the defaults are the voice boards' power-on settings
const members = (text, from) => [...text.slice(text.indexOf(from), text.indexOf("}", text.indexOf(from))).matchAll(/&Controls::(\w+)/g)].map((m) => m[1]);
const controls = (text) => Object.fromEntries([...text.slice(text.indexOf("struct Controls"), text.indexOf("};", text.indexOf("struct Controls")))
  .matchAll(/(\w+)\s*=\s*([\d.]+|false|true)/g)].map(([, name, v]) => [name, v === "true" ? 1 : v === "false" ? 0 : Number(v)]));
test("each spec's parameters are its module's, in its order, from the voice board's settings", async () => {
  const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const [engine909, engine808, board909, board808] = await Promise.all(["native/engine.cpp", "native/dm808/engine.cpp",
    "vendor/lemus/tr909/core/voiceboard.h", "vendor/lemus808/core/voiceboard.h"].map(source));
  const names = (spec) => spec.params.map((p) => p.name);
  assert.deepEqual(names(dm909Spec).slice(TRIGGERS909.length), members(engine909, "Controls::*knobs[]"));
  assert.deepEqual(names(dm808Spec), [...board808.match(/enum class Voice[^{]*\{([^}]*)\}/)[1].split(",").map((v) => v.trim().toLowerCase()).filter((v) => v !== "count"),
    ...members(engine808, "switches[]"), ...members(engine808, "knobs[]")]);
  for (const [spec, board] of [[dm909Spec, board909], [dm808Spec, board808]]) {
    const power = controls(board);
    // every setting (all but the triggers) is a member of the board's Controls
    for (const p of spec.params.slice(11)) assert.equal(p.default, power[p.name], `${spec.name}.${p.name}`);
  }
});

test("the MIDI maps: General MIDI drum note-ons on any channel, the 808's selectors before their voices", () => {
  assert.deepEqual(dm909Spec.midi([0x99, 36, 100]), [{ param: "kick", value: 100 }]);
  assert.deepEqual(dm909Spec.midi([0x90, 46, 64]), [{ param: "openHat", value: 64 }]);
  assert.deepEqual(dm909Spec.midi([0x90, 36, 0]), []);
  assert.deepEqual(dm909Spec.midi([0x80, 36, 64]), []);
  assert.deepEqual(dm909Spec.midi([0x90, 60, 100]), []);
  assert.ok(TRIGGERS909.every((name) => dm909Spec.params.some((p) => p.name === name)));
  assert.deepEqual(dm808Spec.midi([0x90, 36, 90]), [{ param: "bd", value: 90 }]);
  assert.deepEqual(dm808Spec.midi([0x93, 64, 90]), [{ param: "lc", value: 1 }, { param: "lt", value: 90 }]);
  assert.deepEqual(dm808Spec.midi([0x90, 43, 90]), [{ param: "lc", value: 0 }, { param: "lt", value: 90 }]);
  assert.deepEqual(dm808Spec.midi([0xb0, 64, 127]), []);
});
