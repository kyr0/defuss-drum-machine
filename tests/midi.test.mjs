// The default MIDI mode of both machines: General MIDI percussion note-ons on any channel trigger the voices, so a DAW
// drum track plays them without setup.
import test from "node:test";
import assert from "node:assert/strict";
import { GM909, NOTES, Offline808, OfflineDrumMachine } from "defuss-drum-machine/offline";
import { ACCENT808_VELOCITY, GM808 } from "defuss-drum-machine/dm808";
import { peak, testSamples } from "./fixtures.mjs";

const rate = 48000, gap = 4800;
const render808 = async (commands, frames) => {
  const d = await Offline808.open({sampleRate: rate, oversampling: "1x",
    initialEvents: commands.map((command, i) => ({frame: 10 + gap * i, command}))});
  try { return d.render(frames); } finally { d.close(); }
};
// Commands at the same index share a frame; pairs keep their order.
const at808 = async (groups) => {
  const events = groups.flatMap((group, i) => group.map((command) => ({frame: 10 + gap * i, command})));
  const d = await Offline808.open({sampleRate: rate, oversampling: "1x", initialEvents: events});
  try { return d.render(gap * groups.length); } finally { d.close(); }
};

test("808 plays every General MIDI note of its map as the documented switch and hit", async () => {
  const notes = Object.keys(GM808).map(Number);
  assert.deepEqual(Object.fromEntries([36, 38, 42, 46, 49, 56, 62, 63, 64, 70, 75].map((n) => [n, GM808[n].voice])),
    {36: "bd", 38: "sd", 42: "ch", 46: "oh", 49: "cy", 56: "cb", 62: "ht", 63: "mt", 64: "lt", 70: "cp", 75: "rs"});
  assert.deepEqual([62, 63, 64, 70, 75].map((n) => GM808[n].selector), [
    {name: "hc", on: true}, {name: "mc", on: true}, {name: "lc", on: true}, {name: "ma", on: true}, {name: "cl", on: true}]);
  const midi = await at808(notes.map((n, i) => [{type: "midi", bytes: [0x90 | (i % 16), n, 90]}]));
  const explicit = await at808(notes.map((n) => {
    const {voice, selector} = GM808[n];
    return [...(selector ? [{type: "switch", ...selector}] : []), {type: "hit", voice, accent: false}];
  }));
  assert.deepEqual(midi, explicit);
  for (let i = 0; i < notes.length; i++)
    assert.ok(peak(midi.subarray(2 * gap * i, 2 * gap * (i + 1))) > 1e-3, `note ${notes[i]} is silent`);
});

test("808 accents from ACCENT808_VELOCITY up and ignores everything but mapped note-ons", async () => {
  assert.equal(ACCENT808_VELOCITY, 101);
  const soft = await render808([{type: "midi", bytes: Uint8Array.of(0x99, 36, ACCENT808_VELOCITY - 1)}], gap);
  const loud = await render808([{type: "midi", bytes: Uint8Array.of(0x99, 36, ACCENT808_VELOCITY)}], gap);
  assert.deepEqual(soft, await render808([{type: "hit", voice: "bd", accent: false}], gap));
  assert.deepEqual(loud, await render808([{type: "hit", voice: "bd", accent: true}], gap));
  assert.ok(peak(loud) > peak(soft) * 1.1, [peak(loud), peak(soft)]);
  const silence = await render808([], gap);
  const ignored = [[0x89, 36, 64], [0x99, 36, 0], [0x99, 60, 100], [0xb9, 7, 100], [0x99, 36], [0x99, 36, 100, 0]];
  assert.deepEqual(await render808(ignored.map((bytes) => ({type: "midi", bytes})), gap * ignored.length),
    await render808([], gap * ignored.length));
  assert.ok(peak(silence) < 1e-3);
  const d = await Offline808.open({sampleRate: rate});
  try {
    assert.throws(() => d.schedule([{frame: 0, command: {type: "midi", bytes: [0x99, 300, 1]}}]), RangeError);
    assert.throws(() => d.send({type: "midi"}), TypeError);
  } finally { d.close(); }
});

test("909 voice mode plays every General MIDI note of GM909 as its instrument's own note", async () => {
  const notes = Object.keys(GM909).map(Number);
  const run = async (toNote) => {
    const d = await OfflineDrumMachine.open({sampleRate: rate, roms: testSamples(), allowCustomSampleRoms: true,
      initialEvents: notes.map((n, i) => ({frame: 31 + gap * i, bytes: Uint8Array.of(0x90 | (i % 16), toNote(n), 96)}))});
    try { return d.render(gap * notes.length); } finally { d.close(); }
  };
  const gm = await run((n) => n);
  const own = await run((n) => NOTES[GM909[n]]);
  assert.deepEqual(gm, own);
  for (let i = 0; i < notes.length; i++)
    assert.ok(peak(gm.left.subarray(gap * i, gap * (i + 1))) > 1e-3, `note ${notes[i]} is silent`);
});
