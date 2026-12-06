import type { Tap } from "./detector.js";
export interface Pulse {
    bpm: number;
    beatTime: number;
    score: number;
    gridSupport: number;
    quarterSupport: number;
}
export interface PulseEstimate {
    state: "insufficient" | "ambiguous" | "pulse";
    candidates: Pulse[];
    margin: number;
}
export interface Clock {
    bpm: number;
    downbeat: number;
    source: "count-in" | "transport" | "confirmed";
}
export interface Kick {
    tap: Tap;
    time: number;
    step: number | null;
    residualMs: number;
    status: "snapped" | "off-grid" | "collision";
}
/** Tactus suggestions in constant-tempo phrases. A free performance never supplies a bar origin. */
export declare function estimatePulse(times: readonly number[]): PulseEstimate;
export declare function anchoredClock(bpm: number, downbeat: number, source?: "transport" | "confirmed"): Clock;
/** Four explicitly declared quarter-note taps. The next quarter is beat one of the composition. */
export declare function fitCountIn(times: readonly number[]): Clock | null;
export interface GridOptions {
    division?: 1 | 2 | 3 | 4 | 6;
    swing?: number;
    windowMs?: number;
    strength?: number;
}
/** Fit a narrow family of tempo and phase hypotheses around a declared count-in. */
export declare function refineCountIn(countIn: readonly number[], taps: readonly Tap[], options?: GridOptions): Clock | null;
export declare function quantizeKicks(taps: readonly Tap[], clock: Clock, options?: GridOptions): Kick[];
export declare function kickEvents(kicks: readonly Kick[], sampleRate: number, clipStart: number): {
    frame: number;
    bytes: Uint8Array<ArrayBuffer>;
}[];
