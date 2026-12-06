import {
  TapMicrophone,
  TapGestureGrouper,
  groupTaps,
  BAND_EDGES,
  estimatePulse,
  fitCountIn,
  refineCountIn,
  anchoredClock,
  quantizeKicks,
} from "../dist/tapping.js";
export function setupTapping({ stop, applyBar }) {
  const el = (id) => document.getElementById("tap-" + id),
    status = (text) => (el("status").textContent = text);
  let mic,
    ctx,
    profile,
    key,
    take,
    clock,
    kicks = [],
    captured = [],
    busy = "",
    usedCount = 0,
    gen = 0,
    liveGroup,
    takeRoll;
  const chosenRoll = () =>
    el("gesture").value === "roll" ? takeRoll : undefined;
  const played = () =>
    chosenRoll() ? groupTaps(take.taps, chosenRoll()) : take.taps;
  const opt = (value, text) => new Option(text, String(value));
  function controls() {
    const on = !!mic?.active,
      calibrated = !!profile?.templates;
    el("example").disabled = !!busy;
    el("connect").disabled = on || !!busy;
    el("off").disabled = !on;
    el("device").disabled = on || !!busy;
    el("surface").disabled = on || !!busy;
    el("room").disabled = !on || !!busy;
    el("learn").disabled = !on || !profile || !!busy;
    el("noise").disabled = !on || !calibrated || !!busy;
    el("forget").disabled = !on || !profile || !!busy;
    el("record").disabled = !on || !calibrated || !!busy;
    el("finish").disabled = busy !== "record";
    el("file").disabled = !calibrated || !!busy;
    el("gesture-label").hidden = !(takeRoll || profile?.roll);
    el("gesture").disabled = !!busy;
    el("save").disabled = !take || !!busy;
    el("mode").disabled = !!busy;
    el("bar").disabled = el("apply").disabled =
      !kicks.some((k) => k.step !== null && k.step >= 0) || !!busy;
    el("confirm").disabled = !take || !!busy || el("anchor").value === "";
  }
  function bandTable() {
    const box = el("bands");
    box.replaceChildren();
    if (!profile) {
      box.textContent =
        "Measure the room, then tap once per cue at soft, normal and firm levels.";
      return;
    }
    const table = document.createElement("table");
    const addRow = (title, vals) => {
      const r = table.insertRow();
      const h = document.createElement("th");
      h.scope = "row";
      h.textContent = title;
      r.append(h);
      for (const v of vals) r.insertCell().textContent = v;
    };
    addRow(
      "Band (Hz)",
      profile.floorDb.map(
        (_, i) =>
          `${BAND_EDGES[i]}–${Math.min(BAND_EDGES[i + 1], profile.sampleRate / 2)}`,
      ),
    );
    addRow(
      "Room (dBFS)",
      profile.floorDb.map((x) => x.toFixed(1)),
    );
    if (profile.templates)
      addRow(
        "Tap above room + spread (dB)",
        profile.bandSnrDb.map((x) => x.toFixed(1)),
      );
    box.append(table);
    if (mic) {
      const s = mic.settings;
      const desc = document.createElement("p");
      desc.textContent = `${ctx.sampleRate} Hz · AGC ${s.autoGainControl ?? "unknown"} · noise suppression ${s.noiseSuppression ?? "unknown"} · echo cancellation ${s.echoCancellation ?? "unknown"}`;
      box.append(desc);
    }
  }
  function store(result) {
    profile = result;
    try {
      localStorage.setItem(key, JSON.stringify(profile));
    } catch {}
    bandTable();
  }
  function progress(op, i) {
    if (op === "distractors" && i < 8)
      status(`Make unwanted sound ${i + 1} of 8 now, e.g. one keystroke.`);
    if (op === "train" && i < 8)
      status(
        `Tap ${i + 1} of 8 now · ${["soft", "normal", "firm", "soft", "normal", "firm", "soft", "normal"][i]}`,
      );
  }
  async function run(stage, fn) {
    if (busy) return;
    const own = gen;
    busy = stage;
    controls();
    try {
      await fn();
    } catch (e) {
      if (gen === own) status(e.message);
    } finally {
      if (gen === own) busy = "";
      controls();
    }
  }
  function resetResult() {
    el("listen").pause();
    el("listen").hidden = true;
    take = null;
    clock = null;
    captured = [];
    kicks = [];
    el("review").hidden = true;
    controls();
  }
  async function devices() {
    try {
      const selected = el("device").value,
        devices = await navigator.mediaDevices.enumerateDevices();
      el("device").replaceChildren(opt("", "System default"));
      for (const d of devices.filter(
        (d) =>
          d.kind === "audioinput" && d.deviceId && d.deviceId !== "default",
      ))
        el("device").add(opt(d.deviceId, d.label || "Microphone"));
      el("device").value = selected;
    } catch {}
  }
  el("connect").onclick = () =>
    run("connect", async () => {
      const own = gen;
      ctx = new AudioContext({ latencyHint: "interactive" });
      try {
        mic = await TapMicrophone.open({
          context: ctx,
          deviceId: el("device").value,
          onProgress: progress,
          onError: (error) => {
            disconnect();
            status(error.message);
          },
          onTap: (tap) => {
            if (busy !== "record" || !liveGroup.accept(tap)) return;
            captured.push(tap);
            const counted = el("mode").value === "count";
            if (counted && captured.length <= 4) {
              const c =
                captured.length === 4
                  ? fitCountIn(captured.map((t) => t.time))
                  : null;
              status(
                captured.length === 4
                  ? c
                    ? `Pulse ${c.bpm.toFixed(1)} BPM. Play your kick pattern.`
                    : "Uneven count-in. Finish and retake, or choose the grid manually."
                  : `Count-in · ${captured.length}/4`,
              );
            } else if (counted) status(`${captured.length - 4} kick taps`);
            else {
              const p = estimatePulse(captured.map((t) => t.time));
              status(
                `${captured.length} taps${p.candidates.length ? " · suggested " + p.candidates[0].bpm.toFixed(1) + " BPM" : ""}`,
              );
            }
          },
        });
      } catch (e) {
        await ctx.close();
        throw e;
      }
      if (own !== gen) {
        mic.close();
        return;
      }
      key = mic.profileKey + ":" + (el("surface").value.trim() || "Desk");
      profile = undefined;
      try {
        const x = JSON.parse(localStorage.getItem(key));
        if (x) {
          await mic.setProfile(x);
          profile = x;
        }
      } catch {}
      await devices();
      bandTable();
      status(
        profile?.templates
          ? "Tap calibration restored. Ready to record."
          : "Stay quiet and measure the room.",
      );
    });
  function disconnect() {
    gen++;
    mic?.close();
    mic = undefined;
    if (ctx && ctx.state !== "closed") void ctx.close();
    ctx = undefined;
    busy = "";
    profile = undefined;
    bandTable();
    controls();
    status("Microphone off.");
  }
  el("off").onclick = disconnect;
  window.addEventListener("pagehide", disconnect);
  el("room").onclick = () =>
    run("room", async () => {
      el("listen").pause();
      stop();
      status("Listening to the room for 2.4 seconds. Stay quiet.");
      store(await mic.measureRoom());
      status("Room measured. Learn eight isolated taps on this surface.");
    });
  el("learn").onclick = () =>
    run("train", async () => {
      stop();
      store(await mic.learnTaps());
      status(`Learned ${profile.acceptedTaps} clear taps. Ready to record.`);
    });
  el("noise").onclick = () =>
    run("distractors", async () => {
      stop();
      store(await mic.learnDistractors());
      status(`Learned ${profile.distractors.length} unwanted impacts.`);
    });
  el("forget").onclick = () => {
    try {
      localStorage.removeItem(key);
    } catch {}
    profile = undefined;
    bandTable();
    controls();
    status("Calibration removed. Measure the room to start again.");
  };
  el("record").onclick = async () => {
    if (busy) return;
    resetResult();
    takeRoll = profile?.roll;
    liveGroup = new TapGestureGrouper(chosenRoll());
    stop();
    busy = "record";
    controls();
    try {
      await mic.record();
      status(
        el("mode").value === "count"
          ? "Tap four even quarter notes."
          : "Play the kick rhythm.",
      );
    } catch (e) {
      busy = "";
      status(e.message);
      controls();
    }
  };
  function renderGrid() {
    kicks = quantizeKicks(played().slice(usedCount), clock);
    const bars = [
      ...new Set(
        kicks
          .filter((k) => k.step !== null && k.step >= 0)
          .map((k) => Math.floor(k.step / 16)),
      ),
    ].sort((a, b) => a - b);
    el("bar").replaceChildren(...bars.map((b) => opt(b, b + 1)));
    el("review").hidden = true;
    const free = kicks.filter((k) => k.status !== "snapped").length;
    status(
      `${clock.bpm.toFixed(2)} BPM · ${kicks.length} kicks · ${free} kept at original timing. The step row accepts snapped hits only.`,
    );
    controls();
  }
  function review() {
    if (!take) return;
    const counted = el("mode").value === "count",
      hits = played(),
      times = hits.map((t) => t.time);
    const valid = counted && times.length >= 4 && fitCountIn(times.slice(0, 4));
    usedCount = valid ? 4 : 0;
    clock = valid ? refineCountIn(times.slice(0, 4), hits.slice(4)) : null;
    kicks = [];
    if (clock) {
      renderGrid();
      return;
    }
    const options = estimatePulse(times);
    el("candidates").replaceChildren(
      ...options.candidates.map((p) => opt(p.bpm, p.bpm.toFixed(1) + " BPM")),
    );
    const projectBpm = Math.min(
      240,
      Math.max(40, Number(document.getElementById("tempo").value) || 128),
    );
    el("candidates").add(
      opt(projectBpm, `Use project tempo · ${projectBpm} BPM`),
    );
    el("anchor").replaceChildren(
      opt("", "Choose a downbeat tap"),
      ...hits.map((t, i) => opt(i, `Tap ${i + 1} · ${t.time.toFixed(3)} s`)),
    );
    el("review").hidden = false;
    status(
      `${times.length} taps. ${counted ? "Count-in unavailable. " : ""}Confirm the tempo and a played bar downbeat to quantize.`,
    );
    controls();
  }
  el("finish").onclick = async () => {
    if (busy !== "record") return;
    busy = "finish";
    controls();
    try {
      take = await mic.finish();
      review();
    } catch (e) {
      status(e.message);
    } finally {
      busy = "";
      controls();
    }
  };
  el("mode").onchange = () => {
    el("instruction").textContent =
      el("mode").value === "count"
        ? "Tap four even beats, then play the kick rhythm. The next beat after the count-in starts bar one."
        : "Play any kick rhythm. After capture, choose the intended tempo and identify a bar downbeat.";
    review();
  };
  el("gesture").onchange = () => {
    review();
    controls();
  };
  el("anchor").onchange = controls;
  el("confirm").onclick = () => {
    if (el("anchor").value === "") return;
    clock = anchoredClock(
      Number(el("candidates").value),
      played()[Number(el("anchor").value)].time,
      "confirmed",
    );
    usedCount = 0;
    renderGrid();
  };
  el("apply").onclick = () => {
    const bar = Number(el("bar").value);
    applyBar(
      kicks
        .filter((k) => k.step !== null && Math.floor(k.step / 16) === bar)
        .map((k) => k.step % 16),
      clock.bpm,
    );
    status(`Bar ${bar + 1} applied at ${clock.bpm.toFixed(2)} BPM.`);
  };
  async function analyseAudio(audio, cal) {
    const pcm = new Float32Array(audio.length);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const ch = audio.getChannelData(c);
      for (let i = 0; i < pcm.length; i++)
        pcm[i] += ch[i] / audio.numberOfChannels;
    }
    const w = new Worker(new URL("./tap-file-worker.js", import.meta.url), {
      type: "module",
    });
    try {
      return await new Promise((ok, no) => {
        w.onmessage = (e) =>
          e.data.error ? no(Error(e.data.error)) : ok(e.data);
        w.onerror = (e) => no(Error(e.message));
        w.postMessage({ pcm, profile: cal }, [pcm.buffer]);
      });
    } finally {
      w.terminate();
    }
  }
  el("example").onclick = () =>
    run("example", async () => {
      const [pf, wav] = await Promise.all([
        fetch("./tap-example-profile.json"),
        fetch("./tap-example.wav"),
      ]);
      if (!pf.ok || !wav.ok) throw new Error("Could not load the tap example");
      const cal = await pf.json(),
        audio = await new OfflineAudioContext(
          1,
          1,
          cal.sampleRate,
        ).decodeAudioData(await wav.arrayBuffer());
      takeRoll = cal.roll;
      take = await analyseAudio(audio, cal);
      el("mode").value = "count";
      el("mode").onchange();
      el("listen").src = "./tap-example.wav";
      el("listen").hidden = false;
    });
  el("file").onchange = () => {
    const file = el("file").files[0];
    el("file").value = "";
    if (!file) return;
    void run("file", async () => {
      stop();
      const audio = await ctx.decodeAudioData(await file.arrayBuffer());
      takeRoll = profile?.roll;
      take = await analyseAudio(audio, profile);
      review();
    });
  };
  el("save").onclick = () => {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              version: 1,
              take,
              clock,
              countInHits: usedCount,
              roll: chosenRoll() ?? null,
              kicks,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "defuss-tap-take-" + Date.now() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  void devices();
  controls();
}
