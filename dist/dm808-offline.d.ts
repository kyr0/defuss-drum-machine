import { type Command808, type Event808, type Firmware808, type Options808, type PanelState808, type RearOutputs808, type Triggers808 } from "./dm808-types.js";
export interface OfflineOptions808 extends Options808 {
    sampleRate: number;
}
export declare class Offline808 {
    private board;
    private handle;
    private scratch;
    readonly sampleRate: number;
    readonly variant: "scalar" | "simd";
    readonly firmware: Firmware808;
    private cursor;
    private position;
    private late;
    private queue;
    private triggers?;
    private lostTriggers;
    private pulses;
    private constructor();
    static open(options: OfflineOptions808): Promise<Offline808>;
    get frame(): number;
    get lateEvents(): number;
    private requireOpen;
    private bytes;
    private execute;
    /** Immediate board control. For frame-accurate playback, use schedule(). */
    send(command: Command808): void;
    /** Absolute frame since open. Validation is atomic and equal-frame operations preserve order. */
    schedule(events: readonly Event808[]): void;
    clear(): void;
    /** Writes interleaved stereo PCM, two floats per frame. */
    renderInto(out: Float32Array, frames?: number): void;
    render(frames: number): Float32Array;
    private logTrigger;
    /** Drains the controller's trigger pulses logged since the last read (captureTriggers). */
    readTriggers(): Triggers808;
    panel(): PanelState808;
    /** Drain logical pin changes at their original sample frames. lost counts dropped transitions since capture began. */
    readRearOutputs(): RearOutputs808;
    saveRam(): Uint8Array;
    loadRam(bytes: Uint8Array): void;
    close(): void;
}
