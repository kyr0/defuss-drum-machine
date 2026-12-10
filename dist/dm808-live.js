import { LivePort } from "./live-port.js";
export class Live808 {
    port;
    constructor(port) {
        this.port = port;
    }
    static async open(options) {
        const { context, signal, latencyFrames, oversampling = "1x", ...rest } = options;
        const engine = { ...rest, oversampling };
        return new Live808(await LivePort.open({ context, signal, latencyFrames }, new URL("./dm808-worker.js", import.meta.url), "dm808-render", engine));
    }
    get output() { return this.port.output; }
    get variant() { return this.port.variant; }
    get firmware() { return this.port.firmware; }
    get failure() { return this.port.failure; }
    stats() { return this.port.stats(); }
    async send(command) { await this.port.request({ op: "send", command }); }
    async schedule(events) { await this.port.request({ op: "schedule", events }); }
    async clear() { await this.port.request({ op: "clear" }); }
    async panel() { return await this.port.request({ op: "panel" }); }
    async readRearOutputs() { return await this.port.request({ op: "rear" }); }
    async readTriggers() { return await this.port.request({ op: "triggers" }); }
    async saveRam() { return await this.port.request({ op: "ram" }); }
    async loadRam(bytes) { await this.port.request({ op: "restore", bytes }); }
    close() { this.port.close(); }
}
