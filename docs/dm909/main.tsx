// The docs site's drum machine: a 909-style panel over the package's LiveDrumMachine. One table (ROWS + VOICES) builds
// every view from defuss-shadcn markup (knobs, toggle groups, a tacho), and `pattern` (the selected slot's rows) is the
// single state the step keys, the pattern grid and Record all write; `paint()` redraws every view.
// VERIFIED: defuss-shadcn initializes markup added after load (a MutationObserver in each component script), so the
// generated knobs and keys need no init call; tests/docs/browser.py counts 28 initialized knobs.
import { df$ } from "defuss-query";
import { Page } from "./panel";
import { ROWS, VOICES, STEPS } from "./voices";
import { errorMessage } from "./feedback";
import type { VNode } from "defuss-morph";
import { GM909, LiveDrumMachine, NOTES, type Knob, type RomSet } from "defuss-drum-machine/live";
import { tracks as scoreTracks, stepEvents } from "#dm909/lib/demo/score.js";
import { readRoms } from "#dm909/lib/demo/rom-files.js";
import { encodeWav } from "#dm909/lib/demo/wav.js";
import { setupTaps } from "./mic";
import { midiInput, midiProblem, noteOn } from "../shared/midi";
import { USER, grouped, loadUser, sameName, soundFollower, stepOption, storeUser as store } from "../shared/presets";
import { SamplePlayer, UserSamples, dropFile } from "../shared/user-samples";
import { KITS } from "../kits.js";
import { PATTERNS } from "../patterns.js";
import { SAMPLED, SampleVoices, loadKit } from "#dm909/samples.js";

type Grid = boolean[][];
type Pattern = { group: string; name: string; bpm: number | null; rows: Record<string, string> };
type Kit = { group: string; name: string; knobs: Record<string, number>; user?: boolean };
const tracks = scoreTracks as [string, number, number[]][];
const $ = <T extends HTMLElement = HTMLElement>(id: string) => df$<T>("#" + id);
// A single mount lets defuss-shadcn keep each live dial and its current drag.
$("dm-app").morph(<Page />);
const POWER_ON = Object.fromEntries(VOICES.flatMap((v) => v.knobs.map(([id, , value]) => [id, value])));
for (const k of KITS) for (const id of Object.keys(k.knobs)) if (!(id in POWER_ON)) throw new Error(`Kit "${k.name}": unknown knob ${id}`);
// Every pattern style has sound presets under its own name, so a pattern always has a kit of its style to go with it.
// VERIFIED: tests/docs/browser.py finds each pattern group among the sound preset groups.
const kitGroups = new Set(KITS.map((k) => k.group));
for (const p of PATTERNS) if (!kitGroups.has(p.group)) throw new Error(`No sound preset for the pattern style "${p.group}"`);
const rowOfNote = new Map(tracks.map(([, note], row) => [note, row]));

// Pattern memory: every preset is a slot the page edits in place; a slot keeps its edits and its tempo (if it has one;
// breakdowns, builds and fills keep the tempo that is playing) while the page stays open, so flipping through presets
// and back never loses work. Presets are checked once at load: rows must be 16 steps, no two presets alike, and no
// closed and open hat on one step (they share one voice on the 909). A slot remembers its steps and tempo as last
// saved (`saved`, `savedBpm`), so Save lights up only when they differ.
const signature = (grid: Grid) => grid.map((row) => row.map(Number).join("")).join("|");
function makeSlot({ group, name, bpm, rows }: Pattern, user = false) {
  const grid: Grid = ROWS.map(() => Array(STEPS).fill(false));
  for (const [short, steps] of Object.entries(rows)) {
    const row = ROWS.findIndex((r) => r.short === short);
    if (row < 0 || !/^[x.]{16}$/.test(steps)) throw new Error(`Pattern "${name}": bad row ${short}`);
    [...steps].forEach((c, i) => (grid[row][i] = c === "x"));
  }
  if (typeof name !== "string" || !name) throw new Error("A pattern has no name");
  if (bpm !== null && !(bpm >= 40 && bpm <= 240)) throw new Error(`Pattern "${name}": tempo ${bpm}`);
  if (grid[7].some((hit, i) => hit && grid[8][i])) throw new Error(`Pattern "${name}": closed and open hat on one step`);
  return { group, name, bpm, rows: grid, user, saved: signature(grid), savedBpm: bpm };
}
const signatures = new Set();
const slots = (PATTERNS as Pattern[]).map((preset) => {
  const slot = makeSlot(preset);
  if (signatures.has(slot.saved)) throw new Error(`Pattern "${slot.name}" repeats another preset`);
  signatures.add(slot.saved);
  return slot;
});
// User presets: saved sound presets and patterns (shared/presets.tsx), listed first under User presets.
const USER_KITS = "dm909.userKits",
  USER_PATTERNS = "dm909.userPatterns";
function storeUser(key: string, items: unknown[]) {
  const problem = store(key, items);
  if (problem) msg(problem);
}
const makeUserKit = ({ name, knobs }: Pick<Kit, "name" | "knobs">): Kit => {
  if (typeof name !== "string" || !name) throw new Error("A sound preset has no name");
  for (const [id, value] of Object.entries(knobs))
    if (!(id in POWER_ON) || !(value >= 0 && value <= 1)) throw new Error(`Sound preset "${name}": knob ${id}`);
  return { group: USER, name, knobs, user: true };
};
const kitList: Kit[] = [...KITS, ...loadUser(USER_KITS, makeUserKit)];
slots.push(...loadUser(USER_PATTERNS, (item: Pattern) => makeSlot({ ...item, group: USER }, true)));
let current = 0,
  currentKit = 0,
  pattern = slots[0].rows,
  selected = 0,
  roms: RomSet = {};
let ctx: AudioContext, analyser: AnalyserNode, kit: Map<string, AudioBuffer>;
let live: LiveDrumMachine | undefined, opening: Promise<LiveDrumMachine> | undefined, voices: SampleVoices | undefined;
let own: SamplePlayer | undefined; // plays the player's dropped samples on the same bus
let timer: number | undefined, tick = 0, next = 0, meterFrame = 0;
// heard: the last step the speakers played; resumeAt: the step Start plays first (Pause moves it on, Stop resets it).
let markers: [frame: number, step: number][] = [],
  reloadVersion = 0,
  starting = false,
  heard = -1,
  resumeAt = 0,
  recording = "", // "on" while recording
  stepTimes: [time: number, step: number][] = [], // [context time the step leaves the engine, step], for placing recorded taps
  liveTaps: ReturnType<typeof setupTaps>; // the microphone's live overdub (mic.tsx), set at the end of this file
const msg = (text: string) => $("dm-message").text(text);
const bpm = () => Math.min(240, Math.max(40, Number($("dm-tempo").val()) || 128));
const missing = (row: number) => {
  const rom = ROWS[row].rom;
  return rom !== undefined && !roms[rom];
};
// A sample the player dropped on an instrument's label or pad (shared/user-samples.ts) replaces that row's circuit or
// recording everywhere: sequencer, pads, keys, MIDI and the WAV export. It plays at the file's own level, scaled by the
// voice's Level knob and the master volume relative to their power-on positions, and by the hit's velocity.
// Why play it beside the engine and not as a ROM image: a ROM feeds the emulated circuit, which would filter the file,
// and only the hi-hats, crash and ride read one (voices.ts). VERIFIED: tests/docs/browser.py drops a WAV on the BD
// key, hears it from the running sequencer and resets it.
const userSamples = new UserSamples("909");
const replaced = (row: number) => userSamples.has(ROWS[row].short);
const LEVEL = ROWS.map((_, row) => VOICES.find((v) => v.rows.includes(row))!.knobs.find(([id]) => id.endsWith("Level"))!);
const ownGain = (row: number, velocity: number, knobs: Record<string, number>) =>
  (velocity / 127) * (knobs[LEVEL[row][0]] / LEVEL[row][2]) * (knobs.volume / 0.7);
async function playOwn(player: SamplePlayer, context: BaseAudioContext, row: number, velocity: number, when: number, knobs: Record<string, number>) {
  player.play(ROWS[row].short, await userSamples.buffer(context, ROWS[row].short), ownGain(row, velocity, knobs), when);
}
// [row, velocity] for the hits among `events` that dropped samples play instead of the engine.
const ownHits = (events: { bytes: Uint8Array }[]) =>
  events.flatMap((e): [row: number, velocity: number][] => {
    const row = rowOfNote.get(e.bytes[1]);
    return row !== undefined && replaced(row) ? [[row, e.bytes[2]]] : [];
  });
// A row plays a 1995 recording (samples.js) while the ROM its emulated voice needs is not loaded.
const recorded = (row: number) => row in SAMPLED && missing(row) && !replaced(row);
// [row, velocity] for the hits among `events` that the recordings play instead of the engine.
const recordedHits = (events: { bytes: Uint8Array }[]) =>
  events.flatMap((e): [row: number, velocity: number][] => {
    const row = rowOfNote.get(e.bytes[1]);
    return row !== undefined && recorded(row) ? [[row, e.bytes[2]]] : [];
  });
// The output needle, through defuss-shadcn's tacho API. VERIFIED: (probe) components register on
// ddf$.defussGlobals(); the `df$` global has no `tacho`.
type TachoRegistry = { ddf$?: { defussGlobals(): { tacho?: { value(target: Element, dB: number): void } } } };
const needle = (db: number) => (globalThis as TachoRegistry).ddf$?.defussGlobals().tacho?.value($("dm-out")[0], db);

// Factory patterns are numbered 001 to 176; user patterns U01, U02, … in the order they were first saved.
const number = (i: number) =>
  slots[i]?.user ? "U" + String(i - PATTERNS.length + 1).padStart(2, "0") : String(i + 1).padStart(3, "0");
const listPatterns = () => grouped($("dm-pat"), slots, (s, i) => `${number(i)} · ${s.name}`);
const listKits = () => grouped($("dm-kit"), kitList, (k) => k.name);
listPatterns();
listKits();

const keys = $("dm-keys").children(),
  instKeys = $("dm-inst").children(),
  cells = $("dm-grid").find(".dm-cell"),
  pads = df$(".dm-pad");

function paint() {
  const sourceTitle = "Plays the 1995 909 recording until you load this ROM";
  keys.forEach((key, i) => df$(key).attr("aria-pressed", String(pattern[selected][i])));
  cells.forEach(cell => {
    const key = df$(cell);
    key.attr("aria-pressed", String(pattern[Number(key.data("row"))][Number(key.data("step"))]));
  });
  const title = (i: number) => replaced(i) ? `Plays ${userSamples.name(ROWS[i].short)}, the sample you dropped here` : recorded(i) ? sourceTitle : "";
  instKeys.forEach((key, i) => df$(key)
    .attr("aria-pressed", String(i === selected))
    .attr("data-recorded", recorded(i) ? "" : null)
    .attr("data-user", replaced(i) ? "" : null)
    .attr("title", title(i)));
  pads.forEach((pad, i) => df$(pad).attr("data-user", replaced(i) ? "" : null).attr("title", title(i)));
  df$("#dm-keys-for, #dm-lcd-inst").text(ROWS[selected].name);
  $("dm-pat").val(String(current));
  $("dm-lcd-pat").text(number(current));
  $("dm-kit").val(String(currentKit));
  saveState();
}
// Save is lit while the steps or the tempo differ from the slot as last saved, and the sound preset's save key while
// a voice knob differs from the chosen preset (compared at the knobs' 0.01 resolution).
function saveState() {
  const slot = slots[current];
  $("dm-pat-save").prop("disabled", signature(pattern) === slot.saved && (slot.bpm === null || slot.bpm === slot.savedBpm));
  $("dm-kit-save").prop("disabled", !soundEdited());
}
function soundEdited() {
  const target = { ...POWER_ON, ...kitList[currentKit].knobs };
  return Object.keys(POWER_ON).some((id) => Math.round(Number($("k-" + id).val()) * 100) !== Math.round(target[id] * 100));
}
function select(row: number) {
  selected = row;
  paint();
}
function setTempo(value: number) {
  $("dm-tempo").val(String(Math.round(value * 100) / 100));
  $("dm-tempo").trigger("input"); // the knob redraws from its input's events
}
// Switching takes effect at the next scheduled step, so a playing machine changes pattern without stopping.
function choose(index: number) {
  current = (index + slots.length) % slots.length;
  pattern = slots[current].rows;
  const tempo = slots[current].bpm;
  if (tempo !== null) setTempo(tempo);
  paint();
}
// A sound preset sets every voice knob (unlisted ones to power-on); each knob's input event redraws it and, while the
// engine runs, schedules the new value. Master volume stays where it is.
function applyKit(index: number) {
  currentKit = (index + kitList.length) % kitList.length;
  for (const [id, value] of Object.entries({ ...POWER_ON, ...kitList[currentKit].knobs })) {
    const input = $("k-" + id);
    input.val(String(value));
    input.trigger("input");
  }
  paint();
}
function flash(el: ReturnType<typeof df$.fn.find>) {
  el.removeClass("dm-flash");
  void el.prop("offsetWidth"); // restart the CSS animation
  el.addClass("dm-flash");
}
// The audio clock advances one column at a time; update the two affected columns.
const playheads = Array.from({ length: STEPS }, (_, i) => df$(`#dm-keys [data-step="${i}"], .dm-cell[data-step="${i}"]`));
let litStep = -1;
function indicator(step: number, lights = true) {
  if (step !== litStep) {
    playheads[litStep]?.data("now", null);
    playheads[step]?.data("now", "");
    $("dm-lcd-step").text(step < 0 ? "--" : String(step + 1).padStart(2, "0"));
    litStep = step;
  }
  if (step < 0 || !lights) return;
  pattern.forEach((row, r) => {
    if (!row[step]) return;
    flash(instKeys.eq(r).find(".dm-led"));
    flash(pads.eq(r).find(".dm-led"));
  });
}

// ---- engine and recordings ----
function knobEvents(frame: number) {
  return df$<HTMLInputElement>(".knob-input[data-knob]").map((input) => ({
    frame,
    knob: df$(input).data("knob") as Knob,
    value: Number(df$(input).val()),
  }));
}
const knobValues = () => Object.fromEntries(knobEvents(0).map((e) => [e.knob, e.value]));
// What a hand on the panel waits for: a pad, a knob or Start reaches the engine at the next frame the worker can still
// render, behind the frames already in the live ring (VERIFIED: README, "Live rendering": send() targets that frame
// and device and browser output latency are additional), so the delay is that ring plus the context's processing
// and output latency. Sequenced steps are scheduled ahead and keep their spacing; they arrive this late as a whole.
// The LCD's status line shows it next to the sample rate (and "firmware v4" once that ROM is loaded).
function chainDelay() {
  if (!live) return;
  const ring = live.stats().bufferedFrames / ctx.sampleRate,
    out = ctx.baseLatency + (ctx.outputLatency || 0),
    line = $("dm-engine");
  line.text([
    ...(live.firmware ? ["firmware v4"] : []),
    ctx.sampleRate / 1000 + " kHz",
    `signal chain delay ${((ring + out) * 1000).toFixed(1)} ms`,
  ].join(" · "));
  line.attr("title", `render-ahead ring ${(ring * 1000).toFixed(1)} ms + browser audio ${(out * 1000).toFixed(1)} ms`);
}
function meter() {
  const buf = new Float32Array(analyser.fftSize);
  let n = 0;
  const loop = () => {
    meterFrame = requestAnimationFrame(loop);
    if (live && n % 15 === 0) chainDelay(); // ~4 times a second
    if (n++ % 3) return; // ~20 updates per second are enough for a needle
    analyser.getFloatTimeDomainData(buf);
    let peak = 0;
    for (const x of buf) peak = Math.max(peak, Math.abs(x));
    needle(Math.max(-60, Math.min(0, 20 * Math.log10(peak || 1e-6))));
  };
  loop();
}
// The delay a hand on the panel hears is the live ring (the Latency setting) plus the context's own buffers. A numeric
// latencyHint of 0 asks for the smallest buffers the device allows. VERIFIED (Chromium 159, macOS, 2026-12-06):
// "interactive" gave 5.8 ms base + 16 ms output latency, 0 gave 2.9 + 8 ms. The audio thread only copies from the
// ring (the circuits render in a worker), so the small buffers cost it little.
async function device() {
  if (!ctx || ctx.state === "closed") ctx = new AudioContext({ latencyHint: 0 });
  await ctx.resume();
  if (live) return live;
  if (opening) return opening;
  const version = reloadVersion;
  const pending = LiveDrumMachine.open({
    context: ctx,
    roms,
    oversampling: $("dm-quality").val() === "1x" ? "1x" : "reference",
    latencyFrames: Number($("dm-latency").val()),
    initialEvents: knobEvents(0),
  });
  opening = pending;
  try {
    const [session, loaded] = await Promise.all([pending, loadKit(ctx)]);
    if (version !== reloadVersion) {
      session.close();
      throw new Error("Audio configuration changed");
    }
    live = session;
    kit = loaded;
    // One bus for the engine and the recordings, so the output meter shows both.
    const bus = new GainNode(ctx);
    analyser = new AnalyserNode(ctx, { fftSize: 1024 });
    bus.connect(analyser);
    bus.connect(ctx.destination);
    live.output.connect(bus);
    voices = new SampleVoices(ctx, bus);
    own = new SamplePlayer(ctx, bus);
    meter();
    chainDelay();
    df$("html").data("audio", live.variant);
    return live;
  } finally {
    if (opening === pending) opening = undefined;
  }
}
// The start key: Start when nothing plays, Pause while the pattern plays. A pause splits it in two icon keys: Resume
// (the step after the last one heard) and, on its right, Restart (from step 1); Space resumes.
function startButton(state: "idle" | "paused" | "playing") {
  const b = $("dm-start"),
    label = { idle: "Start", playing: "Pause", paused: "Resume" }[state];
  b.attr("data-running", state === "playing" ? "" : null);
  b.attr("data-paused", state === "paused" ? "" : null);
  b.find("use").attr("href", state === "playing" ? "#i-pause" : "#i-play");
  b.find(".dm-start-label").text(label);
  b.attr("aria-label", label);
  $("dm-restart").prop("hidden", state !== "paused");
}
// stop() and Pause both close the session (not just pausing the clock), which drops the steps already rendered ahead,
// so both are immediate. VERIFIED: PCM already in the live ring plays out otherwise (README, "Live rendering").
// stop() (a changed setting, a failure) starts over from the first step; Pause keeps the place, Resume then plays the
// step after the last one heard, and Restart plays from step 1.
function stop() {
  resumeAt = 0;
  halt();
}
function pause() {
  if (heard >= 0) resumeAt = (heard + 1) % STEPS;
  halt();
  if (heard >= 0) indicator(heard, false); // the LCD keeps the paused place
  startButton("paused");
  $("dm-engine").text("paused · resume or restart");
}
function halt() {
  disarm();
  clearInterval(timer);
  timer = undefined;
  markers = [];
  stepTimes = [];
  indicator(-1);
  startButton("idle");
  $("dm-engine").attr("title", null);
  reloadVersion++;
  cancelAnimationFrame(meterFrame);
  needle(-60);
  voices?.stopAll();
  own?.stopAll();
  live?.close();
  live = opening = voices = own = undefined;
  df$("html").data("audio", null);
  $("dm-engine").text("audio off · press start or space");
}
function pump() {
  if (!live) return;
  if (live.failure) {
    const err = live.failure;
    stop();
    msg(errorMessage(err));
    return;
  }
  const stats = live.stats(),
    now = ctx.currentTime,
    events = [],
    hits = [],
    owned = [];
  while (next < stats.renderedFrames + ctx.sampleRate * 0.2) {
    const step = tick++ % STEPS,
      frame = Math.round(next),
      due = stepEvents(pattern, step, frame);
    stepTimes.push([now + (frame - stats.playedFrames) / ctx.sampleRate, step]);
    events.push(...due.filter((e: { bytes: Uint8Array }) => !replaced(rowOfNote.get(e.bytes[1])!)));
    for (const hit of recordedHits(due)) hits.push([frame, ...hit]);
    for (const hit of ownHits(due)) owned.push([frame, ...hit]);
    markers.push([frame, step]);
    next += (ctx.sampleRate * 60) / (4 * bpm());
  }
  if (events.length) live.schedule(events).catch((e) => timer && msg(errorMessage(e)));
  // A frame reaches the speakers (frame - playedFrames) samples after the frame the worklet is draining now, so the
  // recordings are started at that audio-clock time. HYPOTHESIS: they then land within one render quantum (128 frames)
  // of the emulated voices, since playedFrames and currentTime are read at slightly different moments; falsifier: without
  // ROMs, put a closed hat (recording) and a clap (emulated) on the same steps and measure their onset gap in the output.
  while (stepTimes.length && stepTimes[0][0] < now - 2) stepTimes.shift(); // two seconds cover any tap still in flight
  if (hits.length) {
    const knobs = knobValues();
    for (const [frame, row, velocity] of hits) voices?.play(kit, row, velocity, now + (frame - stats.playedFrames) / ctx.sampleRate, knobs);
  }
  if (owned.length && own) {
    const knobs = knobValues(), player = own;
    for (const [frame, row, velocity] of owned)
      playOwn(player, ctx, row, velocity, now + (frame - stats.playedFrames) / ctx.sampleRate, knobs).catch((e) => msg(errorMessage(e)));
  }
  while (markers.length && markers[0][0] <= stats.playedFrames) indicator((heard = markers.shift()![1]));
  if (stats.missingFrames) fellBehind(stats.missingFrames);
}
// The worker renders the engine's bar; the recorded rows are mixed on top here, from the same pattern, tempo and knob
// snapshot, because the worker cannot. VERIFIED: the Web Audio API's contexts are exposed to Window only (the spec's
// IDL declares BaseAudioContext [Exposed=Window]), so a worker has no OfflineAudioContext to decode or mix in.
async function mixRecordings(bytes: ArrayBuffer, bar: Grid, tempo: number, knobs: Record<string, number>) {
  const hits = [], owned = [];
  for (let step = 0; step < STEPS; step++) {
    for (const hit of recordedHits(stepEvents(bar, step, 0))) hits.push([step, ...hit]);
    for (const hit of ownHits(stepEvents(bar, step, 0))) owned.push([step, ...hit]);
  }
  if (!hits.length && !owned.length) return bytes;
  const frames = new DataView(bytes).getUint32(40, true) / 4; // encodeWav: 44-byte header, stereo PCM16
  const off = new OfflineAudioContext(2, frames, 48000);
  const [engine, offKit] = await Promise.all([off.decodeAudioData(bytes), loadKit(off)]);
  const source = new AudioBufferSourceNode(off, { buffer: engine });
  source.connect(off.destination);
  source.start(0);
  const offVoices = new SampleVoices(off, off.destination);
  for (const [step, row, velocity] of hits) offVoices.play(offKit, row, velocity, (step * 60) / (4 * tempo), knobs);
  const offOwn = new SamplePlayer(off, off.destination);
  for (const [step, row, velocity] of owned) await playOwn(offOwn, off, row, velocity, (step * 60) / (4 * tempo), knobs);
  const mixed = await off.startRendering();
  return encodeWav(mixed.getChannelData(0), mixed.getChannelData(1), 48000);
}

// ---- controls ----
// Toggle groups update aria-pressed in their own click listener on the group; this one runs later (document level),
// so it reads the result instead of racing it. VERIFIED: toggle-group.min.js listens on the group element, and
// tests/docs/browser.py checks keys and grid against each other.
df$(document).on("click", (e) => {
  const t = df$(e.target as Element).closest(".toggle");
  if (!t.length) return;
  const pressed = t.attr("aria-pressed") === "true";
  if (t.hasClass("dm-key")) pattern[selected][Number(t.data("step"))] = pressed;
  else if (t.hasClass("dm-cell")) pattern[Number(t.data("row"))][Number(t.data("step"))] = pressed;
  else if (t.hasClass("dm-inst-key")) return select(Number(t.data("row")));
  else return;
  paint();
});
// Plays one hit now: a pad, or a MIDI note while recording.
async function audition(row: number, velocity = 110) {
  const d = await device();
  if (replaced(row)) await playOwn(own!, ctx, row, velocity, ctx.currentTime, knobValues());
  else if (recorded(row)) voices?.play(kit, row, velocity, ctx.currentTime, knobValues());
  else await d.send(Uint8Array.of(0x99, tracks[row][1], velocity));
}
$("dm-voices").on("click", async (e) => {
  const pad = df$(e.target as Element).closest(".dm-pad");
  if (!pad.length) return;
  try {
    await audition(Number(pad.data("row")));
    flash(pad.find(".dm-led"));
    msg("");
  } catch (err) {
    msg(errorMessage(err));
  }
});
df$(document).on("input", (e) => {
  const input = df$(e.target as Element);
  const tempo = input.is("#dm-tempo");
  const knob = input.data("knob") as Knob | undefined;
  if (tempo) {
    $("dm-lcd-tempo").text(bpm().toFixed(1));
    if (slots[current].bpm !== null) slots[current].bpm = bpm();
  }
  if (tempo || knob) saveState();
  if (!knob || !live) return;
  live.schedule([{ frame: live.stats().renderedFrames, knob, value: Number(input.val()) }]).catch((err) => msg(errorMessage(err)));
});
// A pattern the player chooses brings its style's sound preset, asking first when knobs changed (shared/presets.tsx).
const sound = soundFollower({ kits: kitList, chosen: () => currentKit, edited: soundEdited, apply: applyKit });
function choosePattern(index: number) {
  choose(index);
  void sound.follow(slots[current]);
}
function chooseKit(index: number) {
  sound.chose();
  applyKit(index);
}
$("dm-pat").on("change", () => choosePattern(Number($("dm-pat").val())));
$("dm-pat-prev").on("click", () => choosePattern(stepOption($("dm-pat"), -1)));
$("dm-pat-next").on("click", () => choosePattern(stepOption($("dm-pat"), 1)));
$("dm-kit").on("change", () => chooseKit(Number($("dm-kit").val())));
$("dm-kit-prev").on("click", () => chooseKit(stepOption($("dm-kit"), -1)));
$("dm-kit-next").on("click", () => chooseKit(stepOption($("dm-kit"), 1)));
// Saving asks for a name in a dialog. Saving under the name of an existing user preset of the same kind replaces it
// in place (its number stays); any other name adds one.
let saving = ""; // "kit" or "pattern"
function askName(what: "kit" | "pattern") {
  saving = what;
  const item = what === "kit" ? kitList[currentKit] : slots[current];
  $("dm-save-what").text(what === "kit" ? "Save sound preset" : "Save pattern");
  $("dm-save-name").val(item.user ? item.name : "");
  $<HTMLDialogElement>("dm-save-dialog")[0].showModal();
}
$("dm-kit-save").on("click", () => askName("kit"));
$("dm-pat-save").on("click", () => askName("pattern"));
// The form's submit event runs before the dialog closes (its close event comes later, as a task), so the list is up to
// date when the dialog is gone; the X submits too, with value "cancel", and Escape does not submit.
$("dm-save-dialog").find("form").on("submit", (e) => {
  const name = String($("dm-save-name").val() ?? "").trim();
  if ((e.submitter as HTMLButtonElement | null)?.value !== "save" || !name) return;
  if (saving === "kit") saveKit(name);
  else savePattern(name);
});
function saveKit(name: string) {
  const kit = { group: USER, name, user: true, knobs: Object.fromEntries(Object.keys(POWER_ON).map((id) => [id, Number($("k-" + id).val())])) };
  const at = kitList.findIndex(sameName(name));
  if (at < 0) kitList.push(kit);
  else kitList[at] = kit;
  currentKit = at < 0 ? kitList.length - 1 : at;
  storeUser(USER_KITS, kitList.filter((k) => k.user).map(({ name, knobs }) => ({ name, knobs })));
  listKits();
  paint();
}
function savePattern(name: string) {
  const rows = Object.fromEntries(ROWS.map((r, row) => [r.short, pattern[row].map((hit) => (hit ? "x" : ".")).join("")]));
  const slot = makeSlot({ group: USER, name, bpm: bpm(), rows }, true);
  const at = slots.findIndex(sameName(name));
  if (at < 0) slots.push(slot);
  else slots[at] = slot;
  current = at < 0 ? slots.length - 1 : at;
  pattern = slot.rows;
  storeUser(
    USER_PATTERNS,
    slots.filter((s) => s.user).map(({ name, savedBpm, rows }) => ({
      name,
      bpm: savedBpm,
      rows: Object.fromEntries(ROWS.map((r, row) => [r.short, rows[row].map((hit) => (hit ? "x" : ".")).join("")])),
    })),
  );
  listPatterns();
  paint();
}
async function startOrPause() {
  if (starting) return;
  if (timer) return pause();
  starting = true;
  df$("#dm-start, #dm-restart").prop("disabled", true); // a Restart click now would change where this start begins
  try {
    const d = await device();
    msg("");
    tick = resumeAt;
    heard = -1;
    next = d.stats().renderedFrames + 512;
    pump();
    timer = setInterval(pump, 25);
    startButton("playing");
  } catch (e) {
    stop();
    msg(errorMessage(e));
  } finally {
    starting = false;
    df$("#dm-start, #dm-restart").prop("disabled", false);
  }
}
$("dm-start").on("click", startOrPause);
$("dm-restart").on("click", () => {
  resumeAt = 0;
  void startOrPause();
});

// Record: hits from the computer keyboard, a MIDI keyboard and taps on the microphone are written while the pattern
// plays, each on the step it was played against; steps already set stay set, so takes add up. Clear empties the
// instrument as before. Record opens a dialog that asks for the permissions and sets up each input in place. Inputs
// are not exclusive: every input set up stays on after the dialog closes (keys and MIDI notes play their instrument
// at any time) and while recording, all of them write steps.
const inputs = { keys: false, midi: false }; // the microphone's state lives in mic.tsx: liveTaps.ready()
const anyInput = () => inputs.keys || inputs.midi || !!liveTaps?.ready();
// A text field (the preset name) keeps its keys: Space and the instrument keys type there instead of playing.
const typing = (e: Event) => e.target instanceof HTMLInputElement && e.target.type === "text";
let micPermission = "asking…"; // what the browser said about the microphone, shown while it is not open

// Computer keyboard: the middle letter row, by physical key (KeyboardEvent.code), so every layout gets the same
// positions; the labels come from the user's layout where the browser tells it (navigator.keyboard.getLayoutMap,
// Chromium), else from US QWERTY. The eleven keys follow the panel's instrument row from left to right.
const KEY_ROWS = [
  ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight"],
  ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote", "Backslash"],
  ["IntlBackslash", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"],
];
const INSTRUMENT_KEYS = KEY_ROWS[1].slice(0, ROWS.length);
const US: Record<string, string> = { BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Backslash: "\\", IntlBackslash: "<", Comma: ",", Period: ".", Slash: "/" };
let layout: ReadonlyMap<string, string> = new Map();
(navigator as Navigator & { keyboard?: { getLayoutMap(): Promise<ReadonlyMap<string, string>> } }).keyboard?.getLayoutMap?.().then((map) => (layout = map), () => {});
const keyLabel = (code: string) => (layout.get(code) ?? US[code] ?? code.replace("Key", "")).toUpperCase();
function drawKeyboard() {
  $("keys-board").morph(KEY_ROWS.map(codes => <div class="dm-krow">{codes.map(code => {
    const row = INSTRUMENT_KEYS.indexOf(code);
    const instrument = ROWS[row];
    return <span class="dm-kcap" data-code={code} data-row={instrument ? row : undefined}
      title={instrument?.name}>{keyLabel(code)}{instrument && <small>{instrument.short}</small>}</span>;
  })}</div>));
  $("keys-board").attr("aria-label", INSTRUMENT_KEYS.map((c, r) => `${keyLabel(c)} ${ROWS[r].name}`).join(", "));
}
function light(el: ReturnType<typeof df$.fn.find>) {
  if (!el.length) return;
  el.attr("data-on", "");
  setTimeout(() => el.attr("data-on", null), 150);
}
// Like Space, the instrument keys are caught on window in the capture phase, so a focused control cannot take them.
df$(window).on(
  "keydown",
  (e) => {
    const row = INSTRUMENT_KEYS.indexOf(e.code);
    if (!inputs.keys || row < 0 || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    light($("keys-board").find(`[data-code="${e.code}"]`));
    hit(row, 110, e.timeStamp);
  },
  { capture: true },
);
// One hit from the keyboard or MIDI: it sounds now, and while recording it is also written. `at` is the event's
// timeStamp, on the performance.now() clock.
function hit(row: number, velocity: number, at: number) {
  if (recording) placeHit(at, row);
  audition(row, velocity).catch((err) => msg(errorMessage(err)));
}

// MIDI plays the instruments by default with the General MIDI drum map (GM909, the engine's voice-mode map), on any
// channel, so drum pads and a DAW's drum track need no setup. A piano-style keyboard can instead be laid out in Record's
// dialog for this session: keyboards differ in range, so the player presses the lowest key, the lowest white key from
// there is the kick, and the white keys above follow MIDI_ORDER, repeating up the keyboard. Black keys play the
// selected instrument.
const MIDI_ORDER = [0, 1, 7, 8, 6, 5, 2, 3, 4, 9, 10]; // kick, snare, closed hat, open hat, clap, rim, toms, crash, ride
const WHITE = [0, 2, 4, 5, 7, 9, 11]; // pitch classes of the white keys
const isWhite = (note: number) => WHITE.includes(note % 12);
const whiteIndex = (note: number) => Math.floor(note / 12) * 7 + WHITE.indexOf(note % 12);
const noteName = (note: number) => ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][note % 12] + (Math.floor(note / 12) - 1);
const MIDI_KEY = "dm909.midiLowestWhite";
let midiBase: number | null = null, // the lowest white key: the kick
  learning = false; // waiting for the lowest key
try {
  const saved = localStorage.getItem(MIDI_KEY);
  if (saved !== null && isWhite(Number(saved))) midiBase = Number(saved);
} catch {}
function rowForNote(note: number) {
  if (!isWhite(note) || midiBase === null) return selected;
  const n = MIDI_ORDER.length;
  return MIDI_ORDER[(((whiteIndex(note) - whiteIndex(midiBase)) % n) + n) % n];
}
function recButton(on: boolean) {
  $("dm-rec").attr("aria-pressed", String(on));
}
function view(name: string) {
  for (const id of ["dm-rec-choose", "dm-rec-keys-view", "dm-rec-midi-view", "dm-rec-tap-view"]) $(id).prop("hidden", id !== name);
}
// The dialog's state: what each input is doing, and whether recording can start.
function refresh() {
  $("dm-src-keys").text(inputs.keys
    ? `on · ${keyLabel(INSTRUMENT_KEYS[0])} to ${keyLabel(INSTRUMENT_KEYS.at(-1)!)}`
    : "off");
  if (inputs.midi && midiBase !== null) $("dm-perm-midi").text(`on · ${noteName(midiBase)} plays the bass drum`);
  $("dm-perm-mic").text(liveTaps?.active() ? (liveTaps.ready() ? "on · calibrated" : "on · not calibrated yet") : micPermission);
  df$("#dm-rec-dialog [data-start]").prop("disabled", !anyInput());
}
async function record() {
  if (recording) return disarm();
  $("dm-rec-inst").text(ROWS[selected].name);
  view("dm-rec-choose");
  $<HTMLDialogElement>("dm-rec-dialog")[0].showModal();
  await Promise.all([askMic(), askMidi()]);
  refresh();
}
// An open microphone already has the permission; otherwise ask the browser, and open the device only if it has to ask
// (the stream is closed again at once: Tap-to-program opens its own in mic.tsx).
async function askMic() {
  const out = $("dm-perm-mic");
  $("dm-rec-tap").prop("disabled", true);
  micPermission = "asking…";
  out.text(micPermission);
  try {
    const state = liveTaps.active()
      ? "granted"
      : await navigator.permissions.query({ name: "microphone" as PermissionName }).then((p) => p.state, () => "prompt");
    if (state !== "granted") (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
    micPermission = "allowed";
    $("dm-rec-tap").prop("disabled", false);
  } catch (e) {
    micPermission = e instanceof Error && e.name === "NotAllowedError" ? "blocked: allow it in the site settings" : errorMessage(e);
  }
  refresh();
}
async function askMidi() {
  const out = $("dm-perm-midi");
  $("dm-rec-midi").prop("disabled", true);
  if (!midiIn.connected()) out.text("asking…");
  try {
    await midiIn.connect();
  } catch (e) {
    out.text(midiProblem(e));
  }
}
function midiInputs(names: string[]) {
  $("dm-perm-midi").text(names.length ? "allowed · " + names.join(", ") : "allowed · no input connected");
  $("dm-rec-midi").prop("disabled", !names.length);
  $("dm-midi-in").attr("aria-pressed", "true").find(".dm-midi-state").text(names.length ? names.join(", ") : "no device");
  refresh();
}
// The MIDI keyboard drawing: eleven white keys from the lowest one, each named after its instrument, and the black
// keys between them.
function drawPiano() {
  const piano = $("midi-piano");
  if (midiBase === null || learning) {
    piano.empty();
    $("midi-status").text("Press the lowest key on your keyboard: the lowest white key becomes the bass drum.");
    return;
  }
  const whites: number[] = [];
  for (let note = midiBase; whites.length < MIDI_ORDER.length; note++) if (isWhite(note)) whites.push(note);
  piano.morph(<>{whites.map((note, i) => <span class="dm-wkey" data-note={note} title={noteName(note)}>
    <b>{ROWS[MIDI_ORDER[i]].name}</b><small>{noteName(note)}</small></span>)}
    {whites.map((note, i) => whites[i + 1] === note + 2 && <span class="dm-bkey" data-note={note + 1}
      title={noteName(note + 1)} style={{ "--at": String(i + 1) }} />)}</>);
  piano.attr("aria-label", whites.map((n, i) => `${noteName(n)} ${ROWS[MIDI_ORDER[i]].name}`).join(", "));
  $("midi-status").text(`${noteName(midiBase)} plays the bass drum. Black keys play the selected instrument; the order repeats up the keyboard. Try the keys.`);
}
// Lights the key that was played; a white key beyond the drawing lights the drawn key of the same instrument.
function pressKey(note: number) {
  let k = $("midi-piano").find(`[data-note="${note}"]`);
  if (!k.length && isWhite(note) && midiBase !== null) {
    const n = MIDI_ORDER.length;
    k = $("midi-piano").find(".dm-wkey").eq((((whiteIndex(note) - whiteIndex(midiBase)) % n) + n) % n);
  }
  light(k);
}
// e.timeStamp is when the message arrived, on the performance.now() clock.
function onMidi(e: MIDIMessageEvent) {
  const on = noteOn(e.data);
  if (!on) return;
  const [note, velocity] = on;
  if (learning) {
    midiBase = isWhite(note) ? note : note + 1; // a black key's upper neighbour is always white
    try {
      localStorage.setItem(MIDI_KEY, String(midiBase));
    } catch {}
    learning = false;
    inputs.midi = true;
    drawPiano();
    refresh();
    return;
  }
  if (inputs.midi && midiBase !== null) {
    pressKey(note);
    hit(rowForNote(note), velocity, e.timeStamp);
    return;
  }
  const gm = GM909[note];
  if (!gm) return;
  const row = rowOfNote.get(NOTES[gm])!;
  flash(instKeys.eq(row).find(".dm-led"));
  hit(row, velocity, e.timeStamp);
}
const midiIn = midiInput(onMidi, midiInputs);
// MIDI in: connects every MIDI input and starts the audio inside this click, so the first note sounds at once.
$("dm-midi-in").on("click", async () => {
  try {
    await Promise.all([midiIn.connect(), device()]);
    msg("");
  } catch (e) {
    msg("MIDI: " + midiProblem(e));
  }
});
async function begin() {
  recording = "on";
  recButton(true);
  $<HTMLDialogElement>("dm-rec-dialog")[0].close();
  msg("");
  if (liveTaps.ready())
    await liveTaps.arm({ tap: (struck) => placeHit(struck, selected), end: () => {} }).catch((e) => msg(errorMessage(e)));
  if (!timer) await startOrPause();
}
$("dm-rec-keys").on("click", () => {
  inputs.keys = true;
  drawKeyboard();
  refresh();
  view("dm-rec-keys-view");
});
$("keys-off").on("click", () => {
  inputs.keys = false;
  refresh();
  view("dm-rec-choose");
});
$("dm-rec-midi").on("click", () => {
  learning = midiBase === null;
  inputs.midi = midiBase !== null;
  drawPiano();
  refresh();
  view("dm-rec-midi-view");
});
$("midi-learn").on("click", () => {
  learning = true;
  drawPiano();
});
$("dm-rec-tap").on("click", () => {
  view("dm-rec-tap-view");
  void liveTaps.open();
});
df$("#dm-rec-dialog [data-start]").on("click", () => void begin());
df$("#dm-rec-dialog [data-back]").on("click", () => {
  settle();
  view("dm-rec-choose");
});
$("dm-rec-dialog").on("close", settle);
// Leaving a setup view keeps what is set up and drops what is half done: a lowest key still being learned, or a
// microphone opened but not calibrated.
function settle() {
  if (learning) {
    learning = false;
    if (midiBase !== null) inputs.midi = true;
  }
  if (!recording && liveTaps.active() && !liveTaps.ready()) liveTaps.close();
  refresh();
}
// Stops recording; every input stays set up (the microphone stays open but no longer records).
function disarm() {
  if (!recording) return;
  recording = "";
  recButton(false);
  liveTaps.disarm();
}
// `struck` is when the hand hit the surface or the key, as a performance.now() time. A player hits when they hear a
// step: it leaves the engine at its context time and reaches the ears after the context's processing and output
// latency. Both are moved to the performance.now() clock here and the nearest step wins. HYPOTHESIS: the browser's
// latency figures are close enough for 16th steps (half a step is 54 ms at 138 BPM); falsifier: with headphones, taps
// played on the beat land one step late or early.
function placeHit(struck: number, row: number) {
  if (!timer) return;
  const now = performance.now(),
    heard = (t: number) => now + (t - ctx.currentTime + ctx.baseLatency + (ctx.outputLatency || 0)) * 1000;
  let best: number | undefined, gap = Infinity;
  for (const [t, step] of stepTimes) {
    const d = Math.abs(heard(t) - struck);
    if (d < gap) [best, gap] = [step, d];
  }
  if (best === undefined || gap > (15 / bpm() / 2) * 1000) return; // more than half a 16th from any step
  pattern[row][best] = true;
  paint();
  flash(instKeys.eq(row).find(".dm-led"));
}
$("dm-rec").on("click", record);
// Space starts and pauses from anywhere on the page. The listener sits on window in the capture phase, so it runs
// before the focused element sees the key, and cancelling keydown keeps a focused button from clicking (VERIFIED in
// Chromium by tests/docs/browser.py: without it a focused step key toggles), a select from opening and the page from
// scrolling. keyup is cancelled too. HYPOTHESIS: browsers that activate buttons on keyup need that; falsifier: in
// Firefox and Safari, a focused step key stays unchanged on Space with the keyup half removed. Held keys repeat
// keydown, so only the first one toggles.
for (const type of ["keydown", "keyup"] as const)
  df$(window).on(
    type,
    (e) => {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (type === "keydown" && !e.repeat) startOrPause();
    },
    { capture: true },
  );
$("dm-clear").on("click", () => {
  pattern[selected].fill(false);
  paint();
});
$("dm-quality").on("change", stop);
// The Latency setting is remembered on this device, including a step up after the engine fell behind.
const LATENCY_KEY = "dm909.latencyFrames";
try {
  const saved = localStorage.getItem(LATENCY_KEY);
  if ($("dm-latency").find("option").some(o => o.value === saved)) $("dm-latency").val(saved);
} catch {}
$("dm-latency").on("change", () => {
  try {
    localStorage.setItem(LATENCY_KEY, String($("dm-latency").val()));
  } catch {}
  stop();
});
// The worker could not keep the ring filled, so the audio already dropped out. A larger ring tolerates longer stalls:
// step up one size and carry on from the same place, recording included; at the largest size only the hint is left.
let raising = false;
async function fellBehind(frames: number) {
  const sel = df$<HTMLSelectElement>("#dm-latency");
  const index = sel.prop("selectedIndex")!;
  if (index === sel.find("option").length - 1) {
    msg(`The live buffer ran dry for ${frames} frames; try the 1× circuit rate.`);
    return;
  }
  if (raising) return;
  raising = true;
  const was = recording;
  sel.prop("selectedIndex", index + 1);
  try {
    localStorage.setItem(LATENCY_KEY, String(sel.val()));
  } catch {}
  pause();
  try {
    await startOrPause(); // clears the message line, so the note follows it and a re-arm error can still replace it
    msg(`The engine fell behind (${frames} frames of silence), so the latency went up to ${sel.find("option:checked").text()}.`);
    if (was) {
      recording = was;
      if (liveTaps.ready()) await liveTaps.arm({ tap: (struck) => placeHit(struck, selected), end: () => {} });
    }
    recButton(!!recording);
  } catch (e) {
    msg(errorMessage(e));
  } finally {
    raising = false;
  }
}
$("dm-roms").on("change", async (e) => {
  try {
    const added = await readRoms(df$<HTMLInputElement>("#dm-roms").prop("files"));
    stop();
    roms = { ...roms, ...added };
    paint();
    $("dm-rom-status").text(`Loaded on this device: ${Object.keys(roms).join(", ")}. Loaded instruments now play through the emulated circuits.`);
    msg(roms.factory && !roms.firmware ? "Load the v4 program ROM to use the factory patterns." : "");
  } catch (err) {
    msg(errorMessage(err));
  } finally {
    $("dm-roms").val("");
  }
});
$("dm-export").on("click", () => {
  const button = $("dm-export");
  button.prop("disabled", true);
  msg("Rendering one bar and its decay tail…");
  const bar = pattern.map((row) => [...row]),
    tempo = bpm(),
    knobs = knobEvents(0);
  const worker = new Worker(new URL("./lib/demo/export-worker.js", document.baseURI), { type: "module" });
  const finish = (text: string) => {
    msg(text);
    button.prop("disabled", false);
    worker.terminate();
  };
  worker.onerror = (e) => finish(e.message);
  worker.onmessage = async ({ data }) => {
    if (data.error) return finish(data.error);
    try {
      const bytes = await mixRecordings(data.bytes, bar, tempo, Object.fromEntries(knobs.map((k) => [k.knob, k.value])));
      const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
      const filename = `defuss-909-${slots[current].name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Math.round(tempo)}bpm.wav`;
      const anchor = df$(<a href={url} download={filename} /> as VNode)[0] as HTMLAnchorElement;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      finish("Exported one bar and its tail as a 48 kHz WAV.");
    } catch (err) {
      finish(errorMessage(err));
    }
  };
  // The engine renders only the rows that no dropped sample replaces; mixRecordings adds the samples.
  worker.postMessage({ roms, pattern: bar.map((row, i) => (replaced(i) ? row.map(() => false) : row)), bpm: tempo, knobs });
});
df$(window).on("pagehide", stop);

liveTaps = setupTaps({ stopSequencer: stop, onChange: () => refresh() });
choose(0);
df$("html").data("ready", "");

// Dropping an audio file on an instrument key or pad replaces that row's sound (see userSamples above); the list under
// Sound and export names each replaced row with a key that brings the factory sound back.
function listSamples() {
  $("dm-samples").morph(ROWS.flatMap((r, row) => replaced(row) ? [<span class="badge" data-variant="outline">{r.short} · {userSamples.name(r.short)}
    <button type="button" class="dm-sample-reset" data-reset={String(row)} aria-label={`Use the factory sound for ${r.name}`} title="Use the factory sound">×</button></span>] : []));
}
function takeSample(row: number, file: File) {
  userSamples.set(ROWS[row].short, file).then(() => {
    paint();
    listSamples();
    msg(`${ROWS[row].name} plays ${file.name}.`);
    if (ctx) userSamples.buffer(ctx, ROWS[row].short).catch(() => undefined); // decode before the first hit
  }, (e) => msg(errorMessage(e)));
}
instKeys.forEach((key) => dropFile(key, (file) => takeSample(Number(df$(key).data("row")), file)));
pads.forEach((pad) => dropFile(pad, (file) => takeSample(Number(df$(pad).data("row")), file)));
$("dm-samples").on("click", (e) => {
  const reset = df$(e.target as Element).closest("[data-reset]");
  if (!reset.length) return;
  const row = Number(reset.data("reset"));
  void userSamples.remove(ROWS[row].short).then(() => {
    paint();
    listSamples();
    msg(`${ROWS[row].name} plays its factory sound again.`);
  });
});
void userSamples.load().then(() => {
  paint();
  listSamples();
});

