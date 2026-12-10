import { morph } from "defuss-morph";
import df$ from "defuss-query";
import {
  TapMicrophone, TapGestureGrouper, groupTaps, BAND_EDGES, estimatePulse,
  fitCountIn, refineCountIn, anchoredClock, quantizeKicks,
  type RoomProfile, type TapProfile, type RollModel, type Take, type Tap, type Clock, type Kick,
} from "../dist/tapping.js";
import { downloadBlob, errorMessage } from "./download";

type Profile = RoomProfile | TapProfile;
type Stage = "" | "connect" | "room" | "train" | "distractors" | "example" | "file" | "record" | "finish";
interface TapHooks {
  stop(): void;
  projectTempo(): number;
  applyBar(steps: number[], bpm: number): void;
}
const isTrained = (profile?: Profile): profile is TapProfile => !!profile && "templates" in profile;
const field = (event: Event) => (event.currentTarget as HTMLInputElement).value;

async function analyseAudio(audio: AudioBuffer, profile: TapProfile): Promise<Take> {
  const pcm = new Float32Array(audio.length);
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = 0; i < pcm.length; i++) pcm[i] += data[i] / audio.numberOfChannels;
  }
  const worker = new Worker(new URL("./tap-file-worker.js", import.meta.url), { type: "module" });
  try {
    return await new Promise<Take>((resolve, reject) => {
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data);
      worker.onerror = event => reject(new Error(event.message));
      worker.postMessage({ pcm, profile }, [pcm.buffer]);
    });
  } finally {
    worker.terminate();
  }
}

function BandTable({ profile, mic, rate }: { profile?: Profile; mic?: TapMicrophone; rate?: number }) {
  if (!profile) return <>Measure the room, then tap once per cue at soft, normal and firm levels.</>;
  const rows = [
    ["Band (Hz)", profile.floorDb.map((_, i) => `${BAND_EDGES[i]}–${Math.min(BAND_EDGES[i + 1], profile.sampleRate / 2)}`)],
    ["Room (dBFS)", profile.floorDb.map(db => db.toFixed(1))],
  ] as [string, string[]][];
  if (isTrained(profile)) rows.push(["Tap above room + spread (dB)", profile.bandSnrDb.map(db => db.toFixed(1))]);
  const settings = mic?.settings;
  return <>
    <table><tbody>{rows.map(([title, cells]) => <tr><th scope="row">{title}</th>{cells.map(value => <td>{value}</td>)}</tr>)}</tbody></table>
    {settings && <p>{rate} Hz · AGC {String(settings.autoGainControl ?? "unknown")} · noise suppression {String(settings.noiseSuppression ?? "unknown")} · echo cancellation {String(settings.echoCancellation ?? "unknown")}</p>}
  </>;
}

export function mountTapping(host: HTMLElement, hooks: TapHooks) {
  let mic: TapMicrophone | undefined, context: AudioContext | undefined, profile: Profile | undefined;
  let deviceId = "", inputs: MediaDeviceInfo[] = [], surface = "Desk", profileKey = "";
  let take: Take | undefined, takeRoll: RollModel | undefined, clock: Clock | null = null;
  let captured: Tap[] = [], liveGroup = new TapGestureGrouper(), kicks: Kick[] = [];
  let mode = "count", gesture = "contacts", usedCount = 0, reviewNeeded = false;
  let candidates: { bpm: number; label: string }[] = [], candidate = 0, anchor = "";
  let bars: number[] = [], bar = 0, example = false, detailsOpen = false;
  let busy: Stage = "", epoch = 0, text = "Microphone off.";

  const chosenRoll = () => gesture === "roll" ? takeRoll : undefined;
  function played() {
    const taps = take?.taps ?? [], roll = chosenRoll();
    return roll ? groupTaps(taps, roll) : taps;
  }
  function status(value: string) { text = value; redraw(); }
  function pauseExample() { df$<HTMLAudioElement>("#tap-listen")[0]?.pause(); }

  async function devices() {
    try {
      const media = await navigator.mediaDevices.enumerateDevices();
      inputs = media.filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default");
      redraw();
    } catch { /* Device labels may be unavailable before permission. */ }
  }
  function store(result: Profile) {
    profile = result;
    try { localStorage.setItem(profileKey, JSON.stringify(result)); } catch { /* Storage is optional. */ }
  }
  async function run(stage: Stage, action: (current: () => boolean) => Promise<void>) {
    if (busy) return;
    const generation = epoch, current = () => generation === epoch;
    busy = stage;
    redraw();
    try { await action(current); }
    catch (error) { if (current()) status(errorMessage(error)); }
    finally { if (current()) { busy = ""; redraw(); } }
  }
  function receive(tap: Tap) {
    if (busy !== "record" || !liveGroup.accept(tap)) return;
    captured.push(tap);
    const times = captured.map(t => t.time);
    if (mode === "count") {
      if (times.length < 4) return status(`Count-in · ${times.length}/4`);
      if (times.length === 4) {
        const pulse = fitCountIn(times);
        return status(pulse ? `Pulse ${pulse.bpm.toFixed(1)} BPM. Play your kick pattern.` :
          "Uneven count-in. Finish and retake, or choose the grid manually.");
      }
      return status(`${times.length - 4} kick taps`);
    }
    const pulse = estimatePulse(times).candidates[0];
    status(`${times.length} taps${pulse ? " · suggested " + pulse.bpm.toFixed(1) + " BPM" : ""}`);
  }
  function disconnect() {
    epoch++;
    mic?.close();
    mic = undefined;
    if (context && context.state !== "closed") void context.close();
    context = undefined;
    busy = "";
    profile = undefined;
    status("Microphone off.");
  }
  function connect() {
    return run("connect", async current => {
      const audio = new AudioContext({ latencyHint: "interactive" });
      context = audio;
      let session: TapMicrophone;
      try {
        session = await TapMicrophone.open({
          context: audio, deviceId,
          onTap(tap) { if (current()) receive(tap); },
          onError(error) { if (current()) { disconnect(); status(error.message); } },
          onProgress(operation, index) {
            if (!current() || index >= 8) return;
            if (operation === "distractors") status(`Make unwanted sound ${index + 1} of 8 now, e.g. one keystroke.`);
            if (operation === "train") status(`Tap ${index + 1} of 8 now · ${["soft", "normal", "firm"][index % 3]}`);
          },
        });
      } catch (error) {
        if (audio.state !== "closed") await audio.close();
        if (context === audio) context = undefined;
        throw error;
      }
      if (!current()) { session.close(); return; }
      mic = session;
      profileKey = session.profileKey + ":" + (surface.trim() || "Desk");
      profile = undefined;
      try {
        const saved = localStorage.getItem(profileKey);
        if (saved) {
          const value: Profile = JSON.parse(saved);
          await session.setProfile(value);
          if (!current()) return;
          profile = value;
        }
      } catch { /* Old or incompatible calibrations can be measured again. */ }
      await devices();
      if (current()) status(isTrained(profile) ? "Tap calibration restored. Ready to record." : "Stay quiet and measure the room.");
    });
  }
  function calibrate(stage: "room" | "train" | "distractors") {
    const session = mic;
    if (!session) return;
    return run(stage, async current => {
      pauseExample();
      hooks.stop();
      if (stage === "room") {
        status("Listening to the room for 2.4 seconds. Stay quiet.");
        const room = await session.measureRoom();
        if (current()) { store(room); status("Room measured. Learn eight isolated taps on this surface."); }
      } else {
        const learned = stage === "train" ? await session.learnTaps() : await session.learnDistractors();
        if (!current()) return;
        store(learned);
        status(stage === "train" ? `Learned ${learned.acceptedTaps} clear taps. Ready to record.` :
          `Learned ${learned.distractors?.length ?? 0} unwanted impacts.`);
      }
    });
  }
  function forget() {
    try { localStorage.removeItem(profileKey); } catch { /* Storage is optional. */ }
    profile = undefined;
    status("Calibration removed. Measure the room to start again.");
  }
  async function record() {
    if (busy || !mic || !isTrained(profile)) return;
    const generation = epoch;
    pauseExample();
    example = false;
    take = undefined;
    clock = null;
    captured = [];
    kicks = [];
    bars = [];
    reviewNeeded = false;
    takeRoll = profile.roll;
    liveGroup = new TapGestureGrouper(chosenRoll());
    hooks.stop();
    busy = "record";
    redraw();
    try {
      await mic.record();
      if (epoch === generation && busy === "record" && !captured.length)
        status(mode === "count" ? "Tap four even quarter notes." : "Play the kick rhythm.");
    } catch (error) {
      if (epoch === generation) { busy = ""; status(errorMessage(error)); }
    }
  }
  function quantize(grid: Clock) {
    clock = grid;
    kicks = quantizeKicks(played().slice(usedCount), grid);
    const numbers = kicks.flatMap(k => k.step !== null && k.step >= 0 ? [Math.floor(k.step / 16)] : []);
    bars = [...new Set(numbers)].sort((a, b) => a - b);
    bar = bars[0] ?? 0;
    reviewNeeded = false;
    const free = kicks.filter(k => k.status !== "snapped").length;
    status(`${grid.bpm.toFixed(2)} BPM · ${kicks.length} kicks · ${free} kept at original timing. The step row accepts snapped hits only.`);
  }
  function review() {
    if (!take) { redraw(); return; }
    const hits = played(), times = hits.map(t => t.time), count = times.slice(0, 4);
    const valid = mode === "count" && count.length === 4 && fitCountIn(count);
    usedCount = valid ? 4 : 0;
    const grid = valid ? refineCountIn(count, hits.slice(4)) : null;
    if (grid) { quantize(grid); return; }
    clock = null;
    kicks = [];
    bars = [];
    anchor = "";
    const projectBpm = hooks.projectTempo();
    candidates = estimatePulse(times).candidates.map(p => ({ bpm: p.bpm, label: p.bpm.toFixed(1) + " BPM" }));
    candidates.push({ bpm: projectBpm, label: `Use project tempo · ${projectBpm} BPM` });
    candidate = candidates[0].bpm;
    reviewNeeded = true;
    status(`${times.length} taps. ${mode === "count" ? "Count-in unavailable. " : ""}Confirm the tempo and a played bar downbeat to quantize.`);
  }
  async function finish() {
    if (busy !== "record" || !mic) return;
    const generation = epoch;
    busy = "finish";
    redraw();
    try {
      const result = await mic.finish();
      if (epoch === generation) { take = result; review(); }
    } catch (error) {
      if (epoch === generation) status(errorMessage(error));
    } finally { if (epoch === generation) { busy = ""; redraw(); } }
  }
  function confirm() {
    const hit = anchor === "" ? undefined : played()[Number(anchor)];
    if (!hit) return;
    usedCount = 0;
    quantize(anchoredClock(candidate, hit.time, "confirmed"));
  }
  function apply() {
    if (!clock || !bars.includes(bar)) return;
    hooks.applyBar(kicks.flatMap(k =>
      k.step !== null && Math.floor(k.step / 16) === bar ? [k.step % 16] : []), clock.bpm);
    status(`Bar ${bar + 1} applied at ${clock.bpm.toFixed(2)} BPM.`);
  }
  function loadExample() {
    return run("example", async current => {
      const [calResponse, wav] = await Promise.all([fetch("./tap-example-profile.json"), fetch("./tap-example.wav")]);
      if (!calResponse.ok || !wav.ok) throw new Error("Could not load the tap example");
      const calibration: TapProfile = await calResponse.json();
      const audio = await new OfflineAudioContext(1, 1, calibration.sampleRate).decodeAudioData(await wav.arrayBuffer());
      const result = await analyseAudio(audio, calibration);
      if (!current()) return;
      takeRoll = calibration.roll;
      take = result;
      mode = "count";
      example = true;
      review();
    });
  }
  function loadFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement, file = input.files?.[0];
    const audio = context, calibration = profile;
    df$(input).val("");
    if (!file || !audio || !isTrained(calibration)) return;
    return run("file", async current => {
      pauseExample();
      hooks.stop();
      const buffer = await audio.decodeAudioData(await file.arrayBuffer());
      const result = await analyseAudio(buffer, calibration);
      if (!current()) return;
      example = false;
      takeRoll = calibration.roll;
      take = result;
      review();
    });
  }
  function save() {
    if (!take) return;
    const json = JSON.stringify({ version: 1, take, clock, countInHits: usedCount, roll: chosenRoll() ?? null, kicks }, null, 2);
    downloadBlob(new Blob([json], { type: "application/json" }), `defuss-tap-take-${Date.now()}.json`);
  }
  function redraw() {
    const on = !!mic?.active, calibrated = isTrained(profile), locked = !!busy;
    morph(host, <section class="tap-panel" aria-labelledby="tap-heading">
      <h2 id="tap-heading">Tap a kick pattern</h2>
      <div class="tap-controls">
        <label>Microphone <select id="tap-device" disabled={on || locked} onChange={(e: Event) => { deviceId = field(e); }}>
          <option value="" selected={!deviceId}>System default</option>
          {inputs.map(input => <option value={input.deviceId} selected={input.deviceId === deviceId}>{input.label || "Microphone"}</option>)}
        </select></label>
        <label>Surface <input id="tap-surface" value={surface} maxlength="50" disabled={on || locked}
          onInput={(e: Event) => { surface = field(e); }} /></label>
        <button id="tap-connect" disabled={on || locked} onClick={connect}>Enable microphone</button>
        <button id="tap-example" disabled={locked} onClick={loadExample}>Try recorded example</button>
        <button id="tap-off" disabled={!on} onClick={disconnect}>Disconnect</button>
      </div>
      <div class="tap-controls">
        <button id="tap-room" disabled={!on || locked} onClick={() => calibrate("room")}>Measure room · 2.4 s</button>
        <button id="tap-learn" disabled={!on || !profile || locked} onClick={() => calibrate("train")}>Learn eight taps</button>
        <button id="tap-noise" disabled={!on || !calibrated || locked} onClick={() => calibrate("distractors")}>Learn unwanted impacts</button>
        <button id="tap-forget" disabled={!on || !profile || locked} onClick={forget}>Forget calibration</button>
      </div>
      <details id="tap-profile" open={detailsOpen} onToggle={(e: Event) => { detailsOpen = (e.currentTarget as HTMLDetailsElement).open; }}>
        <summary>Microphone calibration</summary>
        <div id="tap-bands"><BandTable profile={profile} mic={mic} rate={context?.sampleRate} /></div>
      </details>
      <div class="tap-controls">
        <label>Tempo and bar start <select id="tap-mode" disabled={locked} onChange={(e: Event) => { mode = field(e); review(); }}>
          <option value="count" selected={mode === "count"}>Four quarter-note count-in</option>
          <option value="free" selected={mode === "free"}>Infer from kick pattern</option>
        </select></label>
        <label id="tap-gesture-label" hidden={!(takeRoll || (isTrained(profile) && profile.roll))}>Interpretation <select id="tap-gesture" disabled={locked}
          onChange={(e: Event) => { gesture = field(e); review(); }}>
          <option value="contacts" selected={gesture === "contacts"}>One kick per contact</option>
          <option value="roll" selected={gesture === "roll"}>One kick per trained roll</option>
        </select></label>
        <button id="tap-record" disabled={!on || !calibrated || locked} onClick={record}>Record taps</button>
        <button id="tap-finish" disabled={busy !== "record"} onClick={finish}>Finish take</button>
        <label class="file">Analyze audio file<input id="tap-file" type="file" accept="audio/*,.wav" disabled={!calibrated || locked} onChange={loadFile} /></label>
      </div>
      <p id="tap-instruction">{mode === "count" ? "Tap four even beats, then play the kick rhythm. The next beat after the count-in starts bar one." :
        "Play any kick rhythm. After capture, choose the intended tempo and identify a bar downbeat."}</p>
      <audio id="tap-listen" hidden={!example} controls preload="none" src={example ? "./tap-example.wav" : undefined} aria-label="Recorded tap example" />
      <p role="status" id="tap-status">{text}</p>
      <div class="tap-controls" id="tap-review" hidden={!reviewNeeded}>
        <label>Tempo interpretation <select id="tap-candidates" onChange={(e: Event) => { candidate = Number(field(e)); }}>
          {candidates.map(p => <option value={String(p.bpm)} selected={p.bpm === candidate}>{p.label}</option>)}
        </select></label>
        <label>Bar one starts on <select id="tap-anchor" onChange={(e: Event) => { anchor = field(e); redraw(); }}>
          <option value="" selected={anchor === ""}>Choose a downbeat tap</option>
          {reviewNeeded && played().map((t, i) => <option value={String(i)} selected={anchor === String(i)}>Tap {i + 1} · {t.time.toFixed(3)} s</option>)}
        </select></label><button id="tap-confirm" disabled={!take || locked || anchor === ""} onClick={confirm}>Confirm grid</button>
      </div>
      <div class="tap-controls">
        <label>Bar <select id="tap-bar" disabled={!bars.length || locked} onChange={(e: Event) => { bar = Number(field(e)); }}>
          {(bars.length ? bars : [0]).map(b => <option value={String(b)} selected={b === bar}>{b + 1}</option>)}
        </select></label>
        <button id="tap-apply" disabled={!bars.length || locked} onClick={apply}>Use bar on kick row</button>
        <button id="tap-save" disabled={!take || locked} onClick={save}>Save take JSON</button>
      </div>
    </section>);
  }
  redraw();
  df$(window).on("pagehide", disconnect);
  void devices();
}
