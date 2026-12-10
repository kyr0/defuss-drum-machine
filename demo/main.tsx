import { morph } from "defuss-morph";
import df$ from "defuss-query";
import { version } from "../package.json";
import { LiveDrumMachine, type DrumEvent, type RomSet } from "../dist/live.js";
import { tracks, stepEvents } from "./score.js";
import { readRoms } from "./rom-files.js";
import { downloadBlob, errorMessage } from "./download";
import { mountTapping } from "./tapping";

const voices = tracks as [string, number, number[]][];
const steps = Array.from({ length: 16 }, (_, i) => i);
const pattern = voices.map(([, , active]) => steps.map(step => active.includes(step)));
const message = (text: string) => df$("#message").text(text);
const tempo = () => Math.min(240, Math.max(40, Number(df$("#tempo").val()) || 128));

let context: AudioContext | undefined;
let live: LiveDrumMachine | undefined;
let opening: Promise<LiveDrumMachine> | undefined;
let roms: RomSet = {};
let loadVersion = 0;
let starting = false;
let timer: number | undefined;
let tick = 0;
let next = 0;
let currentStep = -1;
let markers: [number, number][] = [];

async function device() {
  if (!context || context.state === "closed") context = new AudioContext({ latencyHint: "interactive" });
  await context.resume();
  if (live) return live;
  if (opening) return opening;
  const version = loadVersion;
  const audio = context;
  const pending = LiveDrumMachine.open({
    context: audio,
    roms,
    oversampling: df$("#quality").val() === "1x" ? "1x" : "reference",
  }).then(session => {
    if (version !== loadVersion) {
      session.close();
      throw new Error("Audio configuration changed");
    }
    live = session;
    session.output.connect(audio.destination);
    df$("#engine").addClass("on").text(
      `${session.firmware ? "Firmware v4" : "Voice mode"} · ${session.variant.toUpperCase()} · ${audio.sampleRate / 1000} kHz`,
    );
    return session;
  });
  opening = pending;
  try {
    return await pending;
  } finally {
    if (opening === pending) opening = undefined;
  }
}

function indicator(step: number) {
  if (currentStep === step) return;
  if (currentStep >= 0) df$(`#tick-${currentStep}`).removeClass("now");
  currentStep = step;
  if (step >= 0) df$(`#tick-${step}`).addClass("now");
}

function stop() {
  window.clearInterval(timer);
  timer = undefined;
  markers = [];
  indicator(-1);
  df$("#play").prop("disabled", false);
  df$("#stop").prop("disabled", true);
  // Release the worker so queued and already buffered steps stop together.
  loadVersion++;
  live?.close();
  live = undefined;
  opening = undefined;
  df$("#engine").removeClass("on").text("Audio off");
}

async function audition(note: number) {
  try {
    const session = await device();
    await session.send(Uint8Array.of(0x99, note, 110));
    message("");
  } catch (error) {
    message(errorMessage(error));
  }
}

function StepGrid() {
  const available = (note: number) =>
    note === 42 || note === 46 ? !!roms.hihat : note === 49 ? !!roms.crash : note === 51 ? !!roms.ride : true;
  return <>
    <span />
    {steps.map(step => <span id={`tick-${step}`} class={`tick${step % 4 ? "" : " beat"}${step === currentStep ? " now" : ""}`}>{step + 1}</span>)}
    {voices.map(([name, note], row) => <>
      <button class="voice" disabled={!available(note)} onClick={() => void audition(note)}
        title={available(note) ? `Audition ${name}` : "Load this instrument’s ROM to audition it"}>{name}</button>
      {steps.map(step =>
        <button class={`step${Math.floor(step / 4) % 2 ? " alt" : ""}${pattern[row][step] ? " on" : ""}`}
          aria-label={`${name} step ${step + 1}`} aria-pressed={String(pattern[row][step])}
          onClick={() => { pattern[row][step] = !pattern[row][step]; drawGrid(); }} />)}
    </>)}
  </>;
}

function drawGrid() {
  morph(df$("#grid")[0], <StepGrid />);
}

function pump() {
  if (!live || !context) return;
  if (live.failure) {
    const { message: reason } = live.failure;
    stop();
    message(reason);
    return;
  }
  const stats = live.stats();
  const events: DrumEvent[] = [];
  while (next < stats.renderedFrames + context.sampleRate * 0.2) {
    const step = tick++ % 16;
    const frame = Math.round(next);
    events.push(...stepEvents(pattern, step, frame));
    markers.push([frame, step]);
    next += context.sampleRate * 60 / (4 * tempo());
  }
  if (events.length) void live.schedule(events).catch(error => { if (timer !== undefined) message(errorMessage(error)); });
  while (markers.length && markers[0][0] <= stats.playedFrames) indicator(markers.shift()![1]);
  if (stats.missingFrames) message(`Live buffer missed ${stats.missingFrames} frames.`);
}

async function play() {
  if (starting || timer !== undefined) return;
  starting = true;
  df$("#play").prop("disabled", true);
  const version = loadVersion;
  try {
    const session = await device();
    if (version !== loadVersion) return;
    message("");
    tick = 0;
    next = session.stats().renderedFrames + 512;
    pump();
    timer = window.setInterval(pump, 25);
    df$("#stop").prop("disabled", false);
  } catch (error) {
    if (version === loadVersion) {
      stop();
      message(errorMessage(error));
    }
  } finally {
    starting = false;
  }
}

async function loadRoms(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  df$(input).val("");
  if (!files.length) return;
  try {
    const added = await readRoms(files);
    stop();
    roms = { ...roms, ...added };
    drawGrid();
    df$("#rom-status").text("Loaded: " + Object.keys(roms).join(", "));
    message(roms.factory && !roms.firmware ? "Load the v4 program ROM to use the factory patterns." : "");
  } catch (error) {
    message(errorMessage(error));
  }
}

function exportWav() {
  df$("#export").prop("disabled", true);
  message("Rendering one bar and its decay tail…");
  const worker = new Worker(new URL("./export-worker.js", import.meta.url), { type: "module" });
  const done = (text: string) => {
    worker.terminate();
    df$("#export").prop("disabled", false);
    message(text);
  };
  worker.onerror = event => done(event.message);
  worker.onmessage = ({ data }) => {
    if (data.error) return done(data.error);
    downloadBlob(new Blob([data.bytes], { type: "audio/wav" }), `defuss-909-${Date.now()}.wav`);
    done("");
  };
  worker.postMessage({ roms, pattern, bpm: tempo() });
}

function Demo() {
  return <>
    <header>
      <div class="brand">defuss<span>/</span>audio</div>
      <div class="engine" id="engine">Audio off</div>
    </header>
    <h1>Drum Machine<span class="model">DM-909</span></h1>
    <section class="transport" aria-label="Transport">
      <button class="primary" id="play" onClick={play}>Play pattern</button>
      <button id="stop" disabled onClick={stop}>Stop</button>
      <label>Tempo <span><input id="tempo" type="number" min="40" max="240" step="0.01" value="128" /> BPM</span></label>
      <label>Live circuit rate <select id="quality" onChange={stop}><option value="reference">Reference</option><option value="1x">1×</option></select></label>
      <button id="export" class="export" onClick={exportWav}>Export WAV ↓</button>
    </section>
    <div class="seq-title"><h2>Step sequencer</h2><span>16 steps · 4/4</span></div>
    <div class="scroll"><div id="grid" role="group" aria-label="Pattern editor"><StepGrid /></div></div>
    <div class="note">Click an instrument to play it. Click a step to edit the pattern.</div>
    <div id="tap-demo" />
    <section class="roms"><div>
      <h2>Local ROMs</h2>
      <p id="rom-status">Analog voices ready. Load the hi-hat, crash and ride ROMs to enable the cymbals.</p>
    </div><label class="file">Load ROMs or ZIP<input id="roms" type="file" multiple onChange={loadRoms} /></label></section>
    <output id="message" aria-live="polite" />
    <a id="demo-download" hidden />
    <footer><span>defuss-drum-machine {version}</span><a href="../README.md">Engine documentation ↗</a></footer>
  </>;
}

morph(df$("#dm-demo")[0], <Demo />);
df$(window).on("pagehide", stop);
mountTapping(df$<HTMLElement>("#tap-demo")[0], {
  stop, projectTempo: tempo,
  applyBar(indices, bpm) {
    stop();
    pattern[0] = steps.map(step => indices.includes(step));
    drawGrid();
    df$("#tempo").val(String(Math.round(bpm * 100) / 100));
  },
});
