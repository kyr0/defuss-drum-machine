import { LiveDrumMachine } from "/dist/live.js";
import { OfflineDrumMachine, ROM_SPECS } from "/dist/offline.js";

export async function renderBrowserCase({
  files,
  latencyFrames = 4096,
  oversampling = "reference",
}) {
  const roms = {};
  if (files)
    for (const key of Object.keys(ROM_SPECS))
      roms[key] = Uint8Array.from(atob(files[key]), (c) => c.charCodeAt(0));
  const rate = 48000,
    frames = rate * 6,
    events = [];
  // Three dense bars, including every voice. A shorter cycle makes timing errors audible.
  for (let i = 0; i < 48; i++) {
    const step = i % 16,
      notes = [step % 2 === 0 ? 42 : 46];
    if (step % 4 === 0) notes.push(36);
    if (step % 8 === 4) notes.push(38, 39);
    if (step === 0) notes.push(49);
    if (step === 7) notes.push(43);
    if (step === 9) notes.push(47);
    if (step === 11) notes.push(50);
    if (step === 13) notes.push(37, 51);
    for (const n of notes)
      events.push({
        frame: i * 6000,
        bytes: Uint8Array.of(0x99, n, step === 0 ? 112 : 88),
      });
  }
  const opts = { roms, oversampling, initialEvents: events };
  const reference = await OfflineDrumMachine.open({
    ...opts,
    sampleRate: rate,
    variant: "simd",
  });
  let expected;
  try {
    expected = reference.render(frames);
  } finally {
    reference.close();
  }
  const ctx = new AudioContext({
    sampleRate: rate,
    latencyHint: "interactive",
  });
  await ctx.suspend();
  let live;
  try {
    await ctx.audioWorklet.addModule("/tests/capture-worklet.js");
    live = await LiveDrumMachine.open({ ...opts, context: ctx, latencyFrames });
    const capture = new AudioWorkletNode(ctx, "record-test-output", {
      outputChannelCount: [2],
      processorOptions: { frames },
    });
    live.output.connect(capture).connect(ctx.destination);
    let timer;
    const recording = new Promise((resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error("Timed out waiting for live PCM")),
        20000,
      );
      capture.port.onmessage = (e) => {
        clearTimeout(timer);
        resolve(e.data);
      };
    });
    try {
      await ctx.resume();
      const actual = await recording;
      let error = 0,
        peak = 0,
        firstDifference = -1;
      for (let i = 0; i < frames; i++)
        for (const ch of ["left", "right"]) {
          const d = Math.abs(actual[ch][i] - expected[ch][i]);
          if (d > 0 && firstDifference < 0) firstDifference = i;
          error = Math.max(error, d);
          peak = Math.max(peak, Math.abs(actual[ch][i]));
        }
      const result = {
        rate,
        frames,
        latencyFrames,
        oversampling,
        variant: live.variant,
        roms: Object.keys(roms),
        peak,
        maxError: error,
        firstDifference,
        ...live.stats(),
      };
      await live.schedule([{ frame: 0, bytes: Uint8Array.of(0x99, 36, 110) }]);
      const panel = await live.panel();
      result.changedLatchWrites = panel.changedLatchWrites;
      if (live.firmware) result.ramBytes = (await live.saveRam()).length;
      return result;
    } finally {
      clearTimeout(timer);
    }
  } finally {
    live?.close();
    await ctx.close();
  }
}
