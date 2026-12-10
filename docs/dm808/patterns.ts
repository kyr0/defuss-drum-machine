// Pattern presets of the 808 panel, as the 909 page has them: typical grooves grouped by style, then fills. Choosing one
// writes it into the rhythm memory (main.tsx), so the board's own sequencer plays it and the panel keys edit it further.
// Why write the memory instead of playing the preset from the page: the controller is the sequencer on this machine,
// so a preset then behaves like any rhythm the player wrote, with its variations, fills, tracks and the WAV render.
//
// One string per instrument, keyed by the strip's short name (x = hit); rows left out are empty. A row of two parts
// ("first|second") fills the 2nd part as well. LC, MC, HC, CL and MA name the conga, claves and maracas: they play on
// the tom, rim shot and hand clap channels and set that channel's selector switch, as the switch decides which of the
// two circuits sounds. A preset without a pre-scale index plays 16th notes (index 2, panel position 3); index 0 gives
// 8th-note triplets (12 steps to a bar), 1 16th-note triplets (24) and 3 32nd notes (32), as the panel's chart counts.
//
// Tempos are each style's convention and the grooves are this project's own starting points, not transcriptions of a
// record. Fills carry no tempo (bpm null): choosing one keeps the tempo that is playing. VERIFIED: checkFactory below
// rejects a malformed row, rows of unequal length, a tom and a conga row on one channel, a closed and an open hi-hat on
// one step and two presets with the same steps, at load; tests/docs/dm808.py chooses presets and reads them back from
// the rhythm memory.
import { STRIP_BITS, STRIPS, type Strip, type Switch } from './state.js';

export interface Pattern808Preset {
  group: string;
  name: string;
  /** Tempo in BPM, or null to keep the tempo that is playing. */
  bpm: number | null;
  /** Pre-scale index 0–3 (8th triplets, 16th triplets, 16ths, 32nds); 16ths when left out. */
  prescale?: number;
  rows: Record<string, string>;
  user?: boolean;
}

const K = 'x...x...x...x...'; // four on the floor
const B24 = '....x.......x...'; // beats 2 and 4
const B4 = '............x...'; // beat 4
const E = 'x.x.x.x.x.x.x.x.'; // 8ths
const S = 'xxxxxxxxxxxxxxxx'; // 16ths
const O = '..x...x...x...x.'; // offbeat 8ths
const SO = '.x.x.x.x.x.x.x.x'; // the 16ths between the 8ths
const ONE = 'x...............';
const NONE = '................';
const K3 = 'x...x...x.......'; // kick for three beats, leaving the fourth to the fill
const C3 = '....x...........';
const two = (first: string, second = first) => first + '|' + second;

type Entry = [name: string, bpm: number, rows: Record<string, string>, prescale?: number];
const style = (group: string, list: Entry[]): Pattern808Preset[] =>
  list.map(([name, bpm, rows, prescale]) => ({group, name, bpm, rows, ...(prescale === undefined ? {} : {prescale})}));
const fills = (list: [string, Record<string, string>][]): Pattern808Preset[] =>
  list.map(([name, rows]) => ({group: 'Fills', name, bpm: null, rows}));

export const PATTERNS808: Pattern808Preset[] = [
  ...style('Electro', [
    ['Electro funk', 120, {AC: K, BD: 'x.....x...x.....', SD: B24, CP: B24, CH: E}],
    ['Robot walk', 116, {BD: 'x..x..x...x..x..', SD: B24, CH: S}],
    ['Cowbell electro', 124, {BD: 'x.....x.x.......', CP: B24, CH: E, CB: '...x..x....x..x.'}],
    ['Breakdance', 110, {BD: 'x.....x...x..x..', SD: '....x..x.x..x...', CH: E}],
    ['Electro toms', 122, {BD: 'x.....x...x.....', CP: B24, CH: E, MT: '.......x........', LT: '..............x.'}],
    ['Clap roll', 126, {BD: 'x.....x...x.....', CP: '....x.......x.xx', CH: 'x.x.x.x.x.x.x...'}],
  ]),
  ...style('Hip-hop', [
    ['Boom bap', 90, {BD: 'x.........x.....', SD: B24, CH: E}],
    ['Old school', 98, {BD: 'x......xx.....x.', SD: B24, CP: B24, CH: E}],
    ['Laid-back', 86, {BD: 'x..x......x..x..', SD: B24, CH: 'x.x.x.x.x.x.x...', OH: '..............x.'}],
    ['Rim groove', 92, {BD: 'x......x..x.....', RS: B24, CH: S}],
    ['Long kick', 84, {BD: 'x.......x.x.....', CP: B24, CH: E, CY: ONE}],
    ['Bounce', 96, {BD: 'x..x..x...x.....', SD: B24, CH: SO}],
  ]),
  ...style('Trap', [
    ['Trap', 140, {BD: two('x.............x.', '....x...........'), CP: two(NONE, ONE),
      CH: two('x...x...x...x...', 'x...x...x.x.xxxx')}, 3],
    ['Trap rolls', 140, {BD: two('x.......x.......', '......x.....x...'), CP: two(NONE, ONE),
      CH: two('x.x.x.x.xxxxx.x.', 'x.x.x.x.x.x.xxxx')}, 3],
    ['Trap open hats', 140, {BD: two('x...........x...', '......x.........'), CP: two(NONE, ONE),
      CH: two('x...x.......x...', 'x...x...x.......'), OH: two('........x.......', '............x...')}, 3],
    ['Trap triplet hats', 140, {BD: two('x.........x.', '......x.....'), CP: two('............', 'x...........'),
      CH: two('x.x.x.x.x.x.', 'x.x.x.xxxxxx')}, 1],
    ['Half-time', 140, {BD: two('x.......x.......', '..........x.....'), SD: two(NONE, ONE),
      RS: two('......x.........', '......x.....x...'), CH: two('x...x...x...x...')}, 3],
  ]),
  ...style('Miami bass', [
    ['Miami bass', 130, {AC: B24, BD: 'x.....x...x.....', CP: B24, CH: S}],
    ['Booty bounce', 128, {BD: 'x..x..x...x..x..', CP: B24, CH: E, CB: O}],
    ['Bass roll', 132, {BD: 'x.....x...x.xxxx', CP: B24, CH: E}],
    ['Tom bass', 126, {BD: 'x.....x...x.....', CP: B24, CH: E, LT: '...x.......x....', HT: '.......x........'}],
  ]),
  ...style('R&B', [
    ['Slow jam triplets', 66, {BD: 'x.....x.x...', SD: '...x.....x..', CH: 'xxxxxxxxxxxx'}, 0],
    ['Swing', 92, {BD: two('x.........x.', '......x.....'), SD: two('......x.....'), CH: two('x.xx.xx.xx.x')}, 1],
    ['New jack swing', 104, {BD: two('x.....x..x..', '..x...x.....'), SD: two('......x.....', '......x..x..'),
      CH: two('x.xx.xx.xx.x')}, 1],
    ['Quiet storm', 72, {BD: 'x......x..x.....', RS: B24, CH: E}],
    ['Ballad', 68, {BD: 'x.......x.x.....', SD: B24, CP: B24, CH: E, CY: ONE}],
  ]),
  ...style('House', [
    ['808 house', 122, {BD: K, CP: B24, CH: SO, OH: O}],
    ['Deep house', 120, {BD: K, RS: '...x.......x....', CP: B4, OH: O}],
    ['Disco', 120, {BD: K, SD: B24, OH: O, CH: K}],
    ['Cowbell house', 124, {BD: K, CP: B24, CB: '..x..x..x..x..x.', CH: SO}],
    ['Warehouse', 126, {BD: K, CP: B24, CH: S, CY: ONE}],
  ]),
  ...style('Latin', [
    ['Son clave 3-2', 104, {CL: two('x.....x.....x...', '....x...x.......'), HC: two('......x.........'),
      LC: two('............x.x.'), BD: two('......x.....x...'), CB: two(K), MA: two(E)}],
    ['Rumba clave 3-2', 108, {CL: two('x.....x.......x.', '....x...x.......'), HC: two('......x.........'),
      LC: two('............x.x.'), BD: two('x.......x.......'), MA: two(E)}],
    ['Bossa nova', 128, {RS: two('x.....x.....x...', '....x.....x.....'), BD: two('x.....x.x.....x.'), CH: two(E)}],
    ['Cha-cha', 116, {CB: two(K), HC: two('............x.x.'), LC: two('..x.......x.....'), BD: two('x.......x.......'),
      CL: two('....x...x.......', 'x.....x.....x...')}],
    ['Samba', 100, {AC: two('....x.......x...'), BD: two('x..xx..xx..xx..x'), MA: two(S), CB: two('x.x..x.x..x.x...'),
      HC: two('...x.......x....')}],
  ]),
  ...style('Pop and funk', [
    ['Funk', 100, {BD: 'x.x....x..x.....', SD: '....x.......x..x', CH: S}],
    ['Synth pop', 118, {BD: 'x.....x.x...x...', SD: B24, CP: B24, CH: E}],
    ['One drop', 76, {BD: '........x.......', RS: '........x.......', CH: E}],
    ['Shuffle', 96, {BD: 'x.....x.....', SD: '...x.....x..', CH: 'x.xx.xx.xx.x'}, 0],
  ]),
  ...fills([
    ['Fill: tom run', {BD: K3, CP: C3, HT: '............xx..', MT: '..............x.', LT: '...............x'}],
    ['Fill: toms down', {BD: K3, CP: C3, HT: '............x...', MT: '.............x..', LT: '..............xx'}],
    ['Fill: conga run', {BD: K3, CP: C3, HC: '............x.x.', MC: '.............x..', LC: '...............x'}],
    ['Fill: snare roll', {BD: 'x...x...........', SD: '........xxxxxxxx'}],
    ['Fill: snare 16ths', {BD: K, CP: B24, SD: '............xxxx'}],
    ['Fill: clap flurry', {BD: K, CP: '....x.......xxxx'}],
    ['Fill: cowbell', {BD: K3, CP: C3, CB: '............x.xx'}],
    ['Fill: rim roll', {BD: K, CP: B24, RS: '............xxxx'}],
    ['Fill: kick stutter', {BD: 'x...x...x...x.xx', CP: B24}],
    ['Fill: crash and stop', {BD: K3, SD: '..........xx....', CY: '............x...'}],
    ['Fill: accent build', {AC: '............xxxx', BD: K, SD: '............xxxx'}],
    ['Fill: open hat lift', {BD: K, CP: B24, OH: '..x...x...x.xxxx'}],
  ]),
];

// Row key → mask bit and strip; a conga, claves or maracas key also names its switch.
const KEYS = new Map<string, {bit: number; strip: Strip; alternative: boolean}>();
STRIPS.forEach((strip, index) => {
  KEYS.set(strip.short, {bit: STRIP_BITS[index], strip, alternative: false});
  if (strip.alternative) KEYS.set(strip.alternative[1].toUpperCase(), {bit: STRIP_BITS[index], strip, alternative: true});
});
const ROW = /^[x.]{1,16}(\|[x.]{1,16})?$/;

/** The step masks a preset writes, its pre-scale, and the selector switch of each channel it plays. Throws when the
 * preset is malformed: presets saved in the browser come from storage, so they are checked as factory ones are. */
export function presetParts(entry: Pattern808Preset) {
  if (typeof entry?.name !== 'string' || !entry.name) throw new Error('A pattern preset has no name');
  const fail = (why: string): never => { throw new Error(`Pattern preset "${entry.name}": ${why}`); };
  const prescale = entry.prescale ?? 2;
  if (![0, 1, 2, 3].includes(prescale)) fail('pre-scale');
  if (entry.bpm !== null && !(typeof entry.bpm === 'number' && entry.bpm >= 40 && entry.bpm <= 250)) fail('tempo');
  const rows = Object.entries(entry.rows ?? {});
  if (!rows.length) fail('no rows');
  let first: number[] = [], second: number[] = [], shape = '';
  const switches: Partial<Record<Switch, boolean>> = {};
  for (const [key, text] of rows) {
    const place = KEYS.get(key);
    if (!place || typeof text !== 'string' || !ROW.test(text)) return fail('row ' + key);
    const parts = text.split('|'), lengths = parts.map(part => part.length).join('|');
    if (!shape) [shape, first, second] = [lengths, Array(parts[0].length).fill(0), Array(parts[1]?.length ?? 0).fill(0)];
    if (lengths !== shape) fail('rows of different lengths');
    const alternative = place.strip.alternative;
    if (alternative) {
      if (switches[alternative[1]] === !place.alternative) fail(`${place.strip.short} and ${alternative[1].toUpperCase()} share a channel`);
      switches[alternative[1]] = place.alternative;
    }
    parts.forEach((part, index) => [...part].forEach((hit, step) => {
      if (hit === 'x') (index ? second : first)[step] |= 1 << place.bit;
    }));
  }
  return {first, second, prescale, switches};
}

/** The rows of one rhythm, keyed as presets key them; the bass drum row is always there, so the lengths are kept. */
export function presetRows(parts: number[][], switches: Record<Switch, boolean>) {
  const rows: Record<string, string> = {};
  STRIPS.forEach((strip, index) => {
    const bit = 1 << STRIP_BITS[index];
    if (strip.short !== 'BD' && !parts.some(steps => steps.some(mask => mask & bit))) return;
    const key = strip.alternative && switches[strip.alternative[1]] ? strip.alternative[1].toUpperCase() : strip.short;
    rows[key] = parts.filter((steps, part) => !part || steps.length)
      .map(steps => steps.map(mask => mask & bit ? 'x' : '.').join('')).join('|');
  });
  return rows;
}

/** Factory presets also never sound a closed and an open hi-hat on one step, and no two have the same steps. */
function checkFactory() {
  const names = new Set<string>(), steps = new Map<string, string>();
  const hats = (1 << STRIP_BITS[10]) | (1 << STRIP_BITS[11]);
  for (const entry of PATTERNS808) {
    const {first, second, prescale} = presetParts(entry);
    if ([...first, ...second].some(mask => (mask & hats) === hats)) throw new Error(`Pattern preset "${entry.name}": both hi-hats on one step`);
    const key = JSON.stringify([first, second, prescale]);
    if (names.has(entry.name) || steps.has(key)) throw new Error(`Pattern preset "${entry.name}" is there twice`);
    names.add(entry.name);
    steps.set(key, entry.name);
  }
}
checkFactory();
