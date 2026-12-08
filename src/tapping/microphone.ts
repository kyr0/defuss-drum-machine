import type { RoomProfile, TapProfile } from "./calibration.js";
import type { Tap } from "./detector.js";
import type { Command, Take } from "./capture-worker.js";
export type { Take } from "./capture-worker.js";
type Strip<T> = T extends Command ? Omit<T, "id" | "at"> : never;
export interface MicrophoneOptions {
  context: AudioContext;
  deviceId?: string;
  onError?: (error: Error) => void;
  onTap?: (tap: Tap, startFrame: number) => void;
  onProgress?: (stage: "room" | "train" | "distractors", index: number) => void;
}
export class TapMicrophone {
  readonly settings: MediaTrackSettings;
  readonly profileKey: string;
  private seq = 0;
  private closed = false;
  private pending = new Map<
    number,
    { ok: (v: unknown) => void; no: (e: Error) => void }
  >();
  private constructor(
    private opts: MicrophoneOptions,
    private stream: MediaStream,
    private worker: Worker,
    private node: AudioWorkletNode,
    private source: MediaStreamAudioSourceNode,
  ) {
    const track = stream.getAudioTracks()[0];
    this.settings = track.getSettings();
    const s = this.settings;
    this.profileKey = JSON.stringify([
      "tap-v1",
      s.deviceId ?? "",
      s.groupId ?? "",
      track.label,
      opts.context.sampleRate,
      s.sampleRate,
      s.channelCount,
      s.echoCancellation,
      s.noiseSuppression,
      s.autoGainControl,
    ]);
    track.onended = () => this.shutdown(new Error("Microphone disconnected"));
    worker.onmessage = ({ data }) => {
      if (data.fatal) {
        this.shutdown(new Error(data.fatal));
        return;
      }
      if (data.tap) {
        opts.onTap?.(data.tap, data.startFrame);
        return;
      }
      if (data.progress !== undefined) {
        opts.onProgress?.(data.op, data.progress);
        return;
      }
      const req = this.pending.get(data.id);
      if (!req) return;
      this.pending.delete(data.id);
      if (data.error) req.no(new Error(data.error));
      else req.ok(data.value);
    };
    worker.onerror = (e) =>
      this.shutdown(
        new Error(e.message || "Microphone analysis worker failed"),
      );
    node.onprocessorerror = () =>
      this.shutdown(new Error("Microphone capture processor failed"));
    opts.context.addEventListener("statechange", this.contextChanged);
  }
  private contextChanged = () => {
    if (this.opts.context.state !== "running")
      this.shutdown(
        new Error("AudioContext stopped. Reopen microphone capture to resume."),
      );
  };
  static async open(opts: MicrophoneOptions) {
    const ctx = opts.context;
    await ctx.resume();
    const audio: MediaTrackConstraints = {
      channelCount: { ideal: 1 },
      echoCancellation: { ideal: false },
      noiseSuppression: { ideal: false },
      autoGainControl: { ideal: false },
    };
    if (opts.deviceId) audio.deviceId = { exact: opts.deviceId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    let worker: Worker | undefined, instance: TapMicrophone | undefined;
    try {
      await ctx.audioWorklet.addModule(
        new URL("./capture-worklet.js", import.meta.url),
      );
      worker = new Worker(new URL("./capture-worker.js", import.meta.url), {
        type: "module",
        name: "defuss-tap-analysis",
      });
      const node = new AudioWorkletNode(ctx, "defuss-microphone-taps-v1", {
        channelCount: 1,
        channelCountMode: "explicit",
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      const source = ctx.createMediaStreamSource(stream),
        channel = new MessageChannel();
      instance = new TapMicrophone(opts, stream, worker, node, source);
      await instance.request(
        { op: "init", port: channel.port2, rate: ctx.sampleRate },
        [channel.port2],
      );
      node.port.postMessage(channel.port1, [channel.port1]);
      source.connect(node).connect(ctx.destination);
      return instance;
    } catch (e) {
      instance?.close();
      worker?.terminate();
      stream.getTracks().forEach((t) => t.stop());
      throw e;
    }
  }
  private request(message: Strip<Command>, transfer: Transferable[] = []) {
    if (this.closed) return Promise.reject(new Error("Microphone is closed"));
    const id = ++this.seq,
      at = Math.round(
        this.opts.context.currentTime * this.opts.context.sampleRate,
      );
    return new Promise<unknown>((ok, no) => {
      this.pending.set(id, { ok, no });
      try {
        this.worker.postMessage({ ...message, id, at }, transfer);
      } catch (e) {
        this.pending.delete(id);
        no(e);
      }
    });
  }
  async measureRoom(seconds = 2.4) {
    return (await this.request({ op: "room", seconds })) as RoomProfile;
  }
  /**
   * Captures `count` windows of `seconds` and learns the taps in them. By default the windows follow each other from
   * now on (cue the player once per window). With `wait: true`, each window opens at a sound the room calibration
   * detects as an onset, 0.1 s before it, and the call resolves only after `count` of them: it waits for the player.
   * VERIFIED: the docs site's browser test (2026-12-06) learns eight taps this way from a microphone file.
   */
  async learnTaps(count = 8, seconds = 0.85, { wait = false } = {}) {
    return (await this.request({
      op: "train",
      count,
      seconds,
      wait,
    })) as TapProfile;
  }
  async learnDistractors(count = 8, seconds = 0.85, { wait = false } = {}) {
    return (await this.request({
      op: "distractors",
      count,
      seconds,
      wait,
    })) as TapProfile;
  }
  async setProfile(profile: RoomProfile | TapProfile) {
    await this.request({ op: "profile", profile });
  }
  async record() {
    await this.request({ op: "record" });
  }
  async finish() {
    return (await this.request({ op: "finish" })) as Take;
  }
  async cancel() {
    await this.request({ op: "cancel" });
  }
  get active() {
    return !this.closed;
  }
  private shutdown(error: Error, unexpected = true) {
    if (this.closed) return;
    this.closed = true;
    this.opts.context.removeEventListener("statechange", this.contextChanged);
    this.source.disconnect();
    this.node.disconnect();
    this.node.port.close();
    this.worker.terminate();
    this.stream.getTracks().forEach((t) => t.stop());
    for (const r of this.pending.values()) r.no(error);
    this.pending.clear();
    if (unexpected) this.opts.onError?.(error);
  }
  close() {
    this.shutdown(new Error("Microphone closed"), false);
  }
}
