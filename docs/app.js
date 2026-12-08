// The docs site's drum machine: a 909-style panel over the package's LiveDrumMachine. One table (ROWS + VOICES) builds
// every view from defuss-shadcn markup (knobs, toggle groups, a tacho), and `pattern` (the selected slot's rows) is the
// single state the step keys, the pattern grid and Record all write; `paint()` redraws every view.
// VERIFIED: defuss-shadcn initializes markup added after load (a MutationObserver in each component script), so the
// generated knobs and keys need no init call; tests/docs/browser.py counts 28 initialized knobs.
import { LiveDrumMachine } from "defuss-drum-machine/live";
import { tracks, stepEvents } from "./lib/demo/score.js";
import { readRoms } from "./lib/demo/rom-files.js";
import { encodeWav } from "./lib/demo/wav.js";
import { setupTaps } from "./mic.js";
import { KITS } from "./kits.js";
import { PATTERNS } from "./patterns.js";
import { SAMPLED, SampleVoices, loadKit } from "./samples.js";

const $ = (id) => document.getElementById(id);
// Rows in score.js `tracks` order (its MIDI notes drive the voices); `rom` names the sample ROM a row needs.
const ROWS = [
  { name: "Bass drum", short: "BD" },
  { name: "Snare drum", short: "SD" },
  { name: "Low tom", short: "LT" },
  { name: "Mid tom", short: "MT" },
  { name: "High tom", short: "HT" },
  { name: "Rim shot", short: "RS" },
  { name: "Hand clap", short: "CP" },
  { name: "Closed hat", short: "CH", rom: "hihat" },
  { name: "Open hat", short: "OH", rom: "hihat" },
  { name: "Crash", short: "CR", rom: "crash" },
  { name: "Ride", short: "RD", rom: "ride" },
];
// Panel columns left to right. Knob ids are the engine's normalized controls (src/types.ts KNOBS); the third value is
// the voice board's power-on setting (vendor/lemus/tr909/core/voiceboard.h, struct Controls).
const VOICES = [
  { name: "Bass drum", rows: [0], knobs: [["bdTune", "Tune", 0.5], ["bdLevel", "Level", 0.75], ["bdAttack", "Attack", 0.5], ["bdDecay", "Decay", 0.5]] },
  { name: "Snare drum", rows: [1], knobs: [["sdTune", "Tune", 0.5], ["sdLevel", "Level", 0.75], ["sdTone", "Tone", 0.5], ["sdSnappy", "Snappy", 0.5]] },
  { name: "Low tom", rows: [2], knobs: [["ltTune", "Tune", 0.5], ["ltLevel", "Level", 0.75], ["ltDecay", "Decay", 0.5]] },
  { name: "Mid tom", rows: [3], knobs: [["mtTune", "Tune", 0.5], ["mtLevel", "Level", 0.75], ["mtDecay", "Decay", 0.5]] },
  { name: "High tom", rows: [4], knobs: [["htTune", "Tune", 0.5], ["htLevel", "Level", 0.75], ["htDecay", "Decay", 0.5]] },
  { name: "Rim shot", rows: [5], knobs: [["rsLevel", "Level", 0.75]] },
  { name: "Hand clap", rows: [6], knobs: [["hcLevel", "Level", 0.75]] },
  { name: "Hi-hat", rows: [7, 8], knobs: [["hhLevel", "Level", 0.75], ["chDecay", "CH decay", 0.5], ["ohDecay", "OH decay", 0.5]] },
  { name: "Crash", rows: [9], knobs: [["crLevel", "Level", 0.75], ["crTune", "Tune", 0.5]] },
  { name: "Ride", rows: [10], knobs: [["rdLevel", "Level", 0.75], ["rdTune", "Tune", 0.5]] },
];
const STEPS = 16;
const POWER_ON = Object.fromEntries(VOICES.flatMap((v) => v.knobs.map(([id, , value]) => [id, value])));
for (const k of KITS) for (const id of Object.keys(k.knobs)) if (!(id in POWER_ON)) throw new Error(`Kit "${k.name}": unknown knob ${id}`);
const rowOfNote = new Map(tracks.map(([, note], row) => [note, row]));

// Pattern memory: every preset is a slot the page edits in place; a slot keeps its edits and its tempo (if it has one;
// breakdowns, builds and fills keep the tempo that is playing) while the page stays open, so flipping through presets
// and back never loses work. Presets are checked once at load: rows must be 16 steps, no two presets alike, and no
// closed and open hat on one step (they share one voice on the 909). A slot remembers its steps and tempo as last
// saved (`saved`, `savedBpm`), so Save lights up only when they differ.
const signature = (grid) => grid.map((row) => row.map(Number).join("")).join("|");
function makeSlot({ group, name, bpm, rows }, user = false) {
  const grid = ROWS.map(() => Array(STEPS).fill(false));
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
const slots = PATTERNS.map((preset) => {
  const slot = makeSlot(preset);
  if (signatures.has(slot.saved)) throw new Error(`Pattern "${slot.name}" repeats another preset`);
  signatures.add(slot.saved);
  return slot;
});
// User presets: saved sound presets and patterns, kept in this browser's localStorage and listed first under
// User presets. They come from storage, not from this file, so a malformed entry is skipped instead of stopping the page.
const USER = "User presets",
  USER_KITS = "dm909.userKits",
  USER_PATTERNS = "dm909.userPatterns";
function loadUser(key, make) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]").flatMap((item) => {
      try {
        return [make(item)];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}
function storeUser(key, items) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch (e) {
    msg(`Could not store the preset on this device: ${e.message}`);
  }
}
const makeUserKit = ({ name, knobs }) => {
  if (typeof name !== "string" || !name) throw new Error("A sound preset has no name");
  for (const [id, value] of Object.entries(knobs))
    if (!(id in POWER_ON) || !(value >= 0 && value <= 1)) throw new Error(`Sound preset "${name}": knob ${id}`);
  return { group: USER, name, knobs, user: true };
};
const kitList = [...KITS, ...loadUser(USER_KITS, makeUserKit)];
slots.push(...loadUser(USER_PATTERNS, (item) => makeSlot({ ...item, group: USER }, true)));
let current = 0,
  currentKit = 0,
  pattern = slots[0].rows,
  selected = 0,
  roms = {};
let ctx, live, opening, analyser, voices, kit, timer, tick, next, meterFrame;
// heard: the last step the speakers played; resumeAt: the step Start plays first (Pause moves it on, Stop resets it).
let markers = [],
  reloadVersion = 0,
  starting = false,
  heard = -1,
  resumeAt = 0,
  recording = "", // "on" while recording
  stepTimes = [], // [context time the step leaves the engine, step], for placing recorded taps
  liveTaps; // the microphone's live overdub (mic.js), set at the end of this file
const msg = (text) => ($("dm-message").textContent = text);
const bpm = () => Math.min(240, Math.max(40, Number($("dm-tempo").value) || 128));
const missing = (row) => !!ROWS[row].rom && !roms[ROWS[row].rom];
// A row plays a 1995 recording (samples.js) while the ROM its emulated voice needs is not loaded.
const recorded = (row) => row in SAMPLED && missing(row);
// [row, velocity] for the hits among `events` that the recordings play instead of the engine.
const recordedHits = (events) =>
  events.flatMap((e) => {
    const row = rowOfNote.get(e.bytes[1]);
    return recorded(row) ? [[row, e.bytes[2]]] : [];
  });
// The output needle, through defuss-shadcn's tacho API. VERIFIED: (probe) components register on
// ddf$.defussGlobals(); the `df$` global has no `tacho`.
const needle = (db) => globalThis.ddf$?.defussGlobals?.().tacho?.value($("dm-out"), db);

// ---- views (markup only; defuss-shadcn initializes knobs and toggle groups as they enter the DOM) ----
const knob = ([id, label, value]) =>
  `<div class="knob" data-size="sm" data-format="percent" data-default="${value}"><input class="knob-input" type="range" id="k-${id}" data-knob="${id}" min="0" max="1" step="0.01" value="${value}" /><label class="knob-label" for="k-${id}">${label}</label><output class="knob-value" for="k-${id}"></output></div>`;
const led = `<span class="dm-led" aria-hidden="true"></span>`;
$("dm-voices").innerHTML = VOICES.map(
  (v) => `<div class="dm-voice"><div class="dm-voice-knobs">${v.knobs.map(knob).join("")}</div>
    <div class="dm-voice-foot"><span class="dm-voice-name">${v.name}</span><span class="dm-pads">${v.rows
      .map((r) => `<button class="dm-pad" type="button" data-row="${r}" aria-label="Play ${ROWS[r].name}">${led}${ROWS[r].short}</button>`)
      .join("")}</span></div></div>`,
).join("");
$("dm-inst").innerHTML = ROWS.map(
  (r, i) => `<button class="toggle dm-inst-key" type="button" data-row="${i}" aria-pressed="${i === selected}">${led}<b>${r.short}</b><small>${r.name}</small></button>`,
).join("");
$("dm-keys").innerHTML = Array.from(
  { length: STEPS },
  (_, i) => `<button class="toggle dm-key" type="button" data-step="${i}" data-quarter="${i >> 2}" aria-pressed="false" aria-label="Step ${i + 1}">${led}<span class="dm-key-cap"></span><span class="dm-key-n">${i + 1}</span></button>`,
).join("");
$("dm-grid").innerHTML =
  `<span></span><span class="dm-grid-head">${Array.from({ length: STEPS }, (_, i) => `<span${i % 4 ? "" : ' class="dm-beat"'}>${i + 1}</span>`).join("")}</span>` +
  ROWS.map(
    (r, row) => `<span class="dm-grid-name">${r.name}</span><div class="toggle-group dm-grid-row" data-type="multiple" data-size="xs" role="group" aria-label="${r.name} steps">${Array.from(
      { length: STEPS },
      (_, i) => `<button class="toggle dm-cell" type="button" data-row="${row}" data-step="${i}" aria-pressed="false" aria-label="${r.name} step ${i + 1}"></button>`,
    ).join("")}</div>`,
  ).join("");
// Options grouped by style, User presets first; the caret buttons step through the options in the order shown.
function grouped(select, items, label) {
  const groups = new Map([[USER, null]]);
  items.forEach((item, i) => {
    if (!groups.get(item.group)) groups.set(item.group, Object.assign(document.createElement("optgroup"), { label: item.group }));
    groups.get(item.group).append(new Option(label(item, i), String(i)));
  });
  select.replaceChildren(...[...groups.values()].filter(Boolean));
}
function stepOption(select, by) {
  const values = [...select.options].map((o) => Number(o.value));
  return values[(values.indexOf(Number(select.value)) + by + values.length) % values.length];
}
// Factory patterns are numbered 001 to 176; user patterns U01, U02, … in the order they were first saved.
const number = (i) =>
  slots[i]?.user ? "U" + String(i - PATTERNS.length + 1).padStart(2, "0") : String(i + 1).padStart(3, "0");
const listPatterns = () => grouped($("dm-pat"), slots, (s, i) => `${number(i)} · ${s.name}`);
const listKits = () => grouped($("dm-kit"), kitList, (k) => k.name);
listPatterns();
listKits();

const keys = [...$("dm-keys").children],
  instKeys = [...$("dm-inst").children],
  cells = [...$("dm-grid").querySelectorAll(".dm-cell")],
  pads = [...document.querySelectorAll(".dm-pad")];

function paint() {
  keys.forEach((k, i) => k.setAttribute("aria-pressed", String(pattern[selected][i])));
  cells.forEach((c) => c.setAttribute("aria-pressed", String(pattern[c.dataset.row][c.dataset.step])));
  instKeys.forEach((k, i) => {
    k.setAttribute("aria-pressed", String(i === selected));
    k.toggleAttribute("data-recorded", recorded(i));
    k.title = recorded(i) ? "Plays the 1995 909 recording until you load this ROM" : "";
  });
  pads.forEach((p) => (p.title = recorded(Number(p.dataset.row)) ? "Plays the 1995 909 recording until you load this ROM" : ""));
  $("dm-keys-for").textContent = $("dm-lcd-inst").textContent = ROWS[selected].name;
  $("dm-pat").value = String(current);
  $("dm-lcd-pat").textContent = number(current);
  $("dm-kit").value = String(currentKit);
  saveState();
}
// Save is lit while the steps or the tempo differ from the slot as last saved, and the sound preset's save key while
// a voice knob differs from the chosen preset (compared at the knobs' 0.01 resolution).
function saveState() {
  const slot = slots[current];
  $("dm-pat-save").disabled = signature(pattern) === slot.saved && (slot.bpm === null || slot.bpm === slot.savedBpm);
  const target = { ...POWER_ON, ...kitList[currentKit].knobs };
  $("dm-kit-save").disabled = Object.keys(POWER_ON).every((id) => Math.round(Number($("k-" + id).value) * 100) === Math.round(target[id] * 100));
}
function select(row) {
  selected = row;
  paint();
}
function setTempo(value) {
  $("dm-tempo").value = String(Math.round(value * 100) / 100);
  $("dm-tempo").dispatchEvent(new Event("input", { bubbles: true })); // the knob redraws from its input's events
}
// Switching takes effect at the next scheduled step, so a playing machine changes pattern without stopping.
function choose(index) {
  current = (index + slots.length) % slots.length;
  pattern = slots[current].rows;
  if (slots[current].bpm !== null) setTempo(slots[current].bpm);
  paint();
}
// A sound preset sets every voice knob (unlisted ones to power-on); each knob's input event redraws it and, while the
// engine runs, schedules the new value. Master volume stays where it is.
function applyKit(index) {
  currentKit = (index + kitList.length) % kitList.length;
  for (const [id, value] of Object.entries({ ...POWER_ON, ...kitList[currentKit].knobs })) {
    const input = $("k-" + id);
    input.value = String(value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  paint();
}
function flash(el) {
  el.classList.remove("dm-flash");
  void el.offsetWidth; // restart the CSS animation
  el.classList.add("dm-flash");
}
function indicator(step, lights = true) {
  keys.forEach((k, i) => k.toggleAttribute("data-now", i === step));
  cells.forEach((c) => c.toggleAttribute("data-now", Number(c.dataset.step) === step));
  $("dm-lcd-step").textContent = step < 0 ? "--" : String(step + 1).padStart(2, "0");
  if (step < 0 || !lights) return;
  pattern.forEach((row, r) => {
    if (!row[step]) return;
    flash(instKeys[r].querySelector(".dm-led"));
    const pad = pads.find((p) => Number(p.dataset.row) === r);
    if (pad) flash(pad.querySelector(".dm-led"));
  });
}

// ---- engine and recordings ----
function knobEvents(frame) {
  return [...document.querySelectorAll(".knob-input[data-knob]")].map((input) => ({
    frame,
    knob: input.dataset.knob,
    value: Number(input.value),
  }));
}
const knobValues = () => Object.fromEntries(knobEvents(0).map((e) => [e.knob, e.value]));
// What a hand on the panel waits for: a pad, a knob or Start reaches the engine at the next frame the worker can still
// render, behind the frames already in the live ring (VERIFIED: README, "Live rendering": send() targets that frame
// and device and browser output latency are additional), so the delay is that ring plus the context's processing
// and output latency. Sequenced steps are scheduled ahead and keep their spacing; they arrive this late as a whole.
// The LCD's status line shows it next to the sample rate (and "firmware v4" once that ROM is loaded).
function chainDelay() {
  const ring = live.stats().bufferedFrames / ctx.sampleRate,
    out = ctx.baseLatency + (ctx.outputLatency || 0),
    line = $("dm-engine");
  line.textContent = [
    ...(live.firmware ? ["firmware v4"] : []),
    ctx.sampleRate / 1000 + " kHz",
    `signal chain delay ${((ring + out) * 1000).toFixed(1)} ms`,
  ].join(" · ");
  line.title = `render-ahead ring ${(ring * 1000).toFixed(1)} ms + browser audio ${(out * 1000).toFixed(1)} ms`;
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
    oversampling: $("dm-quality").value,
    latencyFrames: Number($("dm-latency").value),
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
    meter();
    chainDelay();
    document.documentElement.dataset.audio = live.variant;
    return live;
  } finally {
    if (opening === pending) opening = undefined;
  }
}
// The start key: Start when nothing plays, Pause while the pattern plays. A pause splits it in two icon keys: Resume
// (the step after the last one heard) and, on its right, Restart (from step 1); Space resumes.
function startButton(state) {
  const b = $("dm-start"),
    label = { idle: "Start", playing: "Pause", paused: "Resume" }[state];
  b.toggleAttribute("data-running", state === "playing");
  b.toggleAttribute("data-paused", state === "paused");
  b.querySelector("use").setAttribute("href", state === "playing" ? "#i-pause" : "#i-play");
  b.querySelector(".dm-start-label").textContent = label;
  b.setAttribute("aria-label", label);
  $("dm-restart").hidden = state !== "paused";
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
  $("dm-engine").textContent = "paused · resume or restart";
}
function halt() {
  disarm();
  clearInterval(timer);
  timer = undefined;
  markers = [];
  stepTimes = [];
  indicator(-1);
  startButton("idle");
  $("dm-engine").removeAttribute("title");
  reloadVersion++;
  cancelAnimationFrame(meterFrame);
  needle(-60);
  voices?.stopAll();
  live?.close();
  live = opening = voices = undefined;
  delete document.documentElement.dataset.audio;
  $("dm-engine").textContent = "audio off · press start or space";
}
function pump() {
  if (!live) return;
  if (live.failure) {
    const err = live.failure;
    stop();
    msg(err.message);
    return;
  }
  const stats = live.stats(),
    now = ctx.currentTime,
    events = [],
    hits = [];
  while (next < stats.renderedFrames + ctx.sampleRate * 0.2) {
    const step = tick++ % STEPS,
      frame = Math.round(next),
      due = stepEvents(pattern, step, frame);
    stepTimes.push([now + (frame - stats.playedFrames) / ctx.sampleRate, step]);
    events.push(...due);
    for (const hit of recordedHits(due)) hits.push([frame, ...hit]);
    markers.push([frame, step]);
    next += (ctx.sampleRate * 60) / (4 * bpm());
  }
  if (events.length) live.schedule(events).catch((e) => timer && msg(e.message));
  // A frame reaches the speakers (frame - playedFrames) samples after the frame the worklet is draining now, so the
  // recordings are started at that audio-clock time. HYPOTHESIS: they then land within one render quantum (128 frames)
  // of the emulated voices, since playedFrames and currentTime are read at slightly different moments; falsifier: without
  // ROMs, put a closed hat (recording) and a clap (emulated) on the same steps and measure their onset gap in the output.
  while (stepTimes.length && stepTimes[0][0] < now - 2) stepTimes.shift(); // two seconds cover any tap still in flight
  if (hits.length) {
    const knobs = knobValues();
    for (const [frame, row, velocity] of hits) voices.play(kit, row, velocity, now + (frame - stats.playedFrames) / ctx.sampleRate, knobs);
  }
  while (markers.length && markers[0][0] <= stats.playedFrames) indicator((heard = markers.shift()[1]));
  if (stats.missingFrames) fellBehind(stats.missingFrames);
}
// The worker renders the engine's bar; the recorded rows are mixed on top here, from the same pattern, tempo and knob
// snapshot, because the worker cannot. VERIFIED: the Web Audio API's contexts are exposed to Window only (the spec's
// IDL declares BaseAudioContext [Exposed=Window]), so a worker has no OfflineAudioContext to decode or mix in.
async function mixRecordings(bytes, bar, tempo, knobs) {
  const hits = [];
  for (let step = 0; step < STEPS; step++) for (const hit of recordedHits(stepEvents(bar, step, 0))) hits.push([step, ...hit]);
  if (!hits.length) return bytes;
  const frames = new DataView(bytes).getUint32(40, true) / 4; // encodeWav: 44-byte header, stereo PCM16
  const off = new OfflineAudioContext(2, frames, 48000);
  const [engine, offKit] = await Promise.all([off.decodeAudioData(bytes), loadKit(off)]);
  const source = new AudioBufferSourceNode(off, { buffer: engine });
  source.connect(off.destination);
  source.start(0);
  const offVoices = new SampleVoices(off, off.destination);
  for (const [step, row, velocity] of hits) offVoices.play(offKit, row, velocity, (step * 60) / (4 * tempo), knobs);
  const mixed = await off.startRendering();
  return encodeWav(mixed.getChannelData(0), mixed.getChannelData(1), 48000);
}

// ---- controls ----
// Toggle groups update aria-pressed in their own click listener on the group; this one runs later (document level),
// so it reads the result instead of racing it. VERIFIED: toggle-group.min.js listens on the group element, and
// tests/docs/browser.py checks keys and grid against each other.
document.addEventListener("click", (e) => {
  const t = e.target.closest?.(".toggle");
  if (!t) return;
  const pressed = t.getAttribute("aria-pressed") === "true";
  if (t.classList.contains("dm-key")) pattern[selected][Number(t.dataset.step)] = pressed;
  else if (t.classList.contains("dm-cell")) pattern[t.dataset.row][t.dataset.step] = pressed;
  else if (t.classList.contains("dm-inst-key")) return select(Number(t.dataset.row));
  else return;
  paint();
});
// Plays one hit now: a pad, or a MIDI note while recording.
async function audition(row, velocity = 110) {
  const d = await device();
  if (recorded(row)) voices.play(kit, row, velocity, ctx.currentTime, knobValues());
  else await d.send(Uint8Array.of(0x99, tracks[row][1], velocity));
}
$("dm-voices").addEventListener("click", async (e) => {
  const pad = e.target.closest(".dm-pad");
  if (!pad) return;
  try {
    await audition(Number(pad.dataset.row));
    flash(pad.querySelector(".dm-led"));
    msg("");
  } catch (err) {
    msg(err.message);
  }
});
document.addEventListener("input", (e) => {
  const input = e.target;
  if (input.id === "dm-tempo") {
    $("dm-lcd-tempo").textContent = bpm().toFixed(1);
    if (slots[current].bpm !== null) slots[current].bpm = bpm();
  }
  if (input.id === "dm-tempo" || input.dataset?.knob) saveState();
  if (!input.dataset?.knob || !live) return;
  live.schedule([{ frame: live.stats().renderedFrames, knob: input.dataset.knob, value: Number(input.value) }]).catch((err) => msg(err.message));
});
$("dm-pat").onchange = () => choose(Number($("dm-pat").value));
$("dm-pat-prev").onclick = () => choose(stepOption($("dm-pat"), -1));
$("dm-pat-next").onclick = () => choose(stepOption($("dm-pat"), 1));
$("dm-kit").onchange = () => applyKit(Number($("dm-kit").value));
$("dm-kit-prev").onclick = () => applyKit(stepOption($("dm-kit"), -1));
$("dm-kit-next").onclick = () => applyKit(stepOption($("dm-kit"), 1));
// Saving asks for a name in a dialog. Saving under the name of an existing user preset of the same kind replaces it
// in place (its number stays); any other name adds one.
let saving = ""; // "kit" or "pattern"
function askName(what) {
  saving = what;
  const item = what === "kit" ? kitList[currentKit] : slots[current];
  $("dm-save-what").textContent = what === "kit" ? "Save sound preset" : "Save pattern";
  $("dm-save-name").value = item.user ? item.name : "";
  $("dm-save-dialog").showModal();
}
$("dm-kit-save").onclick = () => askName("kit");
$("dm-pat-save").onclick = () => askName("pattern");
// The form's submit event runs before the dialog closes (its close event comes later, as a task), so the list is up to
// date when the dialog is gone; the X submits too, with value "cancel", and Escape does not submit.
$("dm-save-dialog").querySelector("form").addEventListener("submit", (e) => {
  const name = $("dm-save-name").value.trim();
  if (e.submitter?.value !== "save" || !name) return;
  if (saving === "kit") saveKit(name);
  else savePattern(name);
});
const sameName = (name) => (item) => item.user && item.name.toLowerCase() === name.toLowerCase();
function saveKit(name) {
  const kit = { group: USER, name, user: true, knobs: Object.fromEntries(Object.keys(POWER_ON).map((id) => [id, Number($("k-" + id).value)])) };
  const at = kitList.findIndex(sameName(name));
  if (at < 0) kitList.push(kit);
  else kitList[at] = kit;
  currentKit = at < 0 ? kitList.length - 1 : at;
  storeUser(USER_KITS, kitList.filter((k) => k.user).map(({ name, knobs }) => ({ name, knobs })));
  listKits();
  paint();
}
function savePattern(name) {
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
  $("dm-start").disabled = $("dm-restart").disabled = true; // a Restart click now would change where this start begins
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
    msg(e.message);
  } finally {
    starting = false;
    $("dm-start").disabled = $("dm-restart").disabled = false;
  }
}
$("dm-start").onclick = startOrPause;
$("dm-restart").onclick = () => {
  resumeAt = 0;
  void startOrPause();
};

// Record: hits from the computer keyboard, a MIDI keyboard and taps on the microphone are written while the pattern
// plays, each on the step it was played against; steps already set stay set, so takes add up. Clear empties the
// instrument as before. Record opens a dialog that asks for the permissions and sets up each input in place. Inputs
// are not exclusive: every input set up stays on after the dialog closes (keys and MIDI notes play their instrument
// at any time) and while recording, all of them write steps.
const inputs = { keys: false, midi: false }; // the microphone's state lives in mic.js: liveTaps.ready()
const anyInput = () => inputs.keys || inputs.midi || !!liveTaps?.ready();
// A text field (the preset name) keeps its keys: Space and the instrument keys type there instead of playing.
const typing = (e) => e.target instanceof HTMLInputElement && e.target.type === "text";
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
const US = { BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Backslash: "\\", IntlBackslash: "<", Comma: ",", Period: ".", Slash: "/" };
let layout = new Map();
navigator.keyboard?.getLayoutMap?.().then((map) => (layout = map), () => {});
const keyLabel = (code) => (layout.get(code) ?? US[code] ?? code.replace("Key", "")).toUpperCase();
function drawKeyboard() {
  $("keys-board").replaceChildren(
    ...KEY_ROWS.map((codes) => {
      const row = Object.assign(document.createElement("div"), { className: "dm-krow" });
      row.append(
        ...codes.map((code) => {
          const cap = Object.assign(document.createElement("span"), { className: "dm-kcap", textContent: keyLabel(code) });
          cap.dataset.code = code;
          const r = INSTRUMENT_KEYS.indexOf(code);
          if (r >= 0) {
            cap.dataset.row = r;
            cap.title = ROWS[r].name;
            cap.append(Object.assign(document.createElement("small"), { textContent: ROWS[r].short }));
          }
          return cap;
        }),
      );
      return row;
    }),
  );
  $("keys-board").setAttribute("aria-label", INSTRUMENT_KEYS.map((c, r) => `${keyLabel(c)} ${ROWS[r].name}`).join(", "));
}
function light(el) {
  if (!el) return;
  el.setAttribute("data-on", "");
  setTimeout(() => el.removeAttribute("data-on"), 150);
}
// Like Space, the instrument keys are caught on window in the capture phase, so a focused control cannot take them.
window.addEventListener(
  "keydown",
  (e) => {
    const row = INSTRUMENT_KEYS.indexOf(e.code);
    if (!inputs.keys || row < 0 || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    light($("keys-board").querySelector(`[data-code="${e.code}"]`));
    hit(row, 110, e.timeStamp);
  },
  { capture: true },
);
// One hit from the keyboard or MIDI: it sounds now, and while recording it is also written. `at` is the event's
// timeStamp, on the performance.now() clock.
function hit(row, velocity, at) {
  if (recording) placeHit(at, row);
  audition(row, velocity).catch((err) => msg(err.message));
}

// MIDI keyboards differ in range, so there is no fixed note map: the player presses the lowest key, the lowest white
// key from there is the kick, and the white keys above follow MIDI_ORDER, repeating up the keyboard. Black keys play
// the selected instrument.
const MIDI_ORDER = [0, 1, 7, 8, 6, 5, 2, 3, 4, 9, 10]; // kick, snare, closed hat, open hat, clap, rim, toms, crash, ride
const WHITE = [0, 2, 4, 5, 7, 9, 11]; // pitch classes of the white keys
const isWhite = (note) => WHITE.includes(note % 12);
const whiteIndex = (note) => Math.floor(note / 12) * 7 + WHITE.indexOf(note % 12);
const noteName = (note) => ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][note % 12] + (Math.floor(note / 12) - 1);
const MIDI_KEY = "dm909.midiLowestWhite";
let midi, // MIDIAccess, once granted
  midiBase = null, // the lowest white key: the kick
  learning = false; // waiting for the lowest key
try {
  const saved = localStorage.getItem(MIDI_KEY);
  if (saved !== null && isWhite(Number(saved))) midiBase = Number(saved);
} catch {}
function rowForNote(note) {
  if (!isWhite(note)) return selected;
  const n = MIDI_ORDER.length;
  return MIDI_ORDER[(((whiteIndex(note) - whiteIndex(midiBase)) % n) + n) % n];
}
function recButton(on) {
  $("dm-rec").setAttribute("aria-pressed", String(on));
}
function view(name) {
  for (const id of ["dm-rec-choose", "dm-rec-keys-view", "dm-rec-midi-view", "dm-rec-tap-view"]) $(id).hidden = id !== name;
}
// The dialog's state: what each input is doing, and whether recording can start.
function refresh() {
  $("dm-src-keys").textContent = inputs.keys
    ? `on · ${keyLabel(INSTRUMENT_KEYS[0])} to ${keyLabel(INSTRUMENT_KEYS.at(-1))}`
    : "off";
  if (inputs.midi) $("dm-perm-midi").textContent = `on · ${noteName(midiBase)} plays the bass drum`;
  $("dm-perm-mic").textContent = liveTaps?.active() ? (liveTaps.ready() ? "on · calibrated" : "on · not calibrated yet") : micPermission;
  for (const b of document.querySelectorAll("#dm-rec-dialog [data-start]")) b.disabled = !anyInput();
}
async function record() {
  if (recording) return disarm();
  $("dm-rec-inst").textContent = ROWS[selected].name;
  view("dm-rec-choose");
  $("dm-rec-dialog").showModal();
  await Promise.all([askMic(), askMidi()]);
  refresh();
}
// An open microphone already has the permission; otherwise ask the browser, and open the device only if it has to ask
// (the stream is closed again at once: Tap-to-program opens its own in mic.js).
async function askMic() {
  const out = $("dm-perm-mic");
  $("dm-rec-tap").disabled = true;
  out.textContent = micPermission = "asking…";
  try {
    const state = liveTaps.active()
      ? "granted"
      : await navigator.permissions.query({ name: "microphone" }).then((p) => p.state, () => "prompt");
    if (state !== "granted") (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
    micPermission = "allowed";
    $("dm-rec-tap").disabled = false;
  } catch (e) {
    micPermission = e.name === "NotAllowedError" ? "blocked: allow it in the site settings" : e.message;
  }
  refresh();
}
async function askMidi() {
  const out = $("dm-perm-midi");
  $("dm-rec-midi").disabled = true;
  if (!navigator.requestMIDIAccess) return (out.textContent = "not available in this browser");
  out.textContent = "asking…";
  try {
    midi ??= await navigator.requestMIDIAccess();
    midi.onstatechange = midiInputs;
    midiInputs();
  } catch (e) {
    out.textContent = ["NotAllowedError", "SecurityError"].includes(e.name) ? "blocked: allow it in the site settings" : e.message;
  }
}
function midiInputs() {
  const names = [...midi.inputs.values()].filter((i) => i.state === "connected").map((i) => i.name);
  $("dm-perm-midi").textContent = names.length ? "allowed · " + names.join(", ") : "allowed · no input connected";
  $("dm-rec-midi").disabled = !names.length;
  if (inputs.midi || learning) listen(true); // an input plugged in while the keyboard is in use
  refresh();
}
// Setting onmidimessage (not addEventListener) also opens the port, as the Web MIDI spec defines.
function listen(on) {
  for (const input of midi?.inputs.values() ?? []) input.onmidimessage = on ? onMidi : null;
}
// The MIDI keyboard drawing: eleven white keys from the lowest one, each named after its instrument, and the black
// keys between them.
function drawPiano() {
  const piano = $("midi-piano");
  if (midiBase === null || learning) {
    piano.replaceChildren();
    $("midi-status").textContent = "Press the lowest key on your keyboard: the lowest white key becomes the bass drum.";
    return;
  }
  const whites = [];
  for (let note = midiBase; whites.length < MIDI_ORDER.length; note++) if (isWhite(note)) whites.push(note);
  const key = (cls, note) => {
    const k = Object.assign(document.createElement("span"), { className: cls, title: noteName(note) });
    k.dataset.note = note;
    return k;
  };
  const keys = whites.map((note, i) => {
    const k = key("dm-wkey", note);
    k.append(Object.assign(document.createElement("b"), { textContent: ROWS[MIDI_ORDER[i]].name }));
    k.append(Object.assign(document.createElement("small"), { textContent: noteName(note) }));
    return k;
  });
  for (let i = 0; i < whites.length - 1; i++)
    if (whites[i + 1] - whites[i] === 2) {
      const k = key("dm-bkey", whites[i] + 1);
      k.style.setProperty("--at", String(i + 1));
      keys.push(k);
    }
  piano.replaceChildren(...keys);
  piano.setAttribute("aria-label", whites.map((n, i) => `${noteName(n)} ${ROWS[MIDI_ORDER[i]].name}`).join(", "));
  $("midi-status").textContent =
    `${noteName(midiBase)} plays the bass drum. Black keys play the selected instrument; the order repeats up the keyboard. Try the keys.`;
}
// Lights the key that was played; a white key beyond the drawing lights the drawn key of the same instrument.
function pressKey(note) {
  let k = $("midi-piano").querySelector(`[data-note="${note}"]`);
  if (!k && isWhite(note) && midiBase !== null) {
    const n = MIDI_ORDER.length;
    k = $("midi-piano").querySelectorAll(".dm-wkey")[(((whiteIndex(note) - whiteIndex(midiBase)) % n) + n) % n];
  }
  light(k);
}
// e.timeStamp is when the message arrived, on the performance.now() clock.
function onMidi(e) {
  const [status, note, velocity] = e.data;
  if ((status & 0xf0) !== 0x90 || !velocity) return;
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
  if (!inputs.midi) return;
  pressKey(note);
  hit(rowForNote(note), velocity, e.timeStamp);
}
async function begin() {
  recording = "on";
  recButton(true);
  $("dm-rec-dialog").close();
  msg("");
  if (liveTaps.ready())
    await liveTaps.arm({ tap: (struck) => placeHit(struck, selected), end: () => {} }).catch((e) => msg(e.message));
  if (!timer) await startOrPause();
}
$("dm-rec-keys").onclick = () => {
  inputs.keys = true;
  drawKeyboard();
  refresh();
  view("dm-rec-keys-view");
};
$("keys-off").onclick = () => {
  inputs.keys = false;
  refresh();
  view("dm-rec-choose");
};
$("dm-rec-midi").onclick = () => {
  listen(true);
  learning = midiBase === null;
  inputs.midi = midiBase !== null;
  drawPiano();
  refresh();
  view("dm-rec-midi-view");
};
$("midi-learn").onclick = () => {
  learning = true;
  drawPiano();
};
$("dm-rec-tap").onclick = () => {
  view("dm-rec-tap-view");
  void liveTaps.open();
};
for (const b of document.querySelectorAll("#dm-rec-dialog [data-start]")) b.onclick = () => void begin();
for (const back of document.querySelectorAll("#dm-rec-dialog [data-back]"))
  back.onclick = () => {
    settle();
    view("dm-rec-choose");
  };
$("dm-rec-dialog").addEventListener("close", settle);
// Leaving a setup view keeps what is set up and drops what is half done: a lowest key still being learned, or a
// microphone opened but not calibrated.
function settle() {
  if (learning) {
    learning = false;
    if (midiBase !== null) inputs.midi = true;
  }
  if (!inputs.midi) listen(false);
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
function placeHit(struck, row) {
  if (!timer) return;
  const now = performance.now(),
    heard = (t) => now + (t - ctx.currentTime + ctx.baseLatency + (ctx.outputLatency || 0)) * 1000;
  let best, gap;
  for (const [t, step] of stepTimes) {
    const d = Math.abs(heard(t) - struck);
    if (best === undefined || d < gap) [best, gap] = [step, d];
  }
  if (best === undefined || gap > (15 / bpm() / 2) * 1000) return; // more than half a 16th from any step
  pattern[row][best] = true;
  paint();
  flash(instKeys[row].querySelector(".dm-led"));
}
$("dm-rec").onclick = record;
// Space starts and pauses from anywhere on the page. The listener sits on window in the capture phase, so it runs
// before the focused element sees the key, and cancelling keydown keeps a focused button from clicking (VERIFIED in
// Chromium by tests/docs/browser.py: without it a focused step key toggles), a select from opening and the page from
// scrolling. keyup is cancelled too. HYPOTHESIS: browsers that activate buttons on keyup need that; falsifier: in
// Firefox and Safari, a focused step key stays unchanged on Space with the keyup half removed. Held keys repeat
// keydown, so only the first one toggles.
for (const type of ["keydown", "keyup"])
  window.addEventListener(
    type,
    (e) => {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (type === "keydown" && !e.repeat) startOrPause();
    },
    { capture: true },
  );
$("dm-clear").onclick = () => {
  pattern[selected].fill(false);
  paint();
};
$("dm-quality").onchange = stop;
// The Latency setting is remembered on this device, including a step up after the engine fell behind.
const LATENCY_KEY = "dm909.latencyFrames";
try {
  const saved = localStorage.getItem(LATENCY_KEY);
  if ([...$("dm-latency").options].some((o) => o.value === saved)) $("dm-latency").value = saved;
} catch {}
$("dm-latency").onchange = () => {
  try {
    localStorage.setItem(LATENCY_KEY, $("dm-latency").value);
  } catch {}
  stop();
};
// The worker could not keep the ring filled, so the audio already dropped out. A larger ring tolerates longer stalls:
// step up one size and carry on from the same place, recording included; at the largest size only the hint is left.
let raising = false;
async function fellBehind(frames) {
  const sel = $("dm-latency");
  if (sel.selectedIndex === sel.options.length - 1) {
    msg(`The live buffer ran dry for ${frames} frames; try the 1× circuit rate.`);
    return;
  }
  if (raising) return;
  raising = true;
  const was = recording;
  sel.selectedIndex++;
  try {
    localStorage.setItem(LATENCY_KEY, sel.value);
  } catch {}
  pause();
  try {
    await startOrPause(); // clears the message line, so the note follows it and a re-arm error can still replace it
    msg(`The engine fell behind (${frames} frames of silence), so the latency went up to ${sel.selectedOptions[0].text}.`);
    if (was) {
      recording = was;
      if (liveTaps.ready()) await liveTaps.arm({ tap: (struck) => placeHit(struck, selected), end: () => {} });
    }
    recButton(!!recording);
  } catch (e) {
    msg(e.message);
  } finally {
    raising = false;
  }
}
$("dm-roms").onchange = async (e) => {
  try {
    const added = await readRoms(e.target.files);
    stop();
    roms = { ...roms, ...added };
    paint();
    $("dm-rom-status").textContent = `Loaded on this device: ${Object.keys(roms).join(", ")}. Loaded instruments now play through the emulated circuits.`;
    msg(roms.factory && !roms.firmware ? "Load the v4 program ROM to use the factory patterns." : "");
  } catch (err) {
    msg(err.message);
  } finally {
    e.target.value = "";
  }
};
$("dm-export").onclick = () => {
  const button = $("dm-export");
  button.disabled = true;
  msg("Rendering one bar and its decay tail…");
  const bar = pattern.map((row) => [...row]),
    tempo = bpm(),
    knobs = knobEvents(0);
  const worker = new Worker(new URL("./lib/demo/export-worker.js", import.meta.url), { type: "module" });
  const finish = (text) => {
    msg(text);
    button.disabled = false;
    worker.terminate();
  };
  worker.onerror = (e) => finish(e.message);
  worker.onmessage = async ({ data }) => {
    if (data.error) return finish(data.error);
    try {
      const bytes = await mixRecordings(data.bytes, bar, tempo, Object.fromEntries(knobs.map((k) => [k.knob, k.value])));
      const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `defuss-909-${slots[current].name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Math.round(tempo)}bpm.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      finish("Exported one bar and its tail as a 48 kHz WAV.");
    } catch (err) {
      finish(err.message);
    }
  };
  worker.postMessage({ roms, pattern: bar, bpm: tempo, knobs });
};
window.addEventListener("pagehide", stop);

liveTaps = setupTaps({ stopSequencer: stop, onChange: () => refresh() });
choose(0);
document.documentElement.dataset.ready = "";
