import type { DrumEvent, EngineOptions, PanelState, Variant } from "./types.js";
export { NOTES, KNOBS, PANEL_KEYS, ROM_SPECS, identifyRom } from "./types.js";
export type { DrumEvent, EngineOptions, Knob, PanelKey, PanelState, RomSet, RomSlot, Variant, } from "./types.js";
export interface LiveOptions extends EngineOptions {
    context: AudioContext;
    /** Producer lookahead in output frames. Default 4096. */
    latencyFrames?: number;
    signal?: AbortSignal;
}
export declare class LiveDrumMachine {
    private worker;
    private ring;
    private counter;
    private pending;
    private error?;
    private node?;
    private selected;
    private abortCleanup?;
    private constructor();
    static open(options: LiveOptions): Promise<LiveDrumMachine>;
    get output(): AudioWorkletNode;
    get variant(): Variant;
    get firmware(): boolean;
    get failure(): Error | undefined;
    private request;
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
    private shutdown;
    close(): void;
}
