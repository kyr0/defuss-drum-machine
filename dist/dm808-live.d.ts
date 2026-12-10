import { type TransportOptions } from "./live-port.js";
import type { Command808, Event808, Firmware808, Options808, PanelState808, RearOutputs808, Triggers808 } from "./dm808-types.js";
export interface LiveOptions808 extends Options808, TransportOptions {
}
export declare class Live808 {
    private port;
    private constructor();
    static open(options: LiveOptions808): Promise<Live808>;
    get output(): AudioWorkletNode;
    get variant(): "scalar" | "simd";
    get firmware(): Firmware808;
    get failure(): Error | undefined;
    stats(): {
        renderedFrames: number;
        playedFrames: number;
        bufferedFrames: number;
        underruns: number;
        missingFrames: number;
        lateEvents: number;
    };
    send(command: Command808): Promise<void>;
    schedule(events: readonly Event808[]): Promise<void>;
    clear(): Promise<void>;
    panel(): Promise<PanelState808>;
    readRearOutputs(): Promise<RearOutputs808>;
    readTriggers(): Promise<Triggers808>;
    saveRam(): Promise<Uint8Array<ArrayBufferLike>>;
    loadRam(bytes: Uint8Array): Promise<void>;
    close(): void;
}
