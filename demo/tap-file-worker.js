import { detectTaps } from "../dist/tapping.js";
self.onmessage = async ({ data: { pcm, profile } }) => {
  try {
    self.postMessage({
      taps: await detectTaps(pcm, profile),
      frames: pcm.length,
      startFrame: 0,
      sampleRate: profile.sampleRate,
    });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
