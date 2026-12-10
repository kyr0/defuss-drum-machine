// Web MIDI input for both panels: every connected input, on every channel. Browsers ask before granting MIDI, so a
// panel connects on a click and, once the browser has granted it, again on load without asking. Why every input and
// channel instead of a chosen one: a DAW's drum track and a pad controller send on whatever channel they are set to,
// and General MIDI drum notes mean the same on all of them. VERIFIED: tests/docs/browser.py and tests/docs/dm808.py
// play notes on two channels each (10 and 4 on the 909, 10 and 6 on the 808) through a stand-in MIDIAccess, since
// headless Chromium has no MIDI device.
export interface MidiIn {
  /** Ask for MIDI access (once) and listen to every input, including ones plugged in later. */
  connect(): Promise<void>;
  /** Names of the connected inputs; empty before access is granted. */
  names(): string[];
  connected(): boolean;
}

export function midiInput(onMessage: (event: MIDIMessageEvent) => void, onInputs: (names: string[]) => void): MidiIn {
  let access: MIDIAccess | undefined;
  const names = () => Array.from(access?.inputs.values() ?? [])
    .filter((input) => input.state === "connected").map((input) => input.name || "MIDI input");
  // Setting onmidimessage (not addEventListener) also opens the port, as the Web MIDI spec defines.
  const attach = () => {
    for (const input of access?.inputs.values() ?? []) input.onmidimessage = onMessage;
    onInputs(names());
  };
  async function connect() {
    if (!navigator.requestMIDIAccess) throw new Error("not available in this browser");
    access ??= await navigator.requestMIDIAccess();
    access.onstatechange = attach;
    attach();
  }
  void navigator.permissions?.query({ name: "midi" as PermissionName })
    .then((permission) => permission.state === "granted" ? connect() : undefined)
    .catch(() => undefined);
  return { connect, names, connected: () => !!access };
}

/** [note, velocity] of a note-on on any channel; undefined for every other message, including velocity 0. */
export function noteOn(data: Uint8Array | null | undefined): [note: number, velocity: number] | undefined {
  if (!data || data.length !== 3 || (data[0] & 0xf0) !== 0x90 || !data[2]) return undefined;
  return [data[1], data[2]];
}

/** The text a refused or missing MIDI permission shows. */
export function midiProblem(error: unknown): string {
  if (error instanceof Error && ["NotAllowedError", "SecurityError"].includes(error.name))
    return "blocked: allow it in the site settings";
  return error instanceof Error ? error.message : String(error);
}
