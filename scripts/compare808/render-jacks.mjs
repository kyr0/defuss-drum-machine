/** Render isolated jack signals from the shipped WebAssembly reactor, at the exact requested controls. */
import { readFile, writeFile } from "node:fs/promises";
import { wasi } from "../../dist/wasm.js";

const [modulePath, manifest, directory] = process.argv.slice(2);
if (!directory) throw new Error("Usage: node render-jacks.mjs MODULE MANIFEST OUT_DIRECTORY");
const module = await WebAssembly.compile(await readFile(modulePath));
const records = JSON.parse(await readFile(manifest, "utf8"));
let api;
const instance = await WebAssembly.instantiate(module, {
  wasi_snapshot_preview1: wasi(() => api.memory.buffer),
});
api = instance.exports;
api._initialize();

const block = 512;
const buffer = api.dm808_alloc(block * 2 * Float32Array.BYTES_PER_ELEMENT);
if (!buffer) throw new Error("Cannot allocate the board's output buffer");
function check(value, action) {
  if (value !== 1) throw new Error(`${action} returned ${value}`);
}
function render(board, frames, capture) {
  let index = 0;
  while (index < frames) {
    const n = Math.min(block, frames - index);
    if (api.dm808_render(board, n, buffer) !== n) throw new Error("Incomplete board render");
    if (capture) {
      const both = new Float32Array(api.memory.buffer, buffer, 2 * n);
      for (let i = 0; i < n; i++) {
        const sample = both[i * 2];
        if (!Number.isFinite(sample) || sample !== both[i * 2 + 1])
          throw new Error("Expected finite dual-mono isolated output");
        capture[index + i] = sample;
      }
    }
    index += n;
  }
}
try {
  for (const { id, sampleRate, frames, voice, knobs, alternate, accent = 0, oversampling } of records) {
    const board = api.dm808_create(sampleRate);
    if (!board) throw new Error("Cannot create the emulated board");
    try {
      if (oversampling === "1x") check(api.dm808_event(board, 4, 0, 0, 1), "Select host rate");
      check(api.dm808_jack(board, voice), "Select individual output");
      for (const [index, value] of knobs) {
        check(api.dm808_event(board, 1, index, 0, value), "Set knob");
      }
      if (alternate !== null) check(api.dm808_event(board, 2, alternate, 1, 0), "Select alternate voice");
      render(board, Math.round(sampleRate * .050), null);
      check(api.dm808_event(board, 0, voice, accent, 0), "Trigger voice");
      const mono = new Float32Array(frames);
      render(board, frames, mono);
      await writeFile(`${directory}/${id}.f32`, Buffer.from(mono.buffer));
    } finally {
      api.dm808_destroy(board);
    }
  }
} finally {
  api.dm808_free(buffer);
}
