export declare const ROM_SPECS: {
    readonly firmware: {
        readonly file: "tr909_v4.ic609";
        readonly bytes: 8192;
        readonly sha1: "b94374e2cd6b5a6c405da4fa7793c98c0a6015c4";
    };
    readonly hihat: {
        readonly file: "hn61256p__c43.ic69";
        readonly bytes: 32768;
        readonly sha1: "22a34d603e78673bb096f5e56a8971afe14d8fee";
    };
    readonly crash: {
        readonly file: "hn61256p__c42.ic62";
        readonly bytes: 32768;
        readonly sha1: "bc730107b0c391f4879c9777a3e85f3e57f3aad6";
    };
    readonly ride: {
        readonly file: "hn61256p__c44.ic54";
        readonly bytes: 32768;
        readonly sha1: "daa54c58c7e3ae3398f125568537ec82d5bd1dfd";
    };
    readonly factory: {
        readonly file: "tr909_v1.ic609";
        readonly bytes: 8192;
        readonly sha1: "bcd754900574d1861034af8056574ffa77db3067";
    };
};
export type RomSlot = keyof typeof ROM_SPECS;
export type RomSet = Partial<Record<RomSlot, Uint8Array>>;
export type Variant = "scalar" | "simd" | "parallel";
export declare const KNOBS: readonly ["bdTune", "bdLevel", "bdAttack", "bdDecay", "sdTune", "sdLevel", "sdTone", "sdSnappy", "ltTune", "ltLevel", "ltDecay", "mtTune", "mtLevel", "mtDecay", "htTune", "htLevel", "htDecay", "rsLevel", "hcLevel", "hhLevel", "chDecay", "ohDecay", "crLevel", "crTune", "rdLevel", "rdTune", "volume", "tempo", "accent"];
export type Knob = (typeof KNOBS)[number];
export declare const PANEL_KEYS: readonly ["step1", "step2", "step3", "step4", "step5", "step6", "step7", "step8", "step9", "step10", "step11", "step12", "step13", "step14", "step15", "step16", "shift", "scale", null, "instSelect", "shuffleFlam", "lastStep", "stopCont", "start", "clear", "track1", "track2", "track3", "track4", "pattern1", "pattern2", "pattern3", "enterAccent", "tapeSync", "cycle", "availableMeas", "fwd", "back", "tempo", "extInst"];
export type PanelKey = Exclude<(typeof PANEL_KEYS)[number], null>;
export declare const NOTES: {
    readonly kick: 36;
    readonly snare: 38;
    readonly lowTom: 43;
    readonly midTom: 47;
    readonly highTom: 50;
    readonly rim: 37;
    readonly clap: 39;
    readonly closedHat: 42;
    readonly openHat: 46;
    readonly crash: 49;
    readonly ride: 51;
};
/** General MIDI percussion notes that voice mode (no firmware ROM) plays, by instrument. Note-on on any channel;
 * velocity sets the accent level. The same table as the engine's (native/engine.cpp). VERIFIED: tests/midi.test.mjs
 * renders every note here identical to the instrument's canonical note in NOTES. */
export declare const GM909: Readonly<Record<number, keyof typeof NOTES>>;
export type EventData = {
    bytes: Uint8Array;
} | {
    knob: Knob;
    value: number;
} | {
    key: PanelKey;
    down: boolean;
};
export type DrumEvent = EventData & {
    frame: number;
};
export interface EngineOptions {
    roms?: RomSet;
    /** Raw hardware-layout replacement samples. Program ROM verification always applies. */
    allowCustomSampleRoms?: boolean;
    ram?: Uint8Array;
    /** Reference uses 2x below 80 kHz. At 1x, circuits run at the output rate. */
    oversampling?: "reference" | "1x";
    variant?: Variant | "auto";
    /** Directory containing the release Wasm modules, with a trailing slash. */
    assetBase?: URL | string;
    initialEvents?: readonly DrumEvent[];
}
export interface PanelState {
    digits: (number | null)[];
    leds: number[];
    changedLatchWrites: number;
}
export declare function frameNumber(n: number, label?: string): number;
export declare function romHash(bytes: Uint8Array): Promise<string>;
export declare function identifyRom(bytes: Uint8Array): Promise<RomSlot | undefined>;
