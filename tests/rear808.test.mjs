// Exercise the release ABI directly, including unaligned little-endian event records.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { wasi } from "../dist/wasm.js";

async function open(variant, rate = 48000) {
  let api;
  const binary = await readFile(new URL(`../engines/dm808-${variant}.wasm`, import.meta.url));
  const module = await WebAssembly.instantiate(binary, { wasi_snapshot_preview1: wasi(() => api.memory.buffer) });
  api = module.instance.exports;
  api._initialize();
  const h = api.dm808_create(rate), ptr = api.dm808_alloc(4096 * 8);
  assert.ok(h && ptr);
  return {
    api, h,
    close() { api.dm808_free(ptr); api.dm808_destroy(h); },
    event(op, a, b, value) { assert.equal(api.dm808_event(h, op, a, b, value), 1); },
    set(contact, down) { this.event(3, contact, 0, Number(down)); },
    hit(voice, accent = false) { this.event(0, voice, Number(accent), 0); },
    enable(on = true) { assert.equal(api.dm808_io_enable(h, Number(on)), 1); },
    run(frames) {
      while (frames > 0) {
        const n = Math.min(4096, frames);
        assert.equal(api.dm808_render(h, n, ptr), n);
        frames -= n;
      }
    },
    rom(program) {
      const rom = new Uint8Array(api.memory.buffer, ptr, 2048);
      rom.fill(0); rom.set(program);
      assert.equal(api.dm808_rom(h, ptr, 2048), 1);
    },
    read(capacity = 1024) {
      const n = api.dm808_io_read(h, ptr + 1, capacity);
      assert.ok(n >= 0 && n <= capacity);
      const view = new DataView(api.memory.buffer, ptr + 1, n * 12);
      return Array.from({ length: n }, (_, i) =>
        [Number(view.getBigUint64(12 * i, true)), view.getUint32(12 * i + 8, true)]);
    },
  };
}

for (const variant of ["scalar", "simd"]) {
  test(`808 ${variant}: nominal 20 ms rear triggers, shared CP/MA pin and absolute sample clock`, async t => {
    const d = await open(variant, 44100);
    t.after(() => d.close());
    d.set(10, true); // DIN input: both outgoing DIN lines are undriven.
    d.hit(6);
    d.run(900);
    assert.deepEqual(d.read(), []); // capture defaults to off
    d.enable();
    d.hit(7, true); d.hit(6);
    d.run(800);
    d.event(2, 4, 1, 0); // maracas uses the same rear pin as hand clap
    d.hit(6);
    d.run(900);
    assert.deepEqual(d.read(1), [[900, 7]]);
    assert.deepEqual(d.read(), [[1782, 2], [2582, 0]]); // an overlapping CP/MA pulse extends that gate
    d.hit(6); d.run(5);
    d.set(14, false); d.run(5000);
    d.set(14, true); d.hit(7); d.run(883);
    assert.deepEqual(d.read(), [[2600, 2], [2605, 0], [7605, 1], [8487, 0]]);
    assert.equal(d.api.dm808_io_lost(d.h), 0);
    assert.equal(d.api.dm808_io_read(d.h, 0, 0), 0);
    assert.equal(d.api.dm808_io_read(d.h, 0, 1), -1);
  });

  test(`808 ${variant}: DIN start hold, free-running 24 PPQN, clock direction and start pedal edges`, async t => {
    const d = await open(variant);
    t.after(() => d.close());
    d.enable();
    d.set(15, true); d.set(15, true); d.run(2100);
    const events = d.read();
    assert.deepEqual(events.map(([, pins]) => pins), [8, 24, 8, 24, 8]);
    // The 9 ms startup hold ends on sample 431. Each subsequent half-cycle is 500 samples at 120 BPM.
    assert.ok(Math.abs(events[1][0] - 431) <= 1);
    assert.deepEqual(events.slice(2).map(([time], i) => time - events[i + 1][0]), [500, 500, 500]);
    d.set(15, false); d.run(1);
    assert.deepEqual(d.read(), []);
    d.set(15, true); d.run(1);
    assert.deepEqual(d.read(), [[2101, 0]]); // next closure stops
    d.run(1000);
    assert.deepEqual(d.read().map(([, pins]) => pins), [16, 0]); // clock still oscillates while stopped
    d.set(10, true); d.set(15, false); d.run(1);
    d.set(15, true); d.set(11, true); d.run(3000);
    assert.deepEqual(d.read(), []);
    d.set(10, false); d.run(1000);
    assert.ok(d.read().every(([, pins]) => !(pins & 8))); // pedal in sync-input mode did not toggle internal RUN
  });

  test(`808 ${variant}: CPU port triggers and parallel panel/foot fill contacts`, async t => {
    const d = await open(variant);
    t.after(() => d.close());
    d.set(10, true); d.enable();
    // PD=8 (CB), PE=1 (CP), PF=8 (AC); set PI2, lower it, loop without a second pulse.
    d.rom([0x83, 0x98, 0x0e, 0x91, 0x44, 0x85, 0x98, 0x0e, 0x88, 0x72, 0x00, 0x62, 0xcc]);
    d.run(1100);
    const gate = d.read();
    assert.deepEqual(gate.map(([, mask]) => mask), [7, 0]);
    assert.equal(gate[1][0] - gate[0][0], 960);

    // PH=15 opens the status buffer. Copy PA to PF then pulse PI2:
    // PA1 (fill) appears on the SD bit of the last CPU trigger, visible through the normal board ABI.
    d.rom([0x87, 0x9f, 0x0e, 0x40, 0x85, 0x0e, 0x88, 0x72, 0x00, 0x62, 0xa0, 0x03]);
    for (const [which, level, expected] of [[7,1,1],[16,1,1],[7,0,1],[16,0,0],[16,1,1],[7,1,1],[16,0,1],[7,0,0]]) {
      d.set(which, level); d.run(128);
      assert.equal((d.api.dm808_last_mask(d.h) >> 1) & 1, expected);
    }
  });

  test(`808 ${variant}: bounded capture retains the newest 1024 transitions and counts losses`, async t => {
    const d = await open(variant);
    t.after(() => d.close());
    d.enable();
    for (let frame = 0; frame < 1100; ++frame) { d.set(6, frame % 2 === 0); d.run(1); }
    assert.equal(d.api.dm808_io_lost(d.h), 76);
    const retained = [...d.read(256), ...d.read()];
    assert.equal(retained.length, 1024);
    assert.deepEqual(retained[0], [76, 8]);
    assert.deepEqual(retained.at(-1), [1099, 0]);
    assert.deepEqual(d.read(), []);
    d.enable(false); d.run(5000);
    assert.deepEqual(d.read(), []);
    assert.equal(d.api.dm808_io_lost(d.h), 76);
  });
}
