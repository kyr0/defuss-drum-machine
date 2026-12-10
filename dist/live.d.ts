import type { DrumEvent, EngineOptions, PanelState, Variant } from "./types.js";
export { GM909, NOTES, KNOBS, PANEL_KEYS, ROM_SPECS, identifyRom } from "./types.js";
export type { DrumEvent, EngineOptions, Knob, PanelKey, PanelState, RomSet, RomSlot, Variant, } from "./types.js";
export interface LiveOptions extends EngineOptions {
    context: AudioContext;
    /** Producer lookahead in output frames. Default 4096. */
    latencyFrames?: number;
    signal?: AbortSignal;
}
export declare class LiveDrumMachine {
    private port;
    private constructor();
    static open(options: LiveOptions): Promise<LiveDrumMachine>;
    get output(): AudioWorkletNode;
    get variant(): Variant;
    get firmware(): boolean;
    get failure(): Error | undefined;
    schedule(events: DrumEvent[]): Promise<void>;
    send(bytes: Uint8Array): Promise<void>;
    clear(): Promise<void>;
    panel(): Promise<PanelState>;
    saveRam(): Promise<Uint8Array>;
    stats(): {
        renderedFrames: number;
        playedFrames: number;
        bufferedFrames: number;
        underruns: number;
        missingFrames: number;
        lateEvents: number;
    };
    close(): void;
}
export { Live808, type LiveOptions808 } from "./dm808-live.js";
export type { Event808, Command808 } from "./dm808-types.js";
