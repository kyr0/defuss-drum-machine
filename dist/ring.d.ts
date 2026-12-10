export declare const READ = 0, WRITE = 1, STOP = 2, UNDERRUNS = 3, MISSING = 4, LATE = 5, WAKE = 6;
export declare const HEADER = 64;
export declare const RENDERED = 0;
export declare class StereoRing {
    readonly shared: SharedArrayBuffer;
    readonly control: Int32Array;
    readonly totals: BigInt64Array;
    readonly samples: Float32Array;
    readonly capacity: number;
    private lastPlayed;
    private readonly playback;
    private readonly mask;
    constructor(shared: SharedArrayBuffer);
    static make(frames: number): StereoRing;
    get available(): number;
    publishPlayed(total: number): void;
    get played(): number;
    write(left: Float32Array, right: Float32Array, frames: number): void;
    writeInterleaved(pcm: Float32Array, frames: number): void;
    read(left: Float32Array, right: Float32Array): number;
}
