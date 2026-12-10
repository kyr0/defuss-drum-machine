// Measure the cost of a 128-frame quantum as used by the live audio ring.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { cpus } from "node:os";
import { wasi } from "../dist/wasm.js";

const rate = 48000, frames = 128, warmBlocks = 375;
const deadlineMs = 1000 * frames / rate;
const voices = [0, 1, 6, 9, 7, 10, 5, 8];
const pattern = Uint16Array.from({length: 16}, (_, step) =>
  (1 << voices[step % voices.length]) | (1 << 10) | (1 << 11));
const rom = await readFile(new URL("../engines/dm808-free.bin", import.meta.url));
console.log(JSON.stringify({ node: process.version, cpu: cpus()[0]?.model, rate, frames, deadlineMs }));

for (const variant of ["simd", "scalar"]) {
  const wasm = await readFile(new URL("../engines/dm808-" + variant + ".wasm", import.meta.url));
  let api;
  const { instance } = await WebAssembly.instantiate(wasm, {
    wasi_snapshot_preview1: wasi(() => api.memory.buffer),
  });
  api = instance.exports;
  api._initialize();
  for (const hostRate of [false, true]) {
    const start = performance.now();
    const h = api.dm808_create(rate);
    assert.ok(h);
    const ptr = api.dm808_alloc(Math.max(frames * 8, rom.length));
    assert.ok(ptr);
    try {
      if (hostRate) assert.equal(api.dm808_event(h, 4, 0, 0, 1), 1);
      new Uint8Array(api.memory.buffer, ptr, rom.length).set(rom);
      assert.equal(api.dm808_rom(h, ptr, rom.length), 1);
      new Uint16Array(api.memory.buffer, ptr, pattern.length).set(pattern);
      assert.equal(api.dm808_pattern(h, 0, 0, ptr, 16, 0, 2), 1);
      const setupMs = performance.now() - start;
      const times = [];
      for (let i = 0; i < warmBlocks * 2; i++) {
        const begin = performance.now();
        // The CPU has finished booting before the transport starts.
        if (i === 40) assert.equal(api.dm808_event(h, 3, 6, 0, 1), 1);
        assert.equal(api.dm808_render(h, frames, ptr), frames);
        if (i >= warmBlocks) times.push(performance.now() - begin);
      }
      assert(api.dm808_pulses(h) >= 14, "sequencer did not drive the benchmark");
      const meanMs = times.reduce((a, b) => a + b) / times.length;
      times.sort((a, b) => a - b);
      console.log(JSON.stringify({ variant, oversampling: hostRate ? "1x" : "reference", setupMs,
        realtimeFactor: deadlineMs / meanMs, p95Ms: times[Math.floor(times.length * 0.95)], maxMs: times.at(-1) }));
    } finally {
      api.dm808_free(ptr);
      api.dm808_destroy(h);
    }
  }
}
