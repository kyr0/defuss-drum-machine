import { LivePort } from "./live-port.js";
import type { DrumEvent, EngineOptions, PanelState, Variant } from "./types.js";
export { GM909, NOTES, KNOBS, PANEL_KEYS, ROM_SPECS, identifyRom } from "./types.js";
export type {
  DrumEvent,
  EngineOptions,
  Knob,
  PanelKey,
  PanelState,
  RomSet,
  RomSlot,
  Variant,
} from "./types.js";

export interface LiveOptions extends EngineOptions {
  context: AudioContext;
  /** Producer lookahead in output frames. Default 4096. */
  latencyFrames?: number;
  signal?: AbortSignal;
}
export class LiveDrumMachine {
  private constructor(private port: LivePort<{ variant: Variant; firmware: boolean }>) {}
  static async open(options: LiveOptions): Promise<LiveDrumMachine> {
    const { context, latencyFrames, signal, ...engine } = options;
    return new LiveDrumMachine(await LivePort.open({context, latencyFrames, signal},
      new URL("./worker.js", import.meta.url), "dm909-render", engine));
  }
  get output() { return this.port.output; }
  get variant() { return this.port.variant; }
  get firmware() { return this.port.firmware; }
  get failure() { return this.port.failure; }
  async schedule(events: DrumEvent[]) {
    await this.port.request({ op: "schedule", events });
  }
  async send(bytes: Uint8Array) {
    await this.port.request({ op: "send", bytes });
  }
  async clear() {
    await this.port.request({ op: "clear" });
  }
  async panel(): Promise<PanelState> {
    return (await this.port.request({ op: "panel" })) as PanelState;
  }
  async saveRam(): Promise<Uint8Array> {
    return (await this.port.request({ op: "ram" })) as Uint8Array;
  }
  stats() { return this.port.stats(); }
  close() { this.port.close(); }
}
export { Live808, type LiveOptions808 } from "./dm808-live.js";
export type { Event808, Command808 } from "./dm808-types.js";
