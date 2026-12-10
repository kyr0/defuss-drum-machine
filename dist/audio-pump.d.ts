import { StereoRing } from "./ring.js";
/** Keep circuit rendering on the producer worker, with bounded yields for panel commands. */
export declare function startPump(ring: StereoRing, produce: (n: number) => void, fatal: (error: string) => void): void;
