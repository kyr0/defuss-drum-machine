export interface RoomProfile {
    version: 1;
    sampleRate: number;
    floorDb: number[];
    spreadDb: number[];
    fastFloor: number;
    roomSeconds: number;
}
export interface RollModel {
    gapSeconds: number;
    spanSeconds: number;
    examples: number;
}
export interface TapProfile extends RoomProfile {
    roll?: RollModel;
    templates: number[][];
    distractors?: number[][];
    bandSnrDb: number[];
    similarityFloor: number;
    minSnrDb: number;
    softDb: number;
    firmDb: number;
    acceptedTaps: number;
}
export declare function checkProfile(p: RoomProfile | TapProfile): void;
export declare function measureRoom(pcm: Float32Array, rate: number): Promise<RoomProfile>;
export declare function signature(peak: number[], floor: number[]): number[];
export declare const affinity: (a: number[], b: number[]) => number;
export declare function learnDistractors(profile: TapProfile, examples: readonly Float32Array[]): Promise<TapProfile>;
export declare function learnTapSpectrum(room: RoomProfile, examples: readonly Float32Array[]): Promise<TapProfile>;
