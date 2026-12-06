import { type RoomProfile, type TapProfile, type RollModel } from "./calibration.js";
import { type Tap } from "./detector.js";
/** Each positive calibration window represents one intended gesture, even if several fingers land. */
export declare function learnTaps(room: RoomProfile, examples: readonly Float32Array[]): Promise<TapProfile>;
/** Stateful optional grouping. The first contact timestamps the kick. Input retains every contact. */
export declare class TapGestureGrouper {
    private model?;
    private first;
    private last;
    constructor(model?: RollModel | undefined);
    accept(tap: Tap): boolean;
}
export declare function groupTaps(taps: readonly Tap[], model: RollModel): Tap[];
