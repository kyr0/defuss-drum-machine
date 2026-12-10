import { LivePort } from "./live-port.js";
export { GM909, NOTES, KNOBS, PANEL_KEYS, ROM_SPECS, identifyRom } from "./types.js";
export class LiveDrumMachine {
    port;
    constructor(port) {
        this.port = port;
    }
    static async open(options) {
        const { context, latencyFrames, signal, ...engine } = options;
        return new LiveDrumMachine(await LivePort.open({ context, latencyFrames, signal }, new URL("./worker.js", import.meta.url), "dm909-render", engine));
    }
    get output() { return this.port.output; }
    get variant() { return this.port.variant; }
    get firmware() { return this.port.firmware; }
    get failure() { return this.port.failure; }
    async schedule(events) {
        await this.port.request({ op: "schedule", events });
    }
    async send(bytes) {
        await this.port.request({ op: "send", bytes });
    }
    async clear() {
        await this.port.request({ op: "clear" });
    }
    async panel() {
        return (await this.port.request({ op: "panel" }));
    }
    async saveRam() {
        return (await this.port.request({ op: "ram" }));
    }
    stats() { return this.port.stats(); }
    close() { this.port.close(); }
}
export { Live808 } from "./dm808-live.js";
