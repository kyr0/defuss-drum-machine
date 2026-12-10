/** Hardware voice/mask order. Alternate sounds use the five physical selector switches. */
export declare const VOICES808: readonly ["bd", "sd", "lt", "mt", "ht", "rs", "cp", "cb", "cy", "oh", "ch"];
export type Voice808 = (typeof VOICES808)[number];
export declare const ACCENT808: number;
export declare const KNOBS808: readonly ["accent", "bdLevel", "bdTone", "bdDecay", "sdLevel", "sdTone", "sdSnappy", "ltLevel", "ltTuning", "mtLevel", "mtTuning", "htLevel", "htTuning", "rsLevel", "cpLevel", "cbLevel", "cyLevel", "cyTone", "cyDecay", "ohLevel", "ohDecay", "chLevel", "volume"];
export type Knob808 = (typeof KNOBS808)[number];
export declare const SWITCHES808: readonly ["lc", "mc", "hc", "cl", "ma"];
export type Switch808 = (typeof SWITCHES808)[number];
type Gm808 = {
    voice: Voice808;
    selector?: {
        name: Switch808;
        on: boolean;
    };
};
/** General MIDI percussion notes of the default MIDI mode, answered on any channel. Congas, claves and maracas share a
 * channel with the toms, rim shot and clap: their notes set that channel's selector switch first, as the panel switch
 * would, and the tom, rim shot and clap notes set it back. VERIFIED: tests/midi.test.mjs renders each note identical
 * to the explicit switch and hit commands. */
export declare const GM808: Readonly<Record<number, Gm808>>;
/** A note-on velocity from this value up plays the hit accented. The hardware accent is one common level per trigger,
 * so velocity has two outcomes. 101 is this project's choice (about the upper fifth of the range), not a standard.
 * VERIFIED: tests/midi.test.mjs plays 100 unaccented and 101 accented. */
export declare const ACCENT808_VELOCITY = 101;
export declare const PANEL808: readonly ["mode", "instrument", "autoFill", "variation", "prescale", "ifB", "run", "fill", "clear", "resetStart", "externalClock", "clock", "tempo", "reset"];
export type Panel808 = (typeof PANEL808)[number];
/** Bits in a timestamped rear-panel transition. Trigger voltages are represented as logical levels. */
export declare const REAR808: {
    readonly cowbell: 1;
    readonly clapMaracas: 2;
    readonly accent: 4;
    readonly run: 8;
    readonly clock: 16;
};
export interface RearOutputs808 {
    transitions: {
        frame: number;
        mask: number;
    }[];
    lost: number;
}
export declare const STOCK808_SHA1 = "eddac7af6396c3f220914d9cad2c9e398872b034";
/** Controller trigger pulses since the last read: the instrument mask (bits as in VOICES808, ACCENT808) on the
 * controller's data lines, at the first frame of the 32-frame span that holds the pulse. Host hits are not listed. */
export interface Triggers808 {
    triggers: {
        frame: number;
        mask: number;
    }[];
    /** Pulses dropped since logging began because the log held 4,096 unread entries. */
    lost: number;
}
export type Command808 = {
    type: "hit";
    voice: Voice808;
    accent?: boolean;
} | {
    type: "knob";
    knob: Knob808;
    value: number;
} | {
    type: "switch";
    name: Switch808;
    on: boolean;
} | {
    type: "panel";
    name: Panel808;
    value: number;
} | {
    type: "pedal";
    name: "startStop" | "fill";
    down: boolean;
} | {
    type: "key";
    step: number;
    down: boolean;
} | {
    type: "pattern";
    slot: number;
    variation: number;
    first: readonly number[];
    second?: readonly number[];
    prescale?: number;
}
/** One complete MIDI message. A note-on in GM808 plays its voice; every other message is ignored. */
 | {
    type: "midi";
    bytes: ArrayLike<number>;
};
export interface Event808 {
    frame: number;
    command: Command808;
}
export interface Options808 {
    /** Directory for the .wasm and bundled .bin assets. A trailing slash is optional. */
    assetBase?: URL | string;
    /** A 2,048-byte µCOM-43 program. Omit to use the bundled open firmware. */
    firmware?: Uint8Array;
    /** The four battery-backed RAM chips, one cell per byte, low nibble only. */
    ram?: Uint8Array;
    variant?: "auto" | "scalar" | "simd";
    /** Reference oversamples at low sample rates. Offline defaults to reference, live defaults to 1x. */
    oversampling?: "reference" | "1x";
    /** Select the mixed output or plug one of the eleven individual output jacks. */
    outputJack?: "master" | Voice808;
    /** Enable timestamped DIN and trigger-out transitions. Drain with readRearOutputs(). */
    captureOutputs?: boolean;
    /** Log every trigger pulse of the controller with its instrument mask. Drain with readTriggers(). */
    captureTriggers?: boolean;
    initialEvents?: readonly Event808[];
}
export interface PanelState808 {
    leds: number[];
    pulses: number;
    lastTriggerMask: number;
}
export type Firmware808 = "open" | "stock" | "custom";
export declare function range(value: number, min: number, max: number, label: string, integer?: boolean): number;
export declare function checkRam808(bytes: Uint8Array): void;
export type Instruction808 = {
    op: number;
    a: number;
    b: number;
    value: number;
} | {
    masks: Uint16Array;
    slot: number;
    variation: number;
    len1: number;
    len2: number;
    prescale: number;
} | {
    batch: Instruction808[];
};
export declare function prepare808(cmd: Command808): Instruction808;
export {};
