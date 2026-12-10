import { type DrumEvent, type EngineOptions, type PanelState, type Variant } from "./types.js";
export { GM909, NOTES, KNOBS, PANEL_KEYS, ROM_SPECS, identifyRom } from "./types.js";
export type { DrumEvent, EngineOptions, Knob, PanelKey, PanelState, RomSet, RomSlot, Variant, } from "./types.js";
export interface OfflineOptions extends EngineOptions {
    sampleRate: number;
}
export declare class OfflineDrumMachine {
    readonly sampleRate: number;
    readonly variant: Variant;
    readonly firmware: boolean;
    private releaseThreads;
    private cursor;
    private position;
    private events;
    private queuedBytes;
    private late;
    private core?;
    private buffers?;
    private readonly block;
    private constructor();
    static open(options: OfflineOptions): Promise<OfflineDrumMachine>;
    get frame(): number;
    get lateEvents(): number;
    private openDevice;
    private views;
    /** Absolute musical frame since open. Equal-frame events retain submission order. */
    schedule(events: readonly DrumEvent[]): void;
    send(bytes: Uint8Array): void;
    clear(): void;
    private dispatch;
    renderInto(left: Float32Array, right: Float32Array, frames?: number): void;
    render(frames: number): {
        left: Float32Array<ArrayBuffer>;
        right: Float32Array<ArrayBuffer>;
    };
    panel(): PanelState;
    saveRam(): Uint8Array;
    close(): void;
}
export { Offline808, type OfflineOptions808 } from "./dm808-offline.js";
export type { Event808, Command808 } from "./dm808-types.js";
