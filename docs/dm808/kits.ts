// Sound presets of the 808 panel: a position for voice knobs (0 = fully left, 1 = fully right); a knob a preset leaves
// out takes its power-on position (state.ts INITIAL_KNOBS). Master volume is never part of a preset, so choosing one
// does not change the listening level. The values are style settings in the direction each name describes (long or
// short bass drum decay, tuned toms, bright or dark cymbal), not documented settings of a particular record or artist.
// VERIFIED: checkKit rejects a preset naming an unknown knob or a value outside 0..1 at load, the load also stops when a
// pattern style has no sound preset group, and tests/docs/dm808.py checks that choosing a preset sets its knobs and that
// every pattern group is among the sound preset groups.
import { PATTERNS808 } from './patterns.js';
import { INITIAL_KNOBS, type Knob } from './state.js';

export interface Kit808 { group: string; name: string; knobs: Partial<Record<Knob, number>>; user?: boolean }
const kit = (group: string, name: string, knobs: Partial<Record<Knob, number>>): Kit808 => ({ group, name, knobs });

// Grouped by the pattern styles of patterns.ts, so every style has sound presets under its own name; Classic and
// Percussion hold the general ones.
export const KITS808: Kit808[] = [
  kit('Classic', 'Power-on', {}),
  kit('Classic', 'Tight', { bdDecay: .3, sdSnappy: .65, ohDecay: .3, cyDecay: .35 }),
  kit('Classic', 'Accented', { accent: .85, bdLevel: .85, sdLevel: .85 }),
  kit('Electro', 'Electro punch', { bdDecay: .45, bdTone: .65, sdTone: .6, sdSnappy: .75, cpLevel: .9, cbLevel: .75 }),
  kit('Electro', 'Bright', { bdTone: .8, sdTone: .8, sdSnappy: .85, cyTone: .9, ohDecay: .45, chLevel: .9 }),
  kit('Electro', 'Bass', { bdDecay: .85, bdTone: .45, bdLevel: 1, accent: .7, ltTuning: .3, mtTuning: .4, htTuning: .5 }),
  kit('Hip-hop', 'Long boom', { bdDecay: .95, bdTone: .3, bdLevel: .9, sdTone: .35, chLevel: .7 }),
  kit('Hip-hop', 'Dusty', { bdDecay: .7, bdTone: .2, sdTone: .25, sdSnappy: .35, chLevel: .6, ohDecay: .25 }),
  kit('Hip-hop', 'Sub', { bdDecay: 1, bdTone: .1, bdLevel: 1, accent: .35, sdLevel: .7 }),
  kit('Trap', 'Trap long kick', { bdDecay: 1, bdTone: .15, bdLevel: 1, accent: .4, sdLevel: .7, cpLevel: .9, rsLevel: .7, chLevel: .75, ohDecay: .2 }),
  kit('Trap', 'Trap crisp', { bdDecay: .85, bdTone: .3, bdLevel: .95, sdTone: .65, sdSnappy: .85, cpLevel: .85, chLevel: .9, ohLevel: .7, ohDecay: .15 }),
  kit('Miami bass', 'Miami boom', { bdDecay: 1, bdTone: .25, bdLevel: 1, accent: .75, sdSnappy: .7, cpLevel: .9, chLevel: .85 }),
  kit('Miami bass', 'Miami cowbell', { bdDecay: .9, bdTone: .35, bdLevel: .95, accent: .65, cpLevel: .85, cbLevel: .85, chLevel: .8 }),
  kit('R&B', 'Slow jam', { bdDecay: .75, bdTone: .3, bdLevel: .85, accent: .35, sdLevel: .7, sdTone: .3, sdSnappy: .4, rsLevel: .7, chLevel: .6 }),
  kit('R&B', 'Quiet storm', { bdDecay: .65, bdTone: .25, accent: .3, rsLevel: .75, chLevel: .55, cyLevel: .55, cyTone: .3, cyDecay: .8 }),
  kit('House', '808 house', { bdDecay: .55, bdTone: .55, bdLevel: .9, cpLevel: .9, chLevel: .8, ohLevel: .75, ohDecay: .4 }),
  kit('House', 'Deep house', { bdDecay: .65, bdTone: .35, bdLevel: .85, rsLevel: .75, cpLevel: .7, chLevel: .65, ohLevel: .7, ohDecay: .55 }),
  kit('Latin', 'Conga set', { bdDecay: .45, bdLevel: .75, ltTuning: .4, mtTuning: .55, htTuning: .7, ltLevel: .85, mtLevel: .85, htLevel: .85, rsLevel: .8, cpLevel: .75, cbLevel: .75 }),
  kit('Latin', 'Bossa soft', { bdDecay: .45, bdTone: .4, bdLevel: .7, accent: .35, rsLevel: .75, chLevel: .6 }),
  kit('Pop and funk', 'Funk tight', { bdDecay: .35, bdTone: .55, sdLevel: .85, sdTone: .55, sdSnappy: .7, chLevel: .85, ohDecay: .3 }),
  kit('Pop and funk', 'Synth pop', { bdDecay: .6, sdTone: .65, sdSnappy: .75, cpLevel: .85, chLevel: .75 }),
  kit('Pop and funk', 'One drop', { bdDecay: .7, bdTone: .3, bdLevel: .85, accent: .4, rsLevel: .9, chLevel: .65 }),
  kit('Fills', 'Tom fills', { ltTuning: .3, mtTuning: .5, htTuning: .7, ltLevel: .9, mtLevel: .9, htLevel: .9, sdSnappy: .65 }),
  kit('Percussion', 'Low toms', { ltTuning: .15, mtTuning: .3, htTuning: .45, ltLevel: .9, mtLevel: .9, htLevel: .9 }),
  kit('Percussion', 'High toms', { ltTuning: .65, mtTuning: .8, htTuning: .95 }),
  kit('Percussion', 'Dark cymbal', { cyTone: .1, cyDecay: .85, cyLevel: .7, ohDecay: .6 }),
];

/** Throws unless every knob is a voice knob (not the master volume) positioned within 0..1. */
export function checkKit(entry: Kit808): Kit808 {
  if (typeof entry.name !== 'string' || !entry.name) throw new Error('A sound preset has no name');
  for (const [id, value] of Object.entries(entry.knobs ?? {}))
    if (!(id in INITIAL_KNOBS) || id === 'volume' || !(typeof value === 'number' && value >= 0 && value <= 1))
      throw new Error(`Sound preset "${entry.name}": knob ${id}`);
  return entry;
}
for (const entry of KITS808) checkKit(entry);
// Every pattern style has sound presets under its own name, so a pattern always has a kit of its style to go with it.
const kitGroups = new Set(KITS808.map(entry => entry.group));
for (const {group} of PATTERNS808) if (!kitGroups.has(group)) throw new Error(`No sound preset for the pattern style "${group}"`);
/** Every voice knob a preset sets, unlisted ones at their power-on position. */
export const kitKnobs = (entry: Kit808) => {
  const { volume: _volume, ...voices } = INITIAL_KNOBS;
  return { ...voices, ...entry.knobs } as Record<Exclude<Knob, 'volume'>, number>;
};
