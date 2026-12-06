import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ROM_SPECS } from "../dist/offline.js";
export const notes = [36, 38, 43, 47, 50, 37, 39, 42, 46, 49, 51];
export const hit = (frame, note, velocity = 96) => ({
  frame,
  bytes: Uint8Array.of(0x99, note, velocity),
});

export function score(rate, bars = 1) {
  const events = [];
  for (let i = 0; i < 16 * bars; ++i) {
    const s = i % 16,
      f = Math.round((i * rate) / 8);
    const step = [s % 2 === 0 ? 42 : 46];
    if (s % 4 === 0) step.push(36);
    if (s % 8 === 4) step.push(38, 39);
    if (s === 0) step.push(49);
    if (s === 7) step.push(43);
    if (s === 9) step.push(47);
    if (s === 11) step.push(50);
    if (s === 13) step.push(37, 51);
    for (const note of step) events.push(hit(f, note, s === 0 ? 112 : 88));
  }
  return events;
}
export async function originals(directory = process.env.DM909_ROM_DIR) {
  if (!directory) return null;
  const entries = await Promise.all(
    Object.entries(ROM_SPECS).map(async ([key, spec]) => [
      key,
      new Uint8Array(await readFile(join(directory, spec.file))),
    ]),
  );
  return Object.fromEntries(entries);
}
export function testSamples() {
  function sample(seed) {
    const bytes = new Uint8Array(32768);
    for (let i = 0; i < bytes.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      bytes[i] = (seed >>> 24) & 0xfc;
    }
    return bytes;
  }
  return { hihat: sample(11), crash: sample(17), ride: sample(23) };
}
export function peak(pcm) {
  let max = 0;
  for (const x of pcm) max = Math.max(max, Math.abs(x));
  return max;
}
