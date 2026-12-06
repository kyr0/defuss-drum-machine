import type { RoomProfile, TapProfile } from "./calibration.js";
import type { Tap } from "./detector.js";
import type { Take } from "./capture-worker.js";
export type { Take } from "./capture-worker.js";
export interface MicrophoneOptions {
    context: AudioContext;
    deviceId?: string;
    onError?: (error: Error) => void;
    onTap?: (tap: Tap, startFrame: number) => void;
    onProgress?: (stage: "room" | "train" | "distractors", index: number) => void;
}
export declare class TapMicrophone {
    private opts;
    private stream;
    private worker;
    private node;
    private source;
    readonly settings: MediaTrackSettings;
    readonly profileKey: string;
    private seq;
    private closed;
    private pending;
    private constructor();
    private contextChanged;
    static open(opts: MicrophoneOptions): Promise<TapMicrophone>;
    private request;
    measureRoom(seconds?: number): Promise<RoomProfile>;
    learnTaps(count?: number, seconds?: number): Promise<TapProfile>;
    learnDistractors(count?: number, seconds?: number): Promise<TapProfile>;
    setProfile(profile: RoomProfile | TapProfile): Promise<void>;
    record(): Promise<void>;
    finish(): Promise<Take>;
    cancel(): Promise<void>;
    get active(): boolean;
    private shutdown;
    close(): void;
}
