import { openCore } from "./wasm.js";
import { ThreadInitError } from "./threads.js";
import { frameNumber, KNOBS, PANEL_KEYS, } from "./types.js";
export { GM909, NOTES, KNOBS, PANEL_KEYS, ROM_SPECS, identifyRom } from "./types.js";
const maxEvents = 32768, maxQueueBytes = 2 ** 20;
function copyEvent(e, firmware) {
    const frame = frameNumber(e.frame);
    if ("bytes" in e) {
        if (!(e.bytes instanceof Uint8Array) ||
            !e.bytes.length ||
            e.bytes.length > 65536)
            throw new RangeError("MIDI packet requires 1–65536 bytes");
        return { frame, bytes: new Uint8Array(e.bytes) };
    }
    if ("knob" in e &&
        KNOBS.includes(e.knob) &&
        Number.isFinite(e.value) &&
        e.value >= 0 &&
        e.value <= 1)
        return { frame, knob: e.knob, value: e.value };
    if ("key" in e &&
        e.key !== null &&
        PANEL_KEYS.includes(e.key) &&
        typeof e.down === "boolean") {
        if (!firmware)
            throw new Error("Panel keys require v4 firmware");
        return { frame, key: e.key, down: e.down };
    }
    throw new TypeError("Invalid drum event");
}
export class OfflineDrumMachine {
    sampleRate;
    variant;
    firmware;
    releaseThreads;
    cursor = 0;
    position = 0;
    events = [];
    queuedBytes = 0;
    late = 0;
    core;
    buffers;
    block;
    constructor(core, sampleRate, variant, firmware, releaseThreads) {
        this.sampleRate = sampleRate;
        this.variant = variant;
        this.firmware = firmware;
        this.releaseThreads = releaseThreads;
        this.core = core;
        this.block = core.dm_block_size();
    }
    static async open(options) {
        const automatic = options.variant === undefined || options.variant === "auto";
        const canShare = typeof SharedArrayBuffer !== "undefined" &&
            typeof document === "undefined" &&
            (typeof Worker === "undefined" || globalThis.crossOriginIsolated);
        const tryParallel = automatic &&
            canShare &&
            (globalThis.navigator?.hardwareConcurrency ?? 1) >= 3;
        let device;
        try {
            device = await openCore(options.sampleRate, tryParallel ? { ...options, variant: "parallel" } : options);
        }
        catch (error) {
            if (!tryParallel ||
                !(error instanceof ThreadInitError ||
                    error instanceof WebAssembly.CompileError ||
                    error instanceof WebAssembly.LinkError))
                throw error;
            device = await openCore(options.sampleRate, options);
        }
        const { core, variant, firmware, releaseThreads } = device;
        const session = new OfflineDrumMachine(core, options.sampleRate, variant, firmware, releaseThreads);
        try {
            if (options.initialEvents)
                session.schedule(options.initialEvents);
        }
        catch (error) {
            session.close();
            throw error;
        }
        return session;
    }
    get frame() {
        return this.position;
    }
    get lateEvents() {
        return this.late;
    }
    openDevice() {
        if (!this.core)
            throw new Error("Drum machine is closed");
        return this.core;
    }
    views() {
        const c = this.openDevice(), memory = c.memory.buffer;
        if (this.buffers?.left.buffer !== memory)
            this.buffers = {
                left: new Float32Array(memory, c.dm_left(), this.block),
                right: new Float32Array(memory, c.dm_right(), this.block),
                midi: new Uint8Array(memory, c.dm_midi_buffer(), 65536),
            };
        return this.buffers;
    }
    /** Absolute musical frame since open. Equal-frame events retain submission order. */
    schedule(events) {
        this.openDevice();
        if (events.length + this.events.length - this.cursor > maxEvents)
            throw new RangeError("Event queue full");
        const additions = [];
        let size = this.queuedBytes;
        for (const event of events) {
            if ("bytes" in event)
                size += event.bytes.length;
            if (size > maxQueueBytes)
                throw new RangeError("MIDI queue full");
            additions.push(copyEvent(event, this.firmware));
        }
        this.events = this.events
            .slice(this.cursor)
            .concat(additions)
            .sort((a, b) => a.frame - b.frame);
        this.cursor = 0;
        this.queuedBytes = size;
    }
    send(bytes) {
        this.schedule([{ frame: this.frame, bytes }]);
    }
    clear() {
        this.openDevice();
        this.events = [];
        this.cursor = 0;
        this.queuedBytes = 0;
    }
    dispatch(event) {
        const c = this.openDevice();
        if ("bytes" in event) {
            this.views().midi.set(event.bytes);
            c.dm_midi(event.bytes.length);
            this.queuedBytes -= event.bytes.length;
        }
        else if ("knob" in event)
            c.dm_knob(KNOBS.indexOf(event.knob), event.value);
        else
            c.dm_key(PANEL_KEYS.indexOf(event.key), Number(event.down));
        if (event.frame < this.frame)
            this.late++;
    }
    renderInto(left, right, frames = left.length) {
        const c = this.openDevice();
        frameNumber(frames, "frames");
        frameNumber(this.frame + frames);
        if (frames > left.length || frames > right.length)
            throw new RangeError("Short stereo output buffer");
        let offset = 0;
        while (offset < frames) {
            while (this.cursor < this.events.length &&
                this.events[this.cursor].frame <= this.frame)
                this.dispatch(this.events[this.cursor++]);
            const next = this.events[this.cursor]?.frame ?? Infinity;
            const n = Math.min(this.block, frames - offset, next - this.frame);
            if (c.dm_render(n) !== n)
                throw new Error("DM-909 block render failed");
            const b = this.views();
            left.set(n === this.block ? b.left : b.left.subarray(0, n), offset);
            right.set(n === this.block ? b.right : b.right.subarray(0, n), offset);
            this.position += n;
            offset += n;
        }
        if (this.cursor === this.events.length && this.cursor > 0)
            this.clear();
    }
    render(frames) {
        this.openDevice();
        frameNumber(frames, "frames");
        const left = new Float32Array(frames), right = new Float32Array(frames);
        this.renderInto(left, right);
        return { left, right };
    }
    panel() {
        const c = this.openDevice();
        return {
            digits: Array.from({ length: 3 }, (_, i) => {
                const d = c.dm_digit(i);
                return d < 10 ? d : null;
            }),
            leds: Array.from({ length: 40 }, (_, i) => c.dm_led(i)),
            changedLatchWrites: c.dm_writes() >>> 0,
        };
    }
    saveRam() {
        const c = this.openDevice();
        if (!this.firmware)
            throw new Error("Battery RAM requires v4 firmware");
        return new Uint8Array(c.memory.buffer, c.dm_ram(), 8192).slice();
    }
    close() {
        if (!this.core)
            return;
        this.clear();
        try {
            this.core.dm_close();
        }
        finally {
            this.releaseThreads();
            this.core = undefined;
            this.buffers = undefined;
        }
    }
}
export { Offline808 } from "./dm808-offline.js";
