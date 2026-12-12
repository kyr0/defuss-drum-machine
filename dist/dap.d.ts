/** The DM-909 and DM-808 as defuss-audio-processors producers: each machine's processor description (its name, the DAP
 * build of its board, engines/dm909-dap.wasm and engines/dm808-dap.wasm, its parameters and its MIDI map), which a DAP
 * host turns into a processor with its own `defineProcessor`. This module imports nothing of defuss-audio-processors at
 * run time, so the host's single copy runs it.
 *
 * Parameters: first one trigger per instrument, whose value is a MIDI velocity (a write of 1 to 127 strikes it at its
 * frame, 0 does nothing), then the 808's five selector switches (0 off, 1 on), then the board's knobs from 0 to 1 at the
 * hardware's defaults (each machine's voiceboard.h Controls). The 909 plays its hi-hats and cymbals only from the
 * original sample ROMs, which this build does not load, so they stay silent; its seven analog voices sound. The 808
 * accents a hit from velocity 101 up (ACCENT808_VELOCITY), as its own MIDI mode does.
 *
 * MIDI: the General MIDI drum notes the machines' own MIDI modes answer (GM909, GM808), note-ons on any channel; a
 * velocity 0 note-on and every other message do nothing. An 808 conga, clave or maracas note sets its selector switch
 * first, a tom, rim shot or clap note sets it back, as GM808 says.
 * VERIFIED: tests/dap.test.mjs renders both through defuss-audio-processors. */
import { ACCENT808_VELOCITY } from "./dm808-types.js";
import { NOTES } from "./types.js";
/** One parameter, as defuss-audio-processors' ParamSpec has it. */
export interface DapParam {
    readonly name: string;
    readonly default: number;
    readonly min: number;
    readonly max: number;
    readonly unit?: string;
    readonly values?: readonly string[];
}
/** A parameter change one MIDI message makes (defuss-audio-processors' MidiChange). */
export interface DapMidiChange {
    readonly param: string;
    readonly value: number;
}
/** A processor description (defuss-audio-processors' ProcessorSpec) for its `defineProcessor`. */
export interface DapSpec {
    readonly name: string;
    readonly wasm: URL;
    readonly inputs: 0;
    readonly outputs: 2;
    readonly params: readonly DapParam[];
    readonly midi: (data: ArrayLike<number>) => readonly DapMidiChange[];
}
/** The 909's instruments in trigger order (native/dap909.cpp triggerNote). */
export declare const TRIGGERS909: readonly ["kick", "rim", "snare", "clap", "lowTom", "midTom", "highTom", "closedHat", "openHat", "crash", "ride"];
/** The 909's knobs the DAP build takes, in its order (native/engine.cpp knobs): the panel's but tempo and total accent,
 * which the firmware reads and this build has none of. */
export declare const KNOBS909_DAP: ("bdLevel" | "bdDecay" | "sdLevel" | "sdTone" | "sdSnappy" | "ltLevel" | "mtLevel" | "htLevel" | "rsLevel" | "ohDecay" | "volume" | "bdTune" | "bdAttack" | "sdTune" | "ltTune" | "ltDecay" | "mtTune" | "mtDecay" | "htTune" | "htDecay" | "hcLevel" | "hhLevel" | "chDecay" | "crLevel" | "crTune" | "rdLevel" | "rdTune")[];
export declare const dm909Spec: DapSpec;
export declare const dm808Spec: DapSpec;
/** Velocity from which the 808 accents a hit, as its MIDI mode does. */
export { ACCENT808_VELOCITY, NOTES };
