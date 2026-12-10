// The rhythm patterns in the 808's 4,096-nibble battery RAM, as saveRam() returns it, in the layout the board's own
// pattern writer and both controller ROMs use (firmware/dm808/README.md). Pure functions: a host reads a saved memory
// image, or prepares one for loadRam() or the `ram` option, without an engine; the alternative, a round trip through
// the engine's pattern command and saveRam(), needs a Wasm instance for what is bit arithmetic. VERIFIED:
// tests/memory808.test.mjs compares writePattern808 with the engine's pattern command byte for byte.
import { checkRam808, range } from "./dm808-types.js";

/** One rhythm and variation: a step mask per step (bits as in VOICES808, ACCENT808 for accent) for each part. */
export interface Pattern808 {
  first: number[];
  /** Empty when the second part is switched off. */
  second: number[];
  /** Pre-scale index 0–3, or undefined for a clock count the panel cannot select. */
  prescale: number | undefined;
  /** Clocks per step at 24 PPQN: 8, 4, 6 or 3 for the four pre-scale settings. */
  clocks: number;
}

const CLOCKS = [8, 4, 6, 3];
// [chip, nibble bit] for mask bits 0–11 (BD SD LT MT HT RS CP CB CY OH CH, accent).
const PLACE: readonly (readonly [number, number])[] = [
  [2, 4], [2, 2], [2, 1], [1, 8], [1, 4], [1, 2], [1, 1], [0, 8], [0, 4], [0, 2], [0, 1], [2, 8],
];
const stepAddress = (slot: number, variation: number, part: number, step: number) =>
  ((part | (variation << 1)) << 8) | (slot << 4) | step;

function where(slot: number, variation: number) {
  range(slot, 0, 15, "pattern slot");
  range(variation, 0, 1, "pattern variation");
}

/** Reads one rhythm (slot 0–11 basic, 12–15 fill) and variation (0 A, 1 B) from a memory image. */
export function readPattern808(ram: Uint8Array, slot: number, variation: number): Pattern808 {
  checkRam808(ram);
  where(slot, variation);
  const chip3 = 3 << 10;
  const length = (nibble: number) => nibble || 16;
  const scale = ram[chip3 | 0x200 | slot];
  const parts = [length(ram[chip3 | slot]), scale & 8 ? 0 : length(ram[chip3 | 0x100 | slot])];
  const [first, second] = parts.map((count, part) => Array.from({length: count}, (_, step) => {
    const at = stepAddress(slot, variation, part, step);
    return PLACE.reduce((mask, [chip, bit], index) => ram[(chip << 10) | at] & bit ? mask | (1 << index) : mask, 0);
  }));
  const clocks = (scale & 7) || 8;
  const prescale = CLOCKS.indexOf(clocks);
  return {first, second, prescale: prescale < 0 ? undefined : prescale, clocks};
}

/** A copy of `ram` with one rhythm and variation replaced, byte for byte as the board's pattern command writes it. */
export function writePattern808(ram: Uint8Array, slot: number, variation: number, pattern: Pick<Pattern808, "first" | "second"> & {prescale?: number}): Uint8Array {
  checkRam808(ram);
  where(slot, variation);
  const {first, second = [], prescale = 2} = pattern;
  range(first.length, 1, 16, "first part length");
  range(second.length, 0, 16, "second part length");
  range(prescale, 0, 3, "pre-scale");
  const out = new Uint8Array(ram);
  for (let s = 0; s < 32; s++) {
    const part = s >> 4, step = s & 15, steps = part ? second : first;
    const mask = step < steps.length ? range(steps[step], 0, 0xfff, "instrument mask") : 0;
    const at = stepAddress(slot, variation, part, step);
    for (let chip = 0; chip < 3; chip++) out[(chip << 10) | at] = 0;
    PLACE.forEach(([chip, bit], index) => { if (mask & (1 << index)) out[(chip << 10) | at] |= bit; });
  }
  const chip3 = 3 << 10;
  out[chip3 | slot] = first.length & 15;
  out[chip3 | 0x100 | slot] = second.length & 15;
  out[chip3 | 0x200 | slot] = (CLOCKS[prescale] & 7) | (second.length ? 0 : 8);
  return out;
}
