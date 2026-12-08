// Tap-to-program in Record's dialog: open the microphone, calibrate it on one surface (room tone, then eight single
// taps), and hand every tap to the machine while recording. It is the repository demo's tap flow (demo/tapping.js)
// without takes: one contact = one hit, placed live. VERIFIED: without a roll model, TapGestureGrouper accepts every
// contact (src/tapping/gestures.ts), so counting contacts directly gives the demo's default result.
// The microphone keeps its own AudioContext. VERIFIED (tests/docs/browser.py, 2026-12-06): sharing the machine's
// context aborted live takes with "Microphone sample clock discontinuity" while the engine played; a separate context
// has its own audio thread. Taps therefore reach the machine as performance.now() times.
import { TapMicrophone } from "defuss-drum-machine/tapping";

const CUES = ["soft", "normal", "firm", "soft", "normal", "firm", "soft", "normal"];
const ROOM_SECONDS = 2.4;

// onChange runs whenever the microphone opens, closes or its calibration changes, so the dialog can show it.
export function setupTaps({ stopSequencer, onChange }) {
  const el = (id) => document.getElementById("tap-" + id);
  const status = (text) => (el("status").textContent = text);
  let mic, ctx, profile, key, live;
  let busy = "",
    gen = 0;

  function controls() {
    const on = !!mic?.active,
      calibrated = !!profile?.templates;
    el("device").disabled = !!busy;
    el("room").disabled = !on || !!busy;
    el("learn").disabled = !on || !profile || !!busy;
    el("forget").disabled = !on || !profile || !!busy;
    el("cal").textContent = calibrated ? `calibrated · ${profile.acceptedTaps} taps` : profile ? "room measured" : "not calibrated";
    el("cal").dataset.variant = calibrated ? "default" : "outline";
    onChange();
  }
  function flash() {
    const led = el("led");
    led.classList.remove("dm-flash");
    void led.offsetWidth; // restart the CSS animation for every tap
    led.classList.add("dm-flash");
  }
  function store(result) {
    profile = result;
    try {
      localStorage.setItem(key, JSON.stringify(profile));
    } catch {}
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
  async function listDevices() {
    try {
      const selected = el("device").value;
      const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default",
      );
      el("device").replaceChildren(
        new Option("System default", ""),
        ...inputs.map((d) => new Option(d.label || "Microphone", d.deviceId)),
      );
      el("device").value = selected;
    } catch {}
  }
  function onTap(tap, startFrame) {
    flash();
    if (busy !== "live") return;
    // The onset's context time, moved to the performance.now() clock (both read now), minus the input latency:
    // about when the hand struck the surface.
    const onset = (startFrame + tap.frame) / ctx.sampleRate;
    live.tap(performance.now() + (onset - ctx.currentTime - (mic.settings.latency ?? 0)) * 1000);
  }
  function open() {
    if (mic?.active) return Promise.resolve();
    return run("connect", async () => {
      const own = gen;
      ctx = new AudioContext({ latencyHint: "interactive" });
      try {
        mic = await TapMicrophone.open({
          context: ctx,
          deviceId: el("device").value,
          onTap,
          onProgress(op, i) {
            if (op === "train" && i < 8) status(`Tap ${i + 1} of 8 · ${CUES[i]}`);
          },
          onError(error) {
            close();
            status(error.message);
          },
        });
      } catch (e) {
        await ctx.close();
        ctx = undefined;
        throw e;
      }
      if (own !== gen) {
        mic.close();
        return;
      }
      // A calibration belongs to one microphone on one surface (the repository demo uses the same key).
      key = mic.profileKey + ":Desk";
      profile = undefined;
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (saved) {
          await mic.setProfile(saved);
          profile = saved;
        }
      } catch {}
      await listDevices();
      status(profile?.templates ? "Calibration restored. Taps will record." : "Stay quiet, then measure the room.");
    });
  }
  function close() {
    gen++;
    if (busy === "live") live.end();
    mic?.close();
    mic = undefined;
    if (ctx && ctx.state !== "closed") void ctx.close();
    ctx = undefined;
    busy = "";
    profile = undefined;
    controls();
  }

  el("device").onchange = () => {
    if (!mic) return;
    close();
    void open();
  };
  // The countdown runs on the page's clock from the moment the request leaves, and the worker measures that many
  // seconds of audio from the AudioContext time stamped on the request; it stays at 0.0 until the result arrives.
  function countdown(seconds) {
    const box = el("countdown"),
      end = performance.now() + seconds * 1000;
    box.hidden = false;
    const draw = () => {
      const left = Math.max(0, end - performance.now()) / 1000;
      box.querySelector("b").textContent = left.toFixed(1);
      box.style.setProperty("--left", `${(left / seconds) * 100}%`);
    };
    draw();
    const timer = setInterval(draw, 100);
    return () => {
      clearInterval(timer);
      box.hidden = true;
    };
  }
  function measureRoom() {
    return run("room", async () => {
      stopSequencer(); // the machine's own sound would count as room tone
      status("Stay quiet: listening to the room.");
      const done = countdown(ROOM_SECONDS);
      try {
        store(await mic.measureRoom(ROOM_SECONDS));
      } finally {
        done();
      }
      status("Room measured. Now learn eight single taps on your surface.");
    });
  }
  el("room").onclick = measureRoom;
  // Learning waits for the player: each tap the room calibration hears opens one window, and the eighth ends it.
  el("learn").onclick = () =>
    run("train", async () => {
      stopSequencer();
      store(await mic.learnTaps(8, 0.85, { wait: true }));
      status(`Learned ${profile.acceptedTaps} clear taps. Taps will record.`);
    });
  // Recalibrate forgets this microphone's calibration and measures the room again; learning the taps follows as step 2.
  el("forget").onclick = () => {
    try {
      localStorage.removeItem(key);
    } catch {}
    profile = undefined;
    controls();
    void measureRoom();
  };
  window.addEventListener("pagehide", close);
  void listDevices();
  controls();

  // Live overdub. `on.tap(ms)` gets each tap as a performance.now() time, `on.end()` runs if the microphone goes away
  // while armed. Opens the microphone if needed, so a restart after the engine fell behind can re-arm.
  async function arm(on) {
    if (busy) throw new Error("The microphone is busy; wait for the current step.");
    await open();
    if (!mic?.active) throw new Error("The microphone did not open.");
    if (!profile?.templates) throw new Error("Calibrate first: measure the room, then learn eight taps.");
    live = on;
    busy = "live";
    controls();
    try {
      await mic.record();
      status("Recording. Use headphones, so the microphone hears only your taps.");
    } catch (e) {
      busy = "";
      controls();
      throw e;
    }
  }
  function disarm() {
    if (busy !== "live") return;
    busy = "";
    live = undefined;
    mic?.cancel().catch(() => {}); // the take is not needed: its taps are already on the steps
    controls();
  }
  return { open, close, arm, disarm, active: () => !!mic?.active, ready: () => !!mic?.active && !!profile?.templates };
}
