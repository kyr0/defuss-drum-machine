import {
  StereoRing,
  STOP,
  UNDERRUNS,
  MISSING,
  LATE,
  RENDERED,
} from "./ring.js";
import type { Reply } from "./worker.js";

export interface TransportOptions {
  context: AudioContext;
  latencyFrames?: number;
  signal?: AbortSignal;
}

export class LivePort<T extends { variant: string; firmware: unknown }> {
  private counter = 0;
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (reason: Error) => void }
  >();
  private error?: Error;
  private node?: AudioWorkletNode;
  private selected!: T;
  private abortCleanup?: () => void;
  private constructor(
    private worker: Worker,
    private ring: StereoRing,
  ) {
    worker.onmessage = ({ data }: { data: Reply }) => {
      if ("fatal" in data) {
        this.shutdown(new Error(data.fatal));
        return;
      }
      const wait = this.pending.get(data.id);
      if (!wait) return;
      this.pending.delete(data.id);
      if (data.error !== undefined) wait.reject(new Error(data.error));
      else wait.resolve(data.value);
    };
    worker.onerror = (event) =>
      this.shutdown(new Error(event.message || "Drum worker failed"));
    worker.onmessageerror = () =>
      this.shutdown(new Error("Cannot deserialize drum worker message"));
  }
  static async open<T extends { variant: string; firmware: unknown }>(
    options: TransportOptions, url: URL, name: string, engine: {assetBase?: URL | string},
  ): Promise<LivePort<T>> {
    if (
      !globalThis.crossOriginIsolated ||
      typeof SharedArrayBuffer === "undefined"
    )
      throw new Error(
        "Live audio requires cross-origin isolation (COOP: same-origin, COEP: require-corp)",
      );
    const { context, latencyFrames = 4096, signal } = options;
    if (context.state === "closed") throw new Error("AudioContext is closed");
    signal?.throwIfAborted();
    const settings = { ...engine, assetBase: engine.assetBase && String(engine.assetBase) };
    const ring = StereoRing.make(latencyFrames);
    const worker = new Worker(url, {
      type: "module",
      name,
    });
    const session = new LivePort<T>(worker, ring);
    const abort = () => session.shutdown(new Error("Drum machine aborted"));
    signal?.addEventListener("abort", abort, { once: true });
    session.abortCleanup = () => signal?.removeEventListener("abort", abort);
    try {
      const [info] = await Promise.all([
        session.request({
          op: "init",
          options: { ...settings, sampleRate: context.sampleRate },
          shared: ring.shared,
        }),
        context.audioWorklet.addModule(
          new URL("./worklet.js", import.meta.url),
        ),
      ]);
      if (session.error) throw session.error;
      session.selected = info as typeof session.selected;
      session.node = new AudioWorkletNode(
        context,
        "defuss-drum-machine-output-v1",
        {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          processorOptions: { shared: ring.shared },
        },
      );
      session.node.onprocessorerror = () =>
        session.shutdown(new Error("AudioWorklet processor failed"));
      return session;
    } catch (error) {
      session.close();
      throw error;
    }
  }
  get output() {
    return this.node!;
  }
  get variant(): T["variant"] {
    return this.selected.variant;
  }
  get firmware(): T["firmware"] {
    return this.selected.firmware;
  }
  get failure() {
    return this.error;
  }
  request(message: object): Promise<unknown> {
    if (this.error) return Promise.reject(this.error);
    const id = ++this.counter;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        this.worker.postMessage({ ...message, id });
      } catch (error) {
        this.pending.delete(id);
        reject(error);
      }
    });
  }
  stats() {
    return {
      renderedFrames: Number(Atomics.load(this.ring.totals, RENDERED)),
      playedFrames: this.ring.played,
      bufferedFrames: Math.min(this.ring.capacity, this.ring.available),
      underruns: Atomics.load(this.ring.control, UNDERRUNS) >>> 0,
      missingFrames: Atomics.load(this.ring.control, MISSING) >>> 0,
      lateEvents: Atomics.load(this.ring.control, LATE) >>> 0,
    };
  }
  private shutdown(error: Error) {
    if (this.error) return;
    this.error = error;
    this.abortCleanup?.();
    Atomics.store(this.ring.control, STOP, 1);
    this.node?.disconnect();
    this.worker.terminate();
    for (const wait of this.pending.values()) wait.reject(error);
    this.pending.clear();
  }
  close() {
    this.shutdown(new Error("Drum machine is closed"));
  }
}
