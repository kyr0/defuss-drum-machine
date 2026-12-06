export declare const BAND_EDGES: readonly [28, 65, 115, 200, 450, 1200, 3200, 10000];
export declare const bands: number;
export declare const toDb: (power: number) => number;
export declare const toPower: (db: number) => number;
export declare const clamp: (x: number, lo: number, hi: number) => number;
export declare function quantile(values: number[], q: number): number;
export declare class Spectrum {
    private kernel;
    readonly rate: number;
    readonly hop: number;
    readonly size: number;
    readonly output: Float32Array;
    private input;
    private fill;
    frame: number;
    private constructor();
    static open(rate: number): Promise<Spectrum>;
    push(pcm: Float32Array, each: (end: number, features: Float32Array) => void): void;
}
