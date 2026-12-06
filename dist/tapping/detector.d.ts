import { type RoomProfile, type TapProfile } from "./calibration.js";
export interface Tap {
    frame: number;
    time: number;
    reportedFrame: number;
    velocity: number;
    snrDb: number;
    similarity: number | null;
    lowHighDb: number;
}
export declare class TapDetector {
    private fft;
    private profile;
    private floor;
    private history;
    private lastHit;
    private pending?;
    private fastTime;
    private fastPower;
    private count;
    private received;
    private finished;
    private constructor();
    static open(profile: RoomProfile | TapProfile): Promise<TapDetector>;
    get sampleRate(): number;
    get frame(): number;
    private update;
    private attack;
    push(pcm: Float32Array): Tap[];
    finish(): Tap[];
}
export declare function detectTaps(pcm: Float32Array, profile: RoomProfile | TapProfile): Promise<Tap[]>;
