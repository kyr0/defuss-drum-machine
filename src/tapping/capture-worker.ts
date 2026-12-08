import { learnTaps } from "./gestures.js";
import {
  checkProfile,
  learnDistractors,
  measureRoom,
  type RoomProfile,
  type TapProfile,
} from "./calibration.js";
import { TapDetector, type Tap } from "./detector.js";
export interface Take {
  taps: Tap[];
  startFrame: number;
  frames: number;
  sampleRate: number;
}
type Base = { id: number; at: number };
export type Command = Base &
  (
    | { op: "init"; port: MessagePort; rate: number }
    | { op: "profile"; profile: RoomProfile | TapProfile }
    | { op: "room"; seconds: number }
    | {
        op: "train" | "distractors";
        count: number;
        seconds: number;
        wait?: boolean;
      }
    | { op: "record" | "finish" | "cancel" }
  );
type Capture = {
  start: number;
  id: number;
  skipBefore: number;
  nextFrame?: number;
};
type Job = Capture &
  (
    | {
        op: "room" | "train" | "distractors";
        data: Float32Array;
        used: number;
        slot: number;
        tick: number;
      }
    | {
        op: "record";
        detector: TapDetector;
        taps: Tap[];
        finish?: { id: number; at: number };
      }
    | {
        op: "wait";
        learn: "train" | "distractors";
        detector: TapDetector;
        tail: Tail;
        slot: number;
        count: number;
        clips: Float32Array[];
        from?: number;
        quietUntil: number;
      }
  );
// The last `size` frames of the capture, so a window can start before the onset that the detector reports late.
class Tail {
  private buf: Float32Array;
  end = 0;
  constructor(size: number) {
    this.buf = new Float32Array(size);
  }
  write(first: number, pcm: Float32Array) {
    const n = this.buf.length;
    for (let i = 0; i < pcm.length; i++) this.buf[(first + i) % n] = pcm[i];
    this.end = first + pcm.length;
  }
  read(from: number, to: number) {
    const n = this.buf.length,
      out = new Float32Array(to - from);
    for (let f = from; f < to; f++) out[f - from] = this.buf[f % n];
    return out;
  }
}
// A waiting window opens this long before the detected onset, so the whole gesture and its attack are inside it.
const PRE_ROLL = 0.1;
const scope = self as unknown as {
  onmessage: (e: MessageEvent<Command>) => void;
  postMessage: (v: unknown) => void;
};
const reply = (id: number, value?: unknown) => scope.postMessage({ id, value });
const fail = (id: number, e: unknown) =>
  scope.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
let rate = 0,
  profile: RoomProfile | TapProfile | undefined,
  job: Job | undefined,
  busy = false,
  epoch = 0;
function tapsInto(record: Extract<Job, { op: "record" }>, hits: Tap[]) {
  for (const tap of hits) {
    record.taps.push(tap);
    scope.postMessage({ tap, startFrame: record.start });
  }
}
async function complete(
  op: "room" | "train" | "distractors",
  id: number,
  clips: Float32Array[],
) {
  const version = epoch;
  busy = true;
  try {
    const result =
      op === "room"
        ? await measureRoom(clips[0], rate)
        : op === "train"
          ? await learnTaps(profile!, clips)
          : await learnDistractors(profile as TapProfile, clips);
    if (version !== epoch) throw new Error("Calibration cancelled");
    profile = result;
    reply(id, result);
  } catch (e) {
    fail(id, e);
  } finally {
    busy = false;
  }
}
// Waiting calibration: no clock of cues. Every onset the room-only detector finds (and that is not inside the window
// before it) opens one window of `slot` frames; progress counts the windows, and the job ends with the count-th.
// VERIFIED: (tests/docs/browser.py, 2026-12-06) started before the first training tap, it still reports none just
// before that tap and resolves only after the eighth; the cue-paced mode in its place had moved on to the third window.
function waitFor(j: Extract<Job, { op: "wait" }>, first: number, pcm: Float32Array) {
  j.tail.write(first, pcm);
  for (const hit of j.detector.push(pcm)) {
    const onset = j.start + hit.frame;
    if (j.from !== undefined || onset < j.quietUntil) continue;
    j.from = Math.max(j.start, onset - Math.round(PRE_ROLL * rate));
    j.quietUntil = j.from + j.slot;
  }
  if (j.from === undefined || j.tail.end < j.from + j.slot) return;
  j.clips.push(j.tail.read(j.from, j.from + j.slot));
  j.from = undefined;
  scope.postMessage({ progress: j.clips.length, op: j.learn });
  if (j.clips.length === j.count) {
    job = undefined;
    void complete(j.learn, j.id, j.clips);
  }
}
function accept(first: number, pcm: Float32Array) {
  const j = job;
  if (!j) return;
  const left = Math.max(first, j.skipBefore),
    end = first + pcm.length;
  if (end <= left) return;
  if (j.nextFrame !== undefined && first !== j.nextFrame)
    throw new Error("Microphone sample clock discontinuity; start a new take");
  j.nextFrame = end;
  if (j.start < 0) j.start = left;
  if (j.op === "wait") return waitFor(j, left, pcm.subarray(left - first));
  if (j.op === "record") {
    const stop = Math.min(end, j.finish?.at ?? end);
    if (stop > left)
      tapsInto(j, j.detector.push(pcm.subarray(left - first, stop - first)));
    if (j.finish && end >= j.finish.at) {
      tapsInto(j, j.detector.finish());
      reply(j.finish.id, {
        taps: j.taps,
        startFrame: j.start,
        frames: j.detector.frame,
        sampleRate: rate,
      } satisfies Take);
      job = undefined;
    }
    return;
  }
  const take = Math.min(end - left, j.data.length - j.used);
  j.data.set(pcm.subarray(left - first, left - first + take), j.used);
  j.used += take;
  const tick = Math.floor(j.used / j.slot);
  if (tick !== j.tick) {
    j.tick = tick;
    scope.postMessage({ progress: tick, op: j.op });
  }
  if (j.used === j.data.length) {
    job = undefined;
    const clips: Float32Array[] = [];
    if (j.op === "room") clips.push(j.data);
    else for (let i = 0; i < j.used; i += j.slot) clips.push(j.data.subarray(i, i + j.slot));
    void complete(j.op, j.id, clips);
  }
}
scope.onmessage = async ({ data: c }) => {
  try {
    if (c.op === "init") {
      rate = c.rate;
      c.port.onmessage = ({
        data,
      }: {
        data: { first: number; pcm: Float32Array };
      }) => {
        try {
          accept(data.first, data.pcm);
        } catch (e) {
          scope.postMessage({ fatal: String(e) });
        } finally {
          c.port.postMessage(data.pcm, [data.pcm.buffer]);
        }
      };
      reply(c.id);
      return;
    }
    if (c.op === "cancel") {
      epoch++;
      if (job) {
        if (job.op !== "record") fail(job.id, "Cancelled"); // wait jobs too
        else if (job.finish) fail(job.finish.id, "Cancelled");
        job = undefined;
      }
      reply(c.id);
      return;
    }
    if (c.op === "finish") {
      if (job?.op !== "record" || job.finish)
        throw new Error("Start recording first");
      job.finish = { id: c.id, at: c.at };
      return;
    }
    if (busy || job) throw new Error("Finish the current capture first");
    if (c.op === "profile") {
      checkProfile(c.profile);
      if (c.profile.sampleRate !== rate)
        throw new Error("Calibration rate differs from microphone");
      profile = c.profile;
      reply(c.id);
      return;
    }
    if (c.op === "record") {
      if (!profile) throw new Error("Measure room tone first");
      busy = true;
      const version = epoch;
      let detector: TapDetector;
      try {
        detector = await TapDetector.open(profile);
      } finally {
        busy = false;
      }
      if (version !== epoch) throw new Error("Recording cancelled");
      job = {
        op: "record",
        detector,
        taps: [],
        id: c.id,
        start: -1,
        skipBefore: c.at,
      };
      reply(c.id);
      return;
    }
    if (c.op !== "room" && c.op !== "train" && c.op !== "distractors")
      throw new Error("Unknown capture operation");
    if (!(c.seconds >= (c.op === "room" ? 1 : 0.35) && c.seconds <= 10))
      throw new RangeError("Invalid capture duration");
    if (c.op === "distractors" && (!profile || !("templates" in profile)))
      throw new Error("Learn your taps before teaching distractors");
    if (
      c.op !== "room" &&
      (!profile || !Number.isInteger(c.count) || c.count < 3 || c.count > 32)
    )
      throw new Error("Measure room tone before learning 3–32 taps");
    const slot = Math.round(c.seconds * rate);
    if (c.op !== "room" && c.wait) {
      busy = true;
      const version = epoch;
      let detector: TapDetector;
      try {
        detector = await TapDetector.open(profile!);
      } finally {
        busy = false;
      }
      if (version !== epoch) throw new Error("Calibration cancelled");
      job = {
        op: "wait",
        learn: c.op,
        detector,
        tail: new Tail(slot + Math.round((PRE_ROLL + 1) * rate)),
        slot,
        count: c.count,
        clips: [],
        quietUntil: 0,
        id: c.id,
        start: -1,
        skipBefore: c.at,
      };
      scope.postMessage({ progress: 0, op: c.op });
      return;
    }
    job = {
      op: c.op,
      start: -1,
      id: c.id,
      skipBefore: c.at,
      slot,
      used: 0,
      tick: 0,
      data: new Float32Array(slot * (c.op !== "room" ? c.count : 1)),
    };
    scope.postMessage({ progress: 0, op: c.op });
  } catch (e) {
    fail(c.id, e);
  }
};
