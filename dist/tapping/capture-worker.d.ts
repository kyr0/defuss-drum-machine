import { type RoomProfile, type TapProfile } from "./calibration.js";
import { type Tap } from "./detector.js";
export interface Take {
    taps: Tap[];
    startFrame: number;
    frames: number;
    sampleRate: number;
}
type Base = {
    id: number;
    at: number;
};
export type Command = Base & ({
    op: "init";
    port: MessagePort;
    rate: number;
} | {
    op: "profile";
    profile: RoomProfile | TapProfile;
} | {
    op: "room";
    seconds: number;
} | {
    op: "train" | "distractors";
    count: number;
    seconds: number;
    wait?: boolean;
} | {
    op: "record" | "finish" | "cancel";
});
export {};
