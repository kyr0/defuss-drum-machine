import { LivePort, type TransportOptions } from "./live-port.js";
import type { Command808, Event808, Firmware808, Options808, PanelState808, RearOutputs808, Triggers808 } from "./dm808-types.js";

export interface LiveOptions808 extends Options808, TransportOptions {}
export class Live808 {
  private constructor(private port: LivePort<{variant: "scalar" | "simd"; firmware: Firmware808}>) {}
  static async open(options: LiveOptions808) {
    const {context, signal, latencyFrames, oversampling = "1x", ...rest} = options;
    const engine = { ...rest, oversampling };
    return new Live808(await LivePort.open({context, signal, latencyFrames}, new URL("./dm808-worker.js", import.meta.url),
      "dm808-render", engine));
  }
  get output() { return this.port.output; }
  get variant() { return this.port.variant; }
  get firmware() { return this.port.firmware; }
  get failure() { return this.port.failure; }
  stats() { return this.port.stats(); }
  async send(command: Command808) { await this.port.request({op: "send", command}); }
  async schedule(events: readonly Event808[]) { await this.port.request({op: "schedule", events}); }
  async clear() { await this.port.request({op: "clear"}); }
  async panel() { return await this.port.request({op: "panel"}) as PanelState808; }
  async readRearOutputs() { return await this.port.request({op: "rear"}) as RearOutputs808; }
  async readTriggers() { return await this.port.request({op: "triggers"}) as Triggers808; }
  async saveRam() { return await this.port.request({op: "ram"}) as Uint8Array; }
  async loadRam(bytes: Uint8Array) { await this.port.request({op: "restore", bytes}); }
  close() { this.port.close(); }
}
