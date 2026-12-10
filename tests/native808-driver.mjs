// Feed the release reactor with the same sample-addressed commands as the native driver.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { wasi } from "../dist/wasm.js";

const [variant, directory] = process.argv.slice(2);
const scenarios = JSON.parse(await readFile(directory + "/cases.json", "utf8"));
const binary = await readFile(new URL("../engines/dm808-" + variant + ".wasm", import.meta.url));
let api;
const result = await WebAssembly.instantiate(binary, {
  wasi_snapshot_preview1: wasi(() => api.memory.buffer),
});
api = result.instance.exports;
api._initialize();

// The scale's top bit stands for "no second part". A populated second part at eight
// clocks must therefore retain zero in that bit, including both 16-step parts.
const writer = api.dm808_create(44100);
assert.ok(writer);
const storage = api.dm808_alloc(4096);
assert.ok(storage);
try {
  for (const [part2, length, scale] of [[16, 0, 0], [1, 1, 0], [0, 0, 8]]) {
    new Uint16Array(api.memory.buffer, storage, 32).fill(1);
    assert.equal(api.dm808_pattern(writer, 0, 0, storage, 16, part2, 0), 1);
    assert.equal(api.dm808_ram(writer, storage, 0), 4096);
    const ram = new Uint8Array(api.memory.buffer, storage, 4096);
    assert.deepEqual([ram[0xc00], ram[0xd00], ram[0xe00]], [0, length, scale]);
  }
} finally {
  api.dm808_free(storage);
  api.dm808_destroy(writer);
}

for (const { name, rate, frames, events, program, split } of scenarios) {
  const h = api.dm808_create(rate);
  assert.ok(h);
  const buffer = api.dm808_alloc(Math.max(frames * 8, 4096));
  const result = new Float32Array(frames * 2);
  try {
    if (program.length) {
      const rom = new Uint8Array(api.memory.buffer, buffer, 2048);
      rom.fill(0);
      rom.set(program);
      assert.equal(api.dm808_rom(h, buffer, 2048), 1);
    }
    let at = 0;
    for (const [time, action, ...args] of events.concat([[frames, "end"]])) {
      while (at < time) {
        const n = Math.min(time - at, split);
        assert.equal(api.dm808_render(h, n, buffer), n);
        result.set(new Float32Array(api.memory.buffer, buffer, 2 * n), 2 * at);
        at += n;
      }
      if (action === "jack") assert.equal(api.dm808_jack(h, args[0]), 1);
      if (action === "event") assert.equal(api.dm808_event(h, ...args), 1);
    }
    await writeFile(directory + "/" + variant + "-" + name + ".f32", new Uint8Array(result.buffer));
    await writeFile(directory + "/" + variant + "-" + name + ".json", JSON.stringify({
      pulses: api.dm808_pulses(h), mask: api.dm808_last_mask(h),
      leds: Array.from({ length: 20 }, (_, i) => api.dm808_led(h, i)),
    }));
  } finally {
    api.dm808_free(buffer);
    api.dm808_destroy(h);
  }
}
