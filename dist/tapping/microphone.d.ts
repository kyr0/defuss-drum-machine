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
    /**
     * Captures `count` windows of `seconds` and learns the taps in them. By default the windows follow each other from
     * now on (cue the player once per window). With `wait: true`, each window opens at a sound the room calibration
     * detects as an onset, 0.1 s before it, and the call resolves only after `count` of them: it waits for the player.
     * VERIFIED: the docs site's browser test (2026-12-06) learns eight taps this way from a microphone file.
     */
    learnTaps(count?: number, seconds?: number, { wait }?: {
        wait?: boolean | undefined;
    }): Promise<TapProfile>;
    learnDistractors(count?: number, seconds?: number, { wait }?: {
        wait?: boolean | undefined;
    }): Promise<TapProfile>;
    setProfile(profile: RoomProfile | TapProfile): Promise<void>;
    record(): Promise<void>;
    finish(): Promise<Take>;
    cancel(): Promise<void>;
    get active(): boolean;
    private shutdown;
    close(): void;
}
