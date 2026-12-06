import { type OfflineOptions } from "./offline.js";
import type { DrumEvent } from "./types.js";
export type Request = {
    op: "init";
    options: OfflineOptions;
    shared: SharedArrayBuffer;
} | {
    op: "schedule";
    events: DrumEvent[];
} | {
    op: "send";
    bytes: Uint8Array;
} | {
    op: "clear" | "panel" | "ram";
};
export type Reply = {
    id: number;
    value?: unknown;
    error?: string;
} | {
    fatal: string;
};
