import { morph } from 'defuss-morph';
import { df$ } from 'defuss-query';
import { ACCENT808, ACCENT808_VELOCITY, GM808, readPattern808, writePattern808, type Command808, type Live808 } from '../../src/dm808.js';
import { encodeWav } from '../../demo/wav.js';
import { SamplePlayer, UserSamples, dropFile } from '../shared/user-samples.js';
import { midiInput, midiProblem, noteOn } from '../shared/midi.js';
import { USER, grouped, loadUser, sameName, soundFollower, stepOption, storeUser } from '../shared/presets.js';
import { KITS808, checkKit, kitKnobs, type Kit808 } from './kits.js';
import { AudioPanel, assetBase } from './audio.js';
import type { ExportMessage, ExportRequest } from './export-worker.js';
import { FullGrid, optionLabel, Panel, type FullView } from './panel.js';
import { PATTERNS808, presetParts, presetRows, type Pattern808Preset } from './patterns.js';
import { bpm, defaults, INITIAL_KNOBS, OPTIONS, readSettings, STRIP_BITS, STRIPS, tempoFor, validRam, type Knob, type PanelSwitch, type Switch } from './state.js';

const SETTINGS_KEY = 'defuss.dm808.panel.v1';
function savedSettings() {
  try { return readSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')); }
  catch { return defaults(); }
}
const settings = savedSettings();
// The panel's knobs are defuss-shadcn's (panel.tsx Dial), whose scripts register on ddf$.defussGlobals() (VERIFIED: a
// probe on the 909 page found the components there, not on the df$ global). The tempo knob runs in BPM along the tempo
// pot's curve at the fine knob's setting; each rotary switch writes its position's name. A page without the knob
// script stops here instead of showing knobs that do not turn.
type KnobRegistry = {
  scale(name: string, scale: {value(position: number): number; position(value: number): number}): void;
  format(name: string, format: (value: number) => string): void;
};
const knobs = (globalThis as {ddf$?: {defussGlobals(): {knob?: KnobRegistry}}}).ddf$?.defussGlobals().knob;
if (!knobs) throw new Error('The knob component did not load');
knobs.scale('dm808-tempo', {value: position => bpm(position, settings.fine), position: speed => tempoFor(speed, settings.fine)});
const nameSwitch = (name: 'mode' | 'instrument' | 'autoFill') =>
  knobs.format('dm808-' + name, position => optionLabel(name, position, settings.panel.mode));
(['mode', 'instrument', 'autoFill'] as const).forEach(nameSwitch);
morph(df$<HTMLElement>('#dm808-root').get(0)!, <Panel settings={settings} />);
let saveTimer = 0;
function writeSettings() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* The panel remains usable without local storage. */ }
}
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(writeSettings, 100);
}
// A change within the last 100 ms is written before the page goes away.
df$(window).on('pagehide', () => { if (saveTimer) writeSettings(); });
const status = (message: string) => df$('#status').text(message);
const report = (error: unknown) => status(error instanceof Error ? error.message : String(error));
const attempt = (work: Promise<unknown>) => { void work.catch(report); };
let running = false;
function showState() {
  const trackMode = settings.panel.mode >= 4;
  const pattern = settings.panel.mode <= 2 ? settings.editSlot : settings.basic;
  const selection = trackMode ? 'Track ' + (settings.panel.instrument+1)
    : pattern < 12 ? 'Rhythm ' + (pattern+1) : 'Fill ' + (pattern-11);
  status(`${running ? 'Playing' : 'Stopped'} · ${OPTIONS.mode[settings.panel.mode]} · ${selection}`);
}
const indicators = Array<boolean>(20).fill(false);
function displayLeds(leds: number[]) {
  indicators.forEach((previous,index) => {
    const lit = (leds[index] ?? 0) > .14;
    if (previous === lit) return;
    indicators[index] = lit;
    if (index < 16) df$('#dm808-step-' + index).attr('aria-pressed',String(lit));
    else df$('#led-' + index).toggleClass('lit',lit);
  });
}
function showRun(on: boolean) {
  running = on;
  df$('#run').attr('aria-pressed',String(on));
}
const audio = new AudioPanel(settings, on => {
  df$('#power').attr('aria-pressed',String(on));
  if (on) showState();
  else {
    showRun(false);
    displayLeds([]);
    released.clear();
    status('Power off.');
  }
});
let polling = false;
window.setInterval(async () => {
  const engine = audio.live;
  if (!engine || polling || document.hidden) return;
  polling = true;
  try {
    const [panel, {triggers}] = await Promise.all([engine.panel(), engine.readTriggers()]);
    if (audio.live === engine) {
      displayLeds(panel.leds);
      const context = audio.context!, played = engine.stats().playedFrames;
      // A trigger whose frame played more than 50 ms ago is dropped, not played late: after a hidden tab (no polls),
      // the whole backlog would otherwise sound at once.
      for (const {frame, mask} of triggers) if (frame >= played - context.sampleRate * .05) STRIPS.forEach((_, index) => {
        if (replacedStrip(index) && mask & (1 << STRIP_BITS[index]))
          attempt(playStrip(index, !!(mask & ACCENT808), context.currentTime + (frame - played) / context.sampleRate));
      });
    }
  } catch (error) {
    if (audio.live === engine && engine.failure) {
      try { await audio.powerOff(); } catch { /* Power-down still releases the failed worker. */ }
      report(error);
    }
  } finally { polling = false; }
}, 40);
function toggleRun() {
  const next = !running;
  showRun(next);
  showState();
  // Capture the requested edge before async boot so rapid start/stop retains both edges.
  attempt(audio.send({type:'panel',name:'run',value:Number(next)}, true).catch(error => {
    showRun(false); throw error;
  }));
}
df$('#run').on('click',toggleRun);
df$('#power').on('click', () => { attempt(audio.active ? audio.powerOff() : audio.powerOn()); });

function setSelector(name: PanelSwitch, value: number) {
  if (settings.panel[name] === value) return;
  const previous = settings.panel[name];
  settings.panel[name] = value;
  df$('#switch-' + name).val(String(value));
  if (name === 'mode') {
    if (previous > 2 && value <= 2) settings.editSlot = settings.basic;
    const caption = value >= 4 ? 'Rhythm track' : 'Instrument select';
    df$('#label-instrument').text(caption);
    df$('#turn-instrument').attr('aria-label', caption);
    nameSwitch('instrument');
    const select = df$('#switch-instrument');
    select.morph(OPTIONS.instrument.map((_,i) => <option value={i}>{optionLabel('instrument',i,value)}</option>));
    select.val(String(settings.panel.instrument)).attr('aria-label',caption);
  }
  showKnob(knobInput('turn-' + name), value);
  if (name === 'mode' || name === 'instrument' || name === 'autoFill') {
    if (name === 'instrument') df$<HTMLButtonElement>('[data-instrument]').each(function() {
      const key = df$(this);
      key.attr('aria-pressed', String(Number(key.data('instrument')) === value));
    });
  }
  saveSettings();
  attempt(audio.send({type:'panel', name, value}));
  if (audio.active) showState();
}
df$<HTMLSelectElement>('select[data-selector]').on('change', function() {
  const select = df$(this);
  setSelector(select.data('selector') as PanelSwitch, Number(select.val()));
});
df$<HTMLInputElement>('input[data-turn]').on('input', function() {
  if (!echo) setSelector(this.dataset.turn as PanelSwitch, Number(this.value));
});
function setSwitch(name: Switch, on: boolean) {
  if (settings.switches[name] === on) return;
  settings.switches[name] = on;
  df$('#alt-' + name).attr('aria-pressed',String(on));
  saveSettings();
  attempt(audio.send({type:'switch',name,on}));
}
df$<HTMLButtonElement>('[data-alt]').on('click',function() {
  const name = df$(this).data('alt') as Switch;
  setSwitch(name, !settings.switches[name]);
});
df$<HTMLButtonElement>('[data-instrument]').on('click', function(event) {
  const button = df$(this), index = Number(button.data('instrument'));
  setSelector('instrument',index);
  const voice = STRIPS[index].voice;
  if (voice) {
    if (replacedStrip(index)) attempt(audio.powerOn().then(() => playStrip(index, event.shiftKey)));
    else attempt(audio.send({type:'hit', voice, accent:event.shiftKey}, true));
    sounding(voice);
  }
});

function sounding(voice: string) {
  const index = STRIPS.findIndex(strip => strip.voice === voice);
  const plate = df$('[data-instrument="' + index + '"]');
  plate.addClass('sounding');
  window.setTimeout(() => plate.removeClass('sounding'), 140);
}
// MIDI plays the voices by default with the General MIDI drum map (GM808), on any channel. A conga, claves or maracas
// note flips its channel's selector switch, so the panel shows the switch where the note put it. Why flip the switch
// instead of playing the conga behind the panel's back: the board has one circuit per channel, so the switch is what
// decides which of the two sounds. VERIFIED: tests/docs/dm808.py: note 64 sets the low-conga switch, note 41 resets it.
function onMidi(event: MIDIMessageEvent) {
  const on = noteOn(event.data), gm = on && GM808[on[0]];
  if (!gm) return;
  if (gm.selector && settings.switches[gm.selector.name] !== gm.selector.on) {
    settings.switches[gm.selector.name] = gm.selector.on;
    df$('#alt-' + gm.selector.name).attr('aria-pressed', String(gm.selector.on));
    saveSettings();
  }
  sounding(gm.voice);
  attempt(audio.send({type:'midi', bytes:Uint8Array.from(event.data!)}, true));
  const index = STRIPS.findIndex(strip => strip.voice === gm.voice);
  if (replacedStrip(index)) attempt(audio.powerOn().then(() => playStrip(index, on![1] >= ACCENT808_VELOCITY)));
}
const midiIn = midiInput(onMidi, names => {
  df$('#midi-in').attr('aria-pressed', 'true').find('.midi-state').text(names.length ? names.join(', ') : 'no device');
});
// Connecting inside the click also powers the machine on, so the first note sounds at once.
df$('#midi-in').on('click', () => attempt(Promise.all([midiIn.connect(), audio.powerOn()]).catch(error => {
  throw new Error('MIDI: ' + midiProblem(error));
})));

type DialId = Knob | 'tempo' | 'fine';
function readDial(id: DialId) { return id === 'tempo' || id === 'fine' ? settings[id] : settings.knobs[id]; }
// True while the page writes a knob: the knob redraws from its input's input event, which is then not the player's.
let echo = false;
function knobInput(id: string) { return df$<HTMLInputElement>('#' + id).get(0); }
/** Shows `value`, in the knob's units, on the knob of `input`. */
function showKnob(input: HTMLInputElement | undefined, value: number) {
  if (!input) return;
  echo = true;
  input.value = String(value);
  input.dispatchEvent(new Event('input', {bubbles:true}));
  echo = false;
}
/** Sets a dial from 0 to 1 (the tempo dial's position, not its BPM) and sends it; `turned` when its own knob moved. */
function setDial(id: DialId, fraction: number, turned = false) {
  const value = Math.max(0, Math.min(1,fraction));
  if (readDial(id) === value) return;
  if (id === 'tempo' || id === 'fine') {
    settings[id] = value;
    const speed = bpm(settings.tempo,settings.fine), tempo = knobInput('control-tempo');
    // The fine knob moves the whole tempo range; the tempo knob keeps its position, so its BPM changes.
    if (id === 'fine' && tempo) { tempo.min = String(bpm(0,settings.fine)); tempo.max = String(bpm(1,settings.fine)); }
    if (!turned || id === 'fine') showKnob(tempo, speed);
    if (!turned && id === 'fine') showKnob(knobInput('control-fine'), value);
    attempt(audio.send({type:'panel',name:'tempo',value:speed}));
  } else {
    settings.knobs[id] = value;
    if (!turned) showKnob(knobInput('control-' + id), value);
    attempt(audio.send({type:'knob',knob:id,value}));
  }
  saveSettings();
  kitState();
}

// Sound presets, as on the 909: factory presets (kits.ts) and the player's own, saved in this browser and listed first.
// Choosing one sets every voice knob; the save key is lit while a voice knob differs from the chosen preset (compared
// at 0.01). Master volume stays where it is. VERIFIED: tests/docs/dm808.py chooses presets, saves an edited one and
// finds it after a reload.
const USER_KITS = 'defuss.dm808.userKits.v1';
const kitList: Kit808[] = [...KITS808, ...loadUser(USER_KITS, (entry: Kit808) =>
  ({...checkKit({group:USER, name:entry.name, knobs:entry.knobs}), user:true}))];
const kitId = (entry: Kit808) => (entry.user ? 'user:' : '') + entry.name;
let currentKit = Math.max(0, kitList.findIndex(entry => kitId(entry) === settings.kit));
function soundEdited() {
  const target = kitKnobs(kitList[currentKit]);
  return (Object.keys(target) as (keyof typeof target)[]).some(id => Math.round(settings.knobs[id]*100) !== Math.round(target[id]*100));
}
function kitState() {
  df$('#kit').val(String(currentKit));
  df$('#kit-save').prop('disabled', !soundEdited());
}
function listKits() {
  grouped(df$<HTMLElement>('#kit'), kitList, entry => entry.name);
  kitState();
}
function applyKit(index: number) {
  currentKit = (index + kitList.length) % kitList.length;
  settings.kit = kitId(kitList[currentKit]);
  for (const [id, value] of Object.entries(kitKnobs(kitList[currentKit])) as [Knob, number][]) setDial(id, value);
  saveSettings();
  kitState();
}
listKits();
// A pattern the player chooses brings its style's sound preset, asking first when knobs changed (shared/presets.tsx).
const sound = soundFollower({kits:kitList, chosen:() => currentKit, edited:soundEdited, apply:applyKit});
function chooseKit(index: number) {
  sound.chose();
  applyKit(index);
}
df$('#kit').on('change', () => chooseKit(Number(df$('#kit').val())));
df$('#kit-prev').on('click', () => chooseKit(stepOption(df$<HTMLElement>('#kit'), -1)));
df$('#kit-next').on('click', () => chooseKit(stepOption(df$<HTMLElement>('#kit'), 1)));
// One save dialog for sound and pattern presets; it remembers which of the two it was opened for.
let savingKind: 'kit' | 'pattern' = 'kit';
function askName(kind: typeof savingKind, entry: {name: string; user?: boolean}) {
  savingKind = kind;
  df$('#save-title').text(kind === 'kit' ? 'Save sound preset' : 'Save pattern preset');
  df$('#save-name').val(entry.user ? entry.name : '');
  df$<HTMLDialogElement>('#save-dialog').get(0)!.showModal();
}
df$('#kit-save').on('click', () => askName('kit', kitList[currentKit]));
// The submit event runs before the dialog closes; Cancel submits with value "cancel", Escape does not submit.
df$('#save-dialog form').on('submit', (event: SubmitEvent) => {
  const name = String(df$('#save-name').val() ?? '').trim();
  if ((event.submitter as HTMLButtonElement | null)?.value !== 'save' || !name) return;
  if (savingKind === 'pattern') { savePattern(name); return; }
  const {volume: _volume, ...voices} = settings.knobs;
  const entry: Kit808 = {group:USER, name, user:true, knobs:{...voices}};
  const at = kitList.findIndex(sameName(name));
  if (at < 0) kitList.push(entry); else kitList[at] = entry;
  currentKit = at < 0 ? kitList.length - 1 : at;
  settings.kit = kitId(entry);
  const problem = storeUser(USER_KITS, kitList.filter(k => k.user).map(({name, knobs}) => ({name, knobs})));
  if (problem) status(problem);
  saveSettings();
  listKits();
});
// A turned, typed or reset knob: its value is in the knob's units (BPM for the tempo knob).
df$<HTMLInputElement>('input[data-dial]').on('input', function() {
  if (echo) return;
  const id = this.dataset.dial as DialId, value = Number(this.value);
  setDial(id, id === 'tempo' ? tempoFor(value, settings.fine) : value, true);
});

type Contact = number | 'clear' | 'fill';
const contactButton = (key: Contact) => typeof key === 'number' ? '#dm808-step-' + key : '#' + key;
const matrix = (key: Contact, down:boolean): Command808 => typeof key === 'number'
  ? {type:'key',step:key,down} : {type:'panel',name:key,value:Number(down)};
function noteSelection(key: Contact) {
  if (typeof key !== 'number') return;
  if (settings.panel.mode < 4 && (!running || settings.panel.mode === 3)) {
    if (settings.panel.mode <= 2) settings.editSlot = key;
    if (key<12) settings.basic = key; else settings.fillSlot = key;
  }
  saveSettings();
  showState();
}
interface KeyStroke {key:Contact; start:Promise<{engine:Live808; frame:number}>; minFrames:number}
const strokes = new Map<string,KeyStroke>();
// A second activation of the same key waits for the preceding physical release.
// This also preserves two quick clicks entered while the Wasm is still booting.
const released = new Map<Contact, Promise<{engine:Live808; frame:number} | undefined>>();
const held = new Map<Contact,KeyStroke>();
function press(key: Contact, source:string) {
  if (strokes.has(source)) return;
  const active = held.get(key);
  if (active) { strokes.set(source,active); return; }
  const session = audio.powerOn();
  noteSelection(key);
  const writing = running && (settings.panel.mode===1 || settings.panel.mode===2);
  const step = 60 / bpm(settings.tempo,settings.fine) / [3,6,4,8][settings.panel.prescale];
  const minFrames = Math.ceil(audio.rate * (writing ? step + .012 : .085));
  const start = Promise.all([session,released.get(key)]).then(async ([engine,previous]) => {
    const next = previous?.engine === engine ? previous.frame + Math.ceil(audio.rate*.025) : 0;
    const frame = Math.max(audio.frame(engine),next);
    await engine.schedule([{frame,command:matrix(key,true)}]);
    return {engine,frame};
  });
  const stroke = {key,start,minFrames};
  held.set(key,stroke);
  strokes.set(source,stroke);
  df$(contactButton(key)).addClass('held');
  attempt(start);
}
function release(source:string) {
  const stroke = strokes.get(source);
  if (!stroke) return;
  strokes.delete(source);
  if (Array.from(strokes.values()).includes(stroke)) return;
  held.delete(stroke.key);
  df$(contactButton(stroke.key)).removeClass('held');
  const up = stroke.start.then(async ({engine,frame:start}) => {
    if (audio.live !== engine) return;
    const frame = Math.max(audio.frame(engine),start+stroke.minFrames);
    await engine.schedule([{frame,command:matrix(stroke.key,false)}]);
    return {engine,frame};
  });
  released.set(stroke.key, up.catch(() => undefined));
  attempt(up);
}
function keyOn(button: HTMLButtonElement): Contact {
  const el = df$(button), step = el.data('step');
  return step !== undefined ? Number(step) : el.attr('id') as 'clear'|'fill';
}
const matrixButtons = df$<HTMLButtonElement>('[data-step], #clear, #fill');
matrixButtons.on('pointerdown',function(event) {
  if (event.button !== 0) return;
  this.setPointerCapture(event.pointerId);
  press(keyOn(this),'pointer' + event.pointerId);
}).on('click',function(event) {
  // Native keyboard / assistive-technology activation has no pointerdown/up pair.
  if (event.detail !== 0) return;
  const key = keyOn(this), source = 'activate' + key;
  press(key,source); release(source);
});
function endPointer(event: PointerEvent) {
  release('pointer' + event.pointerId);
}
df$(window).on('pointerup',endPointer).on('pointercancel',endPointer).on('blur', () => {
  for (const id of Array.from(strokes.keys())) release(id);
});
const KEY_CODES = ['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8',
  'KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI'];
df$(window).on('keydown',event => {
  if (event.metaKey || event.ctrlKey || event.altKey || !(event.target instanceof Element)) return;
  const target = df$(event.target);
  if (target.closest('input, select, textarea, [contenteditable=true]').length) return;
  const focusedControl = target.closest('button, a, summary').length;
  if (focusedControl && (event.code === 'Space' || event.code === 'Enter')) return;
  if (event.code === 'Space') {
    event.preventDefault(); if (!event.repeat) toggleRun(); return;
  }
  const key = KEY_CODES.indexOf(event.code);
  const contact:Contact | undefined = key >= 0 ? key : event.code === 'Backspace' ? 'clear' : event.code === 'Enter' ? 'fill' : undefined;
  if (contact === undefined) return;
  event.preventDefault();
  if (!event.repeat) press(contact,event.code);
}).on('keyup',event => {
  if (strokes.has(event.code)) { event.preventDefault(); release(event.code); }
});

let saving = false;
async function checkpoint() {
  if (saving || !audio.live) return;
  saving = true;
  try { await audio.remember(); } finally { saving = false; }
}
window.setInterval(() => { attempt(checkpoint()); }, 2200);
df$(document).on('visibilitychange',() => { if (document.hidden) attempt(checkpoint()); });
df$(window).on('pagehide',() => { attempt(checkpoint()); });
df$('#save-ram').on('click',() => attempt((async () => {
  const bytes = await audio.snapshot() ?? await (await audio.powerOn()).saveRam();
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/octet-stream'}));
  df$<HTMLAnchorElement>('#memory-download').attr('href',url).get(0)?.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  status('Saved 4,096 RAM cells.');
})()));
function fileAction(id:string, action:(file:File) => Promise<void>) {
  df$<HTMLInputElement>(id).on('change',function() {
    const input = df$(this), file = input.prop('files')?.[0];
    input.val('');
    if (file) attempt(action(file));
  });
}
fileAction('#ram-file', async file => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!validRam(bytes)) throw new Error('Memory must contain exactly 4,096 four-bit cells.');
  // Reboot with the restored battery so any queued writes to the former RAM are discarded.
  const wasOn = audio.active;
  await audio.powerOff();
  await audio.restoreRam(bytes);
  if (wasOn) await audio.powerOn();
  status('Restored rhythm memory from ' + file.name + '.');
});
async function changeFirmware(bytes?:Uint8Array,name?:string) {
  try {
    await audio.replaceFirmware(bytes,name);
    status('Controller ready · ' + audio.firmwareLabel);
  } finally {
    df$('#firmware-name').text(audio.firmwareLabel);
    df$('#use-free').prop('disabled',!audio.firmware);
  }
}
fileAction('#rom-file',async file => {
  if (file.size !== 2048) throw new Error('The controller ROM must contain exactly 2,048 bytes.');
  await changeFirmware(new Uint8Array(await file.arrayBuffer()),file.name);
});
df$('#use-free').on('click',() => attempt(changeFirmware()));

let renderWorker: Worker | undefined;
let renderId = 0;
let downloadUrl: string | undefined;
function stopRender(message:string) {
  ++renderId;
  renderWorker?.terminate();
  renderWorker = undefined;
  df$('#render').text('Render from start');
  df$('#export-status').text(message);
}
async function renderWav() {
  if (renderWorker) { stopRender('Render canceled.'); return; }
  const id = ++renderId;
  const worker = new Worker(new URL('../lib/ui/dm808-export.js',document.baseURI),{type:'module',name:'dm808-wav'});
  renderWorker = worker;
  if (downloadUrl) { URL.revokeObjectURL(downloadUrl); downloadUrl=undefined; }
  df$('#download').prop('hidden',true).attr('href',null);
  df$('#render').text('Cancel render');
  df$('#export-status').text('Rendering…');
  const beats = Number(df$('#render-beats').val());
  worker.onmessage = async ({data}:MessageEvent<ExportMessage>) => {
    if (id !== renderId) return;
    if ('progress' in data) { df$('#export-status').text(`Rendering ${data.progress}%`); return; }
    if ('error' in data) { stopRender(data.error); return; }
    let wav = data.wav;
    try { wav = await mixSamples(data.wav, data.triggers); } catch (error) { stopRender(error instanceof Error ? error.message : String(error)); return; }
    if (id !== renderId) return;
    downloadUrl = URL.createObjectURL(new Blob([wav],{type:'audio/wav'}));
    df$('#download').attr('href',downloadUrl).attr('download',`dm808-${beats}-beats.wav`).prop('hidden',false);
    stopRender('48 kHz stereo · PCM16');
  };
  worker.onerror = event => { if (renderId === id) stopRender(event.message || 'The audio export worker could not start.'); };
  try {
    const request: ExportRequest = {settings:structuredClone(settings),firmware:audio.firmware,assetBase,beats,ram:await audio.snapshot(),
      silenced:audio.silencedLevels};
    if (renderId === id) worker.postMessage(request);
  } catch (error) {
    if (renderId === id) stopRender(error instanceof Error ? error.message : String(error));
  }
}
df$('#render').on('click',() => attempt(renderWav()));

// Full Pattern, as on the 909: every instrument of the selected rhythm at once, read from the battery RAM (the
// rhythm the step keys select, in the variation the A/B keys show). A click toggles one step: through the board's
// pattern command while the machine is on, in the saved memory while it is off. The grid follows the memory, so steps
// written on the panel's own keys appear within a fraction of a second. Why read the memory on a timer instead of
// mirroring edits: steps written on the panel's keys change the RAM inside the emulated controller, which the page
// only sees through it. VERIFIED: tests/docs/dm808.py toggles a cymbal step and reads it back 900 ms later.
let fullVariation = settings.panel.variation === 2 ? 1 : 0, fullView: FullView | undefined, fullShown = '';
const fullSlot = () => settings.panel.mode <= 2 ? settings.editSlot : settings.basic;
const stripNames = () => STRIPS.map(strip => strip.alternative && settings.switches[strip.alternative[1]] ? strip.alternative[0] : strip.name);
function showFull(view: FullView | undefined) {
  const key = JSON.stringify(view ?? null);
  if (key === fullShown) return;
  fullShown = key;
  fullView = view;
  df$('#full-grid').morph(<FullGrid view={view} />);
  patternState();
  if (view) df$('#full-what').text(`${view.slot < 12 ? 'Rhythm ' + (view.slot + 1) : 'Fill ' + (view.slot - 11)}, variation ${'AB'[view.variation]}: `
    + (view.editable ? 'every instrument at once. A click sets or clears a step in the rhythm memory.'
      : 'its pre-scale is not one the panel can select, so the grid only shows it.'));
}
// An edit reaches the RAM a few milliseconds later; until then a read would show the old step.
let fullReading = false, fullHold = 0;
async function refreshFull() {
  if (fullReading || performance.now() < fullHold) return;
  fullReading = true;
  try {
    const ram = await audio.snapshot(), slot = fullSlot();
    const pattern = ram && readPattern808(ram, slot, fullVariation);
    showFull(pattern ? {slot, variation:fullVariation, parts:[pattern.first, pattern.second], names:stripNames(),
      editable:pattern.prescale !== undefined, prescale:pattern.prescale} : undefined);
  } finally { fullReading = false; }
}
async function toggleFull(row: number, part: number, step: number) {
  const view = fullView, ram = await audio.snapshot();
  if (!view || !ram) return;
  const pattern = readPattern808(ram, view.slot, view.variation);
  if (pattern.prescale === undefined) return;
  const parts = [pattern.first, pattern.second];
  if (step >= parts[part].length) return;
  parts[part][step] ^= 1 << STRIP_BITS[row];
  const write = {slot:view.slot, variation:view.variation, first:parts[0], second:parts[1], prescale:pattern.prescale};
  fullHold = performance.now() + 250;
  if (audio.live) await audio.send({type:'pattern', ...write});
  else await audio.restoreRam(writePattern808(ram, view.slot, view.variation, write));
  showFull({...view, parts});
}
df$('#full-grid').on('click', event => {
  const cell = (event.target as Element).closest<HTMLButtonElement>('.full-cell');
  if (cell && !cell.disabled) attempt(toggleFull(Number(cell.dataset.row), Number(cell.dataset.part), Number(cell.dataset.step)));
});
for (const [id, variation] of [['#full-a', 0], ['#full-b', 1]] as const) df$(id).on('click', () => {
  fullVariation = variation;
  df$('#full-a').attr('aria-pressed', String(variation === 0));
  df$('#full-b').attr('aria-pressed', String(variation === 1));
  attempt(refreshFull());
});
df$('#full-a').attr('aria-pressed', String(fullVariation === 0));
df$('#full-b').attr('aria-pressed', String(fullVariation === 1));
window.setInterval(() => { if (!document.hidden) attempt(refreshFull()); }, 300);

// Pattern presets, as on the 909: factory grooves and fills (patterns.ts) and the player's own, saved in this browser
// and listed first. Choosing one writes it into the rhythm Full Pattern shows, in both variations, so the choice plays
// whatever the variation switch says; it sets the tempo (fills keep it) and the selector switch of each channel the
// preset plays. Writing goes through the board's pattern command while the machine is on and into the saved memory
// while it is off, as a Full Pattern click does. Save is lit while the rhythm shown differs from the chosen preset and
// keeps the shown rhythm with the tempo. Why the rhythm Full Pattern shows and not a fixed slot: that is the rhythm the
// player sees and edits, and the 909 page likewise replaces the pattern in view. VERIFIED: tests/docs/dm808.py chooses
// presets with the power on and off, reads them back from the memory, saves one and finds it after a reload.
const USER_PATTERNS = 'defuss.dm808.userPatterns.v1';
const patternList: Pattern808Preset[] = [...PATTERNS808, ...loadUser(USER_PATTERNS, (entry: Pattern808Preset) => {
  const preset = {group:USER, name:entry.name, bpm:entry.bpm, prescale:entry.prescale, rows:entry.rows, user:true};
  presetParts(preset);
  return preset;
})];
const patternId = (entry: Pattern808Preset) => (entry.user ? 'user:' : '') + entry.name;
let currentPattern = Math.max(0, patternList.findIndex(entry => patternId(entry) === settings.pattern));
// Factory presets are numbered 01 to 52; the player's U01, U02, … in the order they were first saved.
const patternNumber = (index: number) => patternList[index].user
  ? 'U' + String(index - PATTERNS808.length + 1).padStart(2, '0') : String(index + 1).padStart(2, '0');
function patternState() {
  df$('#pattern').val(String(currentPattern));
  const view = fullView, chosen = presetParts(patternList[currentPattern]);
  df$('#pattern-save').prop('disabled', !view?.editable || (view.prescale === chosen.prescale
    && JSON.stringify(view.parts) === JSON.stringify([chosen.first, chosen.second])));
}
function listPatterns() {
  grouped(df$<HTMLElement>('#pattern'), patternList, (entry, index) => `${patternNumber(index)} · ${entry.name}`);
  patternState();
}
async function applyPattern(index: number) {
  currentPattern = (index + patternList.length) % patternList.length;
  const entry = patternList[currentPattern], slot = fullSlot();
  const {first, second, prescale, switches} = presetParts(entry);
  settings.pattern = patternId(entry);
  if (entry.bpm !== null) setDial('tempo', tempoFor(entry.bpm, settings.fine));
  for (const [name, on] of Object.entries(switches) as [Switch, boolean][]) setSwitch(name, on);
  saveSettings();
  fullHold = performance.now() + 250;
  showFull({slot, variation:fullVariation, parts:[first, second], names:stripNames(), editable:true, prescale});
  const write = (variation: number) => ({type:'pattern' as const, slot, variation, first, second, prescale});
  const ram = audio.live ? undefined : await audio.snapshot();
  if (ram) await audio.restoreRam(writePattern808(writePattern808(ram, slot, 0, write(0)), slot, 1, write(1)));
  else for (const variation of [0, 1]) await audio.send(write(variation), true); // without a memory yet, this powers on
  status(`${slot < 12 ? 'Rhythm ' + (slot + 1) : 'Fill ' + (slot - 11)} plays ${entry.name}.`);
}
function savePattern(name: string) {
  const view = fullView;
  if (view?.prescale === undefined) return;
  const entry: Pattern808Preset = {group:USER, name, user:true, bpm:Math.round(bpm(settings.tempo, settings.fine) * 10) / 10,
    prescale:view.prescale, rows:presetRows(view.parts, settings.switches)};
  const at = patternList.findIndex(sameName(name));
  if (at < 0) patternList.push(entry); else patternList[at] = entry;
  currentPattern = at < 0 ? patternList.length - 1 : at;
  settings.pattern = patternId(entry);
  const problem = storeUser(USER_PATTERNS, patternList.filter(p => p.user).map(({name, bpm, prescale, rows}) => ({name, bpm, prescale, rows})));
  if (problem) status(problem);
  saveSettings();
  listPatterns();
}
listPatterns();
async function choosePattern(index: number) {
  await applyPattern(index);
  await sound.follow(patternList[currentPattern]);
}
df$('#pattern').on('change', () => attempt(choosePattern(Number(df$('#pattern').val()))));
df$('#pattern-prev').on('click', () => attempt(choosePattern(stepOption(df$<HTMLElement>('#pattern'), -1))));
df$('#pattern-next').on('click', () => attempt(choosePattern(stepOption(df$<HTMLElement>('#pattern'), 1))));
df$('#pattern-save').on('click', () => askName('pattern', patternList[currentPattern]));
attempt(refreshFull());

// Samples dropped on a voice's name plate play in place of its circuit (shared/user-samples.ts), on this device. The
// circuit stays at level 0; the controller's trigger log says when the sequencer fires it, and clicks and MIDI notes
// play the sample directly. A sample plays at the file's own level, scaled by the voice's Level knob and the master
// volume relative to their power-on positions, and at 0.75 of that without accent. Why level 0 instead of a change to
// the board: the level knob is the voice's own control, so the other voices and the controller are untouched and the
// shipped Wasm stays as the audio evidence pins it. VERIFIED: tests/docs/dm808.py drops a WAV, reloads, hears it from
// the running sequencer and resets it.
const userSamples = new UserSamples('808');
const replacedStrip = (index: number) => index > 0 && !!STRIPS[index]?.voice && userSamples.has(STRIPS[index].short);
let player: SamplePlayer | undefined, playerContext: BaseAudioContext | undefined;
const sampleGain = (index: number, accent: boolean) => {
  const level = STRIPS[index].level;
  return (accent ? 1 : .75) * settings.knobs[level] / INITIAL_KNOBS[level] * settings.knobs.volume / INITIAL_KNOBS.volume;
};
async function playStrip(index: number, accent: boolean, when?: number) {
  const context = audio.context;
  if (!context) return;
  if (!player || playerContext !== context) [player, playerContext] = [new SamplePlayer(context, context.destination), context];
  const short = STRIPS[index].short;
  player.play(short, await userSamples.buffer(context, short), sampleGain(index, accent), when ?? context.currentTime);
}
async function mixSamples(wav: ArrayBuffer, triggers: {frame: number; mask: number}[]) {
  const hits = triggers.flatMap(({frame, mask}) => STRIPS.flatMap((_, index) =>
    replacedStrip(index) && mask & (1 << STRIP_BITS[index]) ? [{frame, index, accent:!!(mask & ACCENT808)}] : []));
  if (!hits.length) return wav;
  const rate = 48000, off = new OfflineAudioContext(2, (wav.byteLength - 44) / 4, rate);
  const source = new AudioBufferSourceNode(off, {buffer:await off.decodeAudioData(wav.slice(0))});
  source.connect(off.destination);
  source.start(0);
  const mixer = new SamplePlayer(off, off.destination);
  for (const {frame, index, accent} of hits)
    mixer.play(STRIPS[index].short, await userSamples.buffer(off, STRIPS[index].short), sampleGain(index, accent), frame / rate);
  const mixed = await off.startRendering();
  return encodeWav(mixed.getChannelData(0), mixed.getChannelData(1), rate) as ArrayBuffer;
}
function showSamples() {
  STRIPS.forEach((strip, index) => {
    if (!strip.voice) return;
    df$('[data-instrument="' + index + '"]').attr('data-user', replacedStrip(index) ? '' : null)
      .attr('title', replacedStrip(index) ? `Plays ${userSamples.name(strip.short)}, the sample you dropped here` : 'Select and audition ' + strip.name);
  });
  df$('#sample-list').morph(STRIPS.flatMap((strip, index) => replacedStrip(index) ? [<span class="sample-chip">{strip.short} · {userSamples.name(strip.short)}
    <button type="button" data-reset={String(index)} aria-label={'Use the circuit for ' + strip.name}>Use circuit</button></span>] : []));
  df$('#sample-none').prop('hidden', userSamples.ids().length > 0);
}
STRIPS.forEach((strip, index) => {
  const plate = df$('[data-instrument="' + index + '"]').get(0);
  if (!strip.voice || !plate) return;
  dropFile(plate, file => attempt((async () => {
    await userSamples.set(strip.short, file);
    await audio.silence(strip.level, true);
    showSamples();
    status(`${strip.name} plays ${file.name}.`);
    if (audio.context) await userSamples.buffer(audio.context, strip.short); // decode before the first hit
  })()));
});
df$('#sample-list').on('click', event => {
  const reset = (event.target as Element).closest<HTMLElement>('[data-reset]');
  if (!reset) return;
  const strip = STRIPS[Number(reset.dataset.reset)];
  attempt((async () => {
    await userSamples.remove(strip.short);
    await audio.silence(strip.level, false);
    showSamples();
    status(`${strip.name} plays its circuit again.`);
  })());
});
attempt(userSamples.load().then(async ids => {
  for (const id of ids) {
    const strip = STRIPS.find(s => s.short === id);
    if (strip?.voice) await audio.silence(strip.level, true);
  }
  showSamples();
}));

