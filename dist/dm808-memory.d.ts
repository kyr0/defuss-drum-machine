/** One rhythm and variation: a step mask per step (bits as in VOICES808, ACCENT808 for accent) for each part. */
export interface Pattern808 {
    first: number[];
    /** Empty when the second part is switched off. */
    second: number[];
    /** Pre-scale index 0–3, or undefined for a clock count the panel cannot select. */
    prescale: number | undefined;
    /** Clocks per step at 24 PPQN: 8, 4, 6 or 3 for the four pre-scale settings. */
    clocks: number;
}
/** Reads one rhythm (slot 0–11 basic, 12–15 fill) and variation (0 A, 1 B) from a memory image. */
export declare function readPattern808(ram: Uint8Array, slot: number, variation: number): Pattern808;
/** A copy of `ram` with one rhythm and variation replaced, byte for byte as the board's pattern command writes it. */
export declare function writePattern808(ram: Uint8Array, slot: number, variation: number, pattern: Pick<Pattern808, "first" | "second"> & {
    prescale?: number;
}): Uint8Array;
