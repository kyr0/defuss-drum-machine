// Rows in score.js `tracks` order (its MIDI notes drive the voices); `rom` names the sample ROM a row needs.
export const ROWS: { name: string; short: string; rom?: "hihat" | "crash" | "ride" }[] = [
  { name: "Bass drum", short: "BD" },
  { name: "Snare drum", short: "SD" },
  { name: "Low tom", short: "LT" },
  { name: "Mid tom", short: "MT" },
  { name: "High tom", short: "HT" },
  { name: "Rim shot", short: "RS" },
  { name: "Hand clap", short: "CP" },
  { name: "Closed hat", short: "CH", rom: "hihat" },
  { name: "Open hat", short: "OH", rom: "hihat" },
  { name: "Crash", short: "CR", rom: "crash" },
  { name: "Ride", short: "RD", rom: "ride" },
];
// Panel columns left to right. Knob ids are the engine's normalized controls (src/types.ts KNOBS); the third value is
// the voice board's power-on setting (vendor/lemus/tr909/core/voiceboard.h, struct Controls).
export type Knob = [id: string, label: string, value: number];
export const VOICES: { name: string; rows: number[]; knobs: Knob[] }[] = [
  { name: "Bass drum", rows: [0], knobs: [["bdTune", "Tune", 0.5], ["bdLevel", "Level", 0.75], ["bdAttack", "Attack", 0.5], ["bdDecay", "Decay", 0.5]] },
  { name: "Snare drum", rows: [1], knobs: [["sdTune", "Tune", 0.5], ["sdLevel", "Level", 0.75], ["sdTone", "Tone", 0.5], ["sdSnappy", "Snappy", 0.5]] },
  { name: "Low tom", rows: [2], knobs: [["ltTune", "Tune", 0.5], ["ltLevel", "Level", 0.75], ["ltDecay", "Decay", 0.5]] },
  { name: "Mid tom", rows: [3], knobs: [["mtTune", "Tune", 0.5], ["mtLevel", "Level", 0.75], ["mtDecay", "Decay", 0.5]] },
  { name: "High tom", rows: [4], knobs: [["htTune", "Tune", 0.5], ["htLevel", "Level", 0.75], ["htDecay", "Decay", 0.5]] },
  { name: "Rim shot", rows: [5], knobs: [["rsLevel", "Level", 0.75]] },
  { name: "Hand clap", rows: [6], knobs: [["hcLevel", "Level", 0.75]] },
  { name: "Hi-hat", rows: [7, 8], knobs: [["hhLevel", "Level", 0.75], ["chDecay", "CH decay", 0.5], ["ohDecay", "OH decay", 0.5]] },
  { name: "Crash", rows: [9], knobs: [["crLevel", "Level", 0.75], ["crTune", "Tune", 0.5]] },
  { name: "Ride", rows: [10], knobs: [["rdLevel", "Level", 0.75], ["rdTune", "Tune", 0.5]] },
];
export const STEPS = 16;
