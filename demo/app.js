import { setupTapping } from "./tapping.js";
import { LiveDrumMachine } from "../dist/live.js";
import { tracks, stepEvents } from "./score.js";
import { readRoms } from "./rom-files.js";
const $ = (s) => document.querySelector(s),
  grid = $("#grid"),
  ticks = [];
const pattern = tracks.map(([, , steps]) =>
  Array.from({ length: 16 }, (_, i) => steps.includes(i)),
);
let ctx,
  live,
  opening,
  timer,
  tick,
  next,
  markers = [],
  roms = {};
let reloadVersion = 0,
  starting = false;
const msg = (s) => ($("#message").textContent = s);
const bpm = () => Math.min(240, Math.max(40, Number($("#tempo").value) || 128));
function indicator(i) {
  ticks.forEach((v, j) => v.classList.toggle("now", i === j));
}
async function device() {
  if (!ctx || ctx.state === "closed")
    ctx = new AudioContext({ latencyHint: "interactive" });
  await ctx.resume();
  if (live) return live;
  if (!opening) {
    const version = reloadVersion;
    const pending = LiveDrumMachine.open({
      context: ctx,
      roms,
      oversampling: $("#quality").value,
    });
    opening = pending;
    try {
      const session = await pending;
      if (version !== reloadVersion) {
        session.close();
        throw new Error("Audio configuration changed");
      }
      live = session;
      live.output.connect(ctx.destination);
      $("#engine").className = "engine on";
      $("#engine").textContent =
        (live.firmware ? "Firmware v4" : "Voice mode") +
        " · " +
        live.variant.toUpperCase() +
        " · " +
        ctx.sampleRate / 1000 +
        " kHz";
    } finally {
      if (opening === pending) opening = undefined;
    }
    return live;
  }
  return opening;
}
function stop() {
  clearInterval(timer);
  timer = undefined;
  markers = [];
  indicator(-1);
  $("#play").disabled = false;
  $("#stop").disabled = true;
  // Release the worker so queued and already buffered steps stop together.
  reloadVersion++;
  live?.close();
  live = undefined;
  opening = undefined;
  $("#engine").className = "engine";
  $("#engine").textContent = "Audio off";
}
grid.append(document.createElement("span"));
for (let i = 0; i < 16; i++) {
  const e = document.createElement("span");
  e.textContent = i + 1;
  e.className = "tick" + (i % 4 ? "" : " beat");
  grid.append(e);
  ticks.push(e);
}
function drawAvailability() {
  const missing = new Set();
  if (!roms.hihat) {
    missing.add(42);
    missing.add(46);
  }
  if (!roms.crash) missing.add(49);
  if (!roms.ride) missing.add(51);
  grid.querySelectorAll(".voice").forEach((b, i) => {
    b.disabled = missing.has(tracks[i][1]);
    b.title = b.disabled
      ? "Load this instrument’s ROM to audition it"
      : "Audition " + tracks[i][0];
  });
}
tracks.forEach(([name, note], row) => {
  const voice = document.createElement("button");
  voice.className = "voice";
  voice.textContent = name;
  grid.append(voice);
  voice.onclick = async () => {
    try {
      const d = await device();
      await d.send(Uint8Array.of(0x99, note, 110));
      msg("");
    } catch (e) {
      msg(e.message);
    }
  };
  for (let i = 0; i < 16; i++) {
    const b = document.createElement("button");
    b.className = "step" + (Math.floor(i / 4) % 2 ? " alt" : "");
    const paint = () => {
      b.classList.toggle("on", pattern[row][i]);
      b.setAttribute("aria-pressed", pattern[row][i]);
    };
    b.setAttribute("aria-label", name + " step " + (i + 1));
    paint();
    b.onclick = () => {
      pattern[row][i] = !pattern[row][i];
      paint();
    };
    grid.append(b);
  }
});
function pump() {
  if (!live) return;
  if (live.failure) {
    const err = live.failure;
    stop();
    msg(err.message);
    return;
  }
  const stats = live.stats(),
    events = [];
  while (next < stats.renderedFrames + ctx.sampleRate * 0.2) {
    const step = tick++ % 16,
      f = Math.round(next);
    events.push(...stepEvents(pattern, step, f));
    markers.push([f, step]);
    next += (ctx.sampleRate * 60) / (4 * bpm());
  }
  if (events.length)
    live.schedule(events).catch((e) => {
      if (timer) msg(e.message);
    });
  while (markers.length && markers[0][0] <= stats.playedFrames)
    indicator(markers.shift()[1]);
  if (stats.missingFrames)
    msg("Live buffer missed " + stats.missingFrames + " frames.");
}
$("#play").onclick = async () => {
  if (starting || timer) return;
  starting = true;
  $("#play").disabled = true;
  try {
    const d = await device();
    msg("");
    tick = 0;
    next = d.stats().renderedFrames + 512;
    pump();
    timer = setInterval(pump, 25);
    $("#stop").disabled = false;
  } catch (e) {
    stop();
    msg(e.message);
  } finally {
    starting = false;
  }
};
$("#stop").onclick = stop;
$("#quality").onchange = stop;
$("#roms").onchange = async (e) => {
  try {
    const add = await readRoms(e.target.files);
    stop();
    roms = { ...roms, ...add };
    drawAvailability();
    $("#rom-status").textContent = "Loaded: " + Object.keys(roms).join(", ");
    msg(
      roms.factory && !roms.firmware
        ? "Load the v4 program ROM to use the factory patterns."
        : "",
    );
  } catch (err) {
    msg(err.message);
  } finally {
    e.target.value = "";
  }
};
$("#export").onclick = () => {
  const b = $("#export");
  b.disabled = true;
  msg("Rendering one bar and its decay tail…");
  const w = new Worker(new URL("./export-worker.js", import.meta.url), {
    type: "module",
  });
  const finish = (text) => {
    msg(text);
    b.disabled = false;
    w.terminate();
  };
  w.onerror = (e) => finish(e.message);
  w.onmessage = ({ data }) => {
    if (data.error) {
      finish(data.error);
      return;
    }
    const url = URL.createObjectURL(
      new Blob([data.bytes], { type: "audio/wav" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "defuss-909-" + Date.now() + ".wav";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    finish("");
  };
  w.postMessage({ roms, pattern, bpm: bpm() });
};
window.addEventListener("pagehide", stop);
drawAvailability();

setupTapping({
  stop,
  applyBar(steps, tempo) {
    stop();
    document
      .querySelectorAll('#grid button[aria-label^="Kick step "]')
      .forEach((button, i) => {
        if (pattern[0][i] !== steps.includes(i)) button.click();
      });
    $("#tempo").value = String(Math.round(tempo * 100) / 100);
  },
});
