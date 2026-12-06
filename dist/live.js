import { StereoRing, STOP, UNDERRUNS, MISSING, LATE, RENDERED, } from "./ring.js";
export { NOTES, KNOBS, PANEL_KEYS, ROM_SPECS, identifyRom } from "./types.js";
export class LiveDrumMachine {
    worker;
    ring;
    counter = 0;
    pending = new Map();
    error;
    node;
    selected;
    abortCleanup;
    constructor(worker, ring) {
        this.worker = worker;
        this.ring = ring;
        worker.onmessage = ({ data }) => {
            if ("fatal" in data) {
                this.shutdown(new Error(data.fatal));
                return;
            }
            const wait = this.pending.get(data.id);
            if (!wait)
                return;
            this.pending.delete(data.id);
            if (data.error !== undefined)
                wait.reject(new Error(data.error));
            else
                wait.resolve(data.value);
        };
        worker.onerror = (event) => this.shutdown(new Error(event.message || "Drum worker failed"));
        worker.onmessageerror = () => this.shutdown(new Error("Cannot deserialize drum worker message"));
    }
    static async open(options) {
        if (!globalThis.crossOriginIsolated ||
            typeof SharedArrayBuffer === "undefined")
            throw new Error("Live audio requires cross-origin isolation (COOP: same-origin, COEP: require-corp)");
        const { context, latencyFrames = 4096, signal, ...engine } = options;
        if (context.state === "closed")
            throw new Error("AudioContext is closed");
        signal?.throwIfAborted();
        if (engine.assetBase)
            engine.assetBase = String(engine.assetBase);
        const ring = StereoRing.make(latencyFrames);
        const worker = new Worker(new URL("./worker.js", import.meta.url), {
            type: "module",
            name: "dm909-render",
        });
        const session = new LiveDrumMachine(worker, ring);
        const abort = () => session.shutdown(new Error("Drum machine aborted"));
        signal?.addEventListener("abort", abort, { once: true });
        session.abortCleanup = () => signal?.removeEventListener("abort", abort);
        try {
            const [info] = await Promise.all([
                session.request({
                    op: "init",
                    options: { ...engine, sampleRate: context.sampleRate },
                    shared: ring.shared,
                }),
                context.audioWorklet.addModule(new URL("./worklet.js", import.meta.url)),
            ]);
            if (session.error)
                throw session.error;
            session.selected = info;
            session.node = new AudioWorkletNode(context, "defuss-drum-machine-output-v1", {
                numberOfInputs: 0,
                numberOfOutputs: 1,
                outputChannelCount: [2],
                processorOptions: { shared: ring.shared },
            });
            session.node.onprocessorerror = () => session.shutdown(new Error("AudioWorklet processor failed"));
            return session;
        }
        catch (error) {
            session.close();
            throw error;
        }
    }
    get output() {
        return this.node;
    }
    get variant() {
        return this.selected.variant;
    }
    get firmware() {
        return this.selected.firmware;
    }
    get failure() {
        return this.error;
    }
    request(message) {
        if (this.error)
            return Promise.reject(this.error);
        const id = ++this.counter;
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            try {
                this.worker.postMessage({ ...message, id });
            }
            catch (error) {
                this.pending.delete(id);
                reject(error);
            }
        });
    }
    async schedule(events) {
        await this.request({ op: "schedule", events });
    }
    async send(bytes) {
        await this.request({ op: "send", bytes });
    }
    async clear() {
        await this.request({ op: "clear" });
    }
    async panel() {
        return (await this.request({ op: "panel" }));
    }
    async saveRam() {
        return (await this.request({ op: "ram" }));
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
    shutdown(error) {
        if (this.error)
            return;
        this.error = error;
        this.abortCleanup?.();
        Atomics.store(this.ring.control, STOP, 1);
        this.node?.disconnect();
        this.worker.terminate();
        for (const wait of this.pending.values())
            wait.reject(error);
        this.pending.clear();
    }
    close() {
        this.shutdown(new Error("Drum machine is closed"));
    }
}
