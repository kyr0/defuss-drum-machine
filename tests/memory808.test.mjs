// The battery-RAM pattern codec against the board's own pattern writer: a host can read and prepare saved memory.
import test from "node:test";
import assert from "node:assert/strict";
import { Offline808 } from "defuss-drum-machine/offline";
import { ACCENT808, readPattern808, writePattern808 } from "defuss-drum-machine/dm808";

const cases = [
  {slot: 0, variation: 0, first: [1 | ACCENT808, 0, 1 << 10, 0, 2, 0, 1 << 10, 0], second: [], prescale: 2},
  {slot: 5, variation: 1, first: Array.from({length: 16}, (_, i) => 1 << (i % 12)), second: [0xfff, 1, 2], prescale: 0},
  {slot: 12, variation: 0, first: [4], second: Array.from({length: 16}, (_, i) => (i * 37) & 0xfff), prescale: 1},
  {slot: 15, variation: 1, first: Array(12).fill(0x0f0), second: Array(16).fill(0), prescale: 3},
];

test("readPattern808 and writePattern808 match the board's pattern writer byte for byte", async () => {
  const d = await Offline808.open({sampleRate: 48000});
  try {
    let expected = d.saveRam();
    for (const c of cases) {
      const written = writePattern808(expected, c.slot, c.variation, c);
      d.send({type: "pattern", ...c});
      expected = d.saveRam();
      assert.deepEqual(written, expected, `slot ${c.slot}`);
      assert.deepEqual(readPattern808(expected, c.slot, c.variation),
        {first: c.first, second: c.second, prescale: c.prescale, clocks: [8, 4, 6, 3][c.prescale]});
    }
    // The other variation of a written rhythm keeps its steps but shares the rhythm's lengths and pre-scale.
    const other = readPattern808(expected, 0, 1);
    assert.equal(other.first.length, 8);
    assert.deepEqual(other.second, []);
  } finally { d.close(); }
});

test("pattern codec rejects malformed memory and positions", () => {
  const ram = new Uint8Array(4096);
  assert.throws(() => readPattern808(new Uint8Array(10), 0, 0), RangeError);
  assert.throws(() => readPattern808(ram, 16, 0), RangeError);
  assert.throws(() => readPattern808(ram, 0, 2), RangeError);
  assert.throws(() => writePattern808(ram, 0, 0, {first: []}), RangeError);
  assert.throws(() => writePattern808(ram, 0, 0, {first: [0x1000]}), RangeError);
  assert.deepEqual(readPattern808(ram, 3, 0), {first: Array(16).fill(0), second: Array(16).fill(0), prescale: 0, clocks: 8});
});
