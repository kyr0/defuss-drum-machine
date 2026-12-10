// Tap-to-program in Record's dialog: open the microphone, calibrate it on one surface (room tone, then eight single
// taps), and hand every tap to the machine while recording. It is the repository demo's tap flow (demo/tapping.tsx)
// without takes: one contact = one hit, placed live. VERIFIED: without a roll model, TapGestureGrouper accepts every
// contact (src/tapping/gestures.ts), so counting contacts directly gives the demo's default result.
// The microphone keeps its own AudioContext. VERIFIED (tests/docs/browser.py, 2026-12-06): sharing the machine's
// context aborted live takes with "Microphone sample clock discontinuity" while the engine played; a separate context
// has its own audio thread. Taps therefore reach the machine as performance.now() times.
import { df$ } from "defuss-query";
import { errorMessage } from "./feedback";
import { TapMicrophone, type Tap, type RoomProfile, type TapProfile } from "defuss-drum-machine/tapping";

const CUES = ["soft", "normal", "firm", "soft", "normal", "firm", "soft", "normal"];
const ROOM_SECONDS = 2.4;

// onChange runs whenever the microphone opens, closes or its calibration changes, so the dialog can show it.
type Profile = RoomProfile | TapProfile;
type Callbacks = { tap(time: number): void; end(): void };
const calibrated = (profile: Profile | undefined): profile is TapProfile => !!profile && "templates" in profile;

export function setupTaps({ stopSequencer, onChange }: { stopSequencer(): void; onChange(): void }) {
  const el = (id: string) => df$("#tap-" + id);
  const status = (text: string) => el("status").text(text);
  let mic: TapMicrophone | undefined, ctx: AudioContext | undefined, profile: Profile | undefined;
  let key = "", live: Callbacks | undefined;
  let busy = "",
    gen = 0;

  function controls() {
    const on = !!mic?.active;
    el("device").prop("disabled", !!busy);
    el("room").prop("disabled", !on || !!busy);
    el("learn").prop("disabled", !on || !profile || !!busy);
    el("forget").prop("disabled", !on || !profile || !!busy);
    el("cal").text(calibrated(profile) ? `calibrated · ${profile.acceptedTaps} taps` : profile ? "room measured" : "not calibrated");
    el("cal").data("variant", calibrated(profile) ? "default" : "outline");
    onChange();
  }
  function flash() {
    const led = el("led");
    led.removeClass("dm-flash");
    void led.prop("offsetWidth"); // restart the CSS animation for every tap
    led.addClass("dm-flash");
  }
  function store(result: Profile) {
    profile = result;
    try {
      localStorage.setItem(key, JSON.stringify(profile));
    } catch {}
  }
  async function run(stage: string, fn: () => Promise<void>) {
    if (busy) return;
    const own = gen;
    busy = stage;
    controls();
    try {
      await fn();
    } catch (e) {
      if (gen === own) status(errorMessage(e));
    } finally {
      if (gen === own) busy = "";
      controls();
    }
  }
  async function listDevices() {
    try {
      const selected = String(el("device").val() ?? "");
      const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default",
      );
      el("device").morph(<><option value="">System default</option>
        {inputs.map(d => <option value={d.deviceId}>{d.label || "Microphone"}</option>)}</>);
      el("device").val(selected);
    } catch {}
  }
  function onTap(tap: Tap, startFrame: number) {
    flash();
    if (busy !== "live" || !live || !ctx || !mic) return;
    // The onset's context time, moved to the performance.now() clock (both read now), minus the input latency:
    // about when the hand struck the surface.
    const onset = (startFrame + tap.frame) / ctx.sampleRate;
    const settings = mic.settings as MediaTrackSettings & { latency?: number };
    live.tap(performance.now() + (onset - ctx.currentTime - (settings.latency ?? 0)) * 1000);
  }
  function open() {
    if (mic?.active) return Promise.resolve();
    return run("connect", async () => {
      const own = gen;
      const context = new AudioContext({ latencyHint: "interactive" });
      let session: TapMicrophone;
      try {
        session = await TapMicrophone.open({
          context,
          deviceId: String(el("device").val() ?? ""),
          onTap,
          onProgress(op, i) {
            if (gen === own && op === "train" && i < 8) status(`Tap ${i + 1} of 8 · ${CUES[i]}`);
          },
          onError(error) {
            if (gen !== own) return;
            close();
            status(error.message);
          },
        });
      } catch (error) {
        await context.close();
        throw error;
      }
      if (own !== gen) {
        session.close();
        await context.close();
        return;
      }
      ctx = context;
      mic = session;
      // A calibration belongs to one microphone on one surface (the repository demo uses the same key).
      key = session.profileKey + ":Desk";
      profile = undefined;
      try {
        const saved = JSON.parse(localStorage.getItem(key) ?? "null");
        if (saved) {
          await session.setProfile(saved);
          if (own !== gen) return;
          profile = saved;
        }
      } catch {}
      await listDevices();
      if (own !== gen) return;
      status(calibrated(profile) ? "Calibration restored. Taps will record." : "Stay quiet, then measure the room.");
    });
  }
  function close() {
    gen++;
    if (busy === "live") live?.end();
    live = undefined;
    mic?.close();
    mic = undefined;
    if (ctx && ctx.state !== "closed") void ctx.close();
    ctx = undefined;
    busy = "";
    profile = undefined;
    controls();
  }

  el("device").on("change", () => {
    if (!mic) return;
    close();
    void open();
  });
  // The countdown runs on the page's clock from the moment the request leaves, and the worker measures that many
  // seconds of audio from the AudioContext time stamped on the request; it stays at 0.0 until the result arrives.
  function countdown(seconds: number) {
    const box = el("countdown"),
      end = performance.now() + seconds * 1000;
    box.prop("hidden", false);
    const draw = () => {
      const left = Math.max(0, end - performance.now()) / 1000;
      box.find("b").text(left.toFixed(1));
      box.css("--left", `${(left / seconds) * 100}%`);
    };
    draw();
    const timer = setInterval(draw, 100);
    return () => {
      clearInterval(timer);
      box.prop("hidden", true);
    };
  }
  function measureRoom() {
    return run("room", async () => {
      const session = mic;
      if (!session) return;
      stopSequencer(); // the machine's own sound would count as room tone
      status("Stay quiet: listening to the room.");
      const done = countdown(ROOM_SECONDS);
      try {
        const measured = await session.measureRoom(ROOM_SECONDS);
        if (mic !== session) return;
        store(measured);
      } finally {
        done();
      }
      status("Room measured. Now learn eight single taps on your surface.");
    });
  }
  el("room").on("click", measureRoom);
  // Learning waits for the player: each tap the room calibration hears opens one window, and the eighth ends it.
  el("learn").on("click", () =>
    run("train", async () => {
      const session = mic;
      if (!session) return;
      stopSequencer();
      const trained = await session.learnTaps(8, 0.85, { wait: true });
      if (mic !== session) return;
      store(trained);
      status(`Learned ${trained.acceptedTaps} clear taps. Taps will record.`);
    }));
  // Recalibrate forgets this microphone's calibration and measures the room again; learning the taps follows as step 2.
  el("forget").on("click", () => {
    try {
      localStorage.removeItem(key);
    } catch {}
    profile = undefined;
    controls();
    void measureRoom();
  });
  df$(window).on("pagehide", close);
  void listDevices();
  controls();

  // Live overdub. `on.tap(ms)` gets each tap as a performance.now() time, `on.end()` runs if the microphone goes away
  // while armed. Opens the microphone if needed, so a restart after the engine fell behind can re-arm.
  async function arm(on: Callbacks) {
    if (busy) throw new Error("The microphone is busy; wait for the current step.");
    await open();
    if (!mic?.active) throw new Error("The microphone did not open.");
    if (!calibrated(profile)) throw new Error("Calibrate first: measure the room, then learn eight taps.");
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
  return { open, close, arm, disarm, active: () => !!mic?.active, ready: () => !!mic?.active && calibrated(profile) };
}
