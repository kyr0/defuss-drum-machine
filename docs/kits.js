// Sound presets: a position for every voice knob (0 = fully left, 1 = fully right); a knob a preset leaves out takes
// its power-on position. Master volume is never part of a preset, so choosing one does not change the listening level.
//
// Sources. VERIFIED: (read 2026-12-06) a web search found few concrete 909 knob values; these presets use the ones below
// and otherwise set the knobs in the direction the sources describe:
// - The instrument maker's tutorial "Creating Beats for Dance Styles" for its DJ-808 controller (its articles site,
//   post 2934), for that controller's 909 voices on a 0-100 scale: house kick trim 40 attack 17 decay 15 tune 50, clap trim 50, closed hat trim 66 decay 18, open hat
//   trim 52 decay 29; big-room kick trim 50 attack 30 decay 40, clap trim 48; moombahton kick trim 60 tune 60 attack
//   43 decay 31, snare trim 68 tune 73, closed hat trim 68 decay 27. The DJ-808 recreates the 909 in software, so these
//   positions are approximations on the original's knobs.
// - Attack Magazine, "Belleville Techno": a Detroit kick "pitched quite low"; "Dark Techno Rumble": a short kick decay.
// - MusicRadar (Computer Music), techno groove on a 909 emulation: open hat decay shortened, a low tom with its tune
//   lowered, decay maximised and level cranked as percussion.
// - The instrument maker's article on designing custom drums for its software 909: snare Snappy all the way up, hat
//   decay down slightly.
// - Gabber and hardcore write-ups (Renoise forum, The Hardcore Overdogs): start from a long-decay 909 kick, then
//   overdrive it; this page has no overdrive, so the gabber kit only sets the long, hard kick.
// Every other value is a style setting in the direction of those descriptions, not a documented artist setting.
const kit = (group, name, knobs) => ({ group, name, knobs });

export const KITS = [
  kit("Factory", "Power-on settings", {}),

  kit("Trance", "Classic trance", { bdTune: 0.35, bdAttack: 0.7, bdDecay: 0.75, bdLevel: 0.9, hcLevel: 0.7, chDecay: 0.3, ohDecay: 0.45, sdSnappy: 0.6 }),
  kit("Trance", "Uplifting trance", { bdTune: 0.4, bdAttack: 0.6, bdDecay: 0.65, bdLevel: 0.9, hcLevel: 0.8, hhLevel: 0.7, chDecay: 0.35, ohDecay: 0.55, rdLevel: 0.55, crLevel: 0.7 }),
  kit("Trance", "Euro trance punch", { bdTune: 0.5, bdAttack: 0.8, bdDecay: 0.55, bdLevel: 0.95, sdTune: 0.55, sdTone: 0.6, sdSnappy: 0.7, hcLevel: 0.8, ohDecay: 0.4 }),
  kit("Trance", "Progressive deep", { bdTune: 0.3, bdAttack: 0.4, bdDecay: 0.7, hcLevel: 0.6, rsLevel: 0.6, hhLevel: 0.6, chDecay: 0.25, ohDecay: 0.35 }),
  kit("Trance", "Psy trance tight", { bdTune: 0.55, bdAttack: 0.85, bdDecay: 0.2, chDecay: 0.15, ohDecay: 0.3, hcLevel: 0.65, rdLevel: 0.5 }),
  kit("Trance", "Goa trance", { bdTune: 0.45, bdAttack: 0.75, bdDecay: 0.3, chDecay: 0.2, ohDecay: 0.4, rdTune: 0.6, rdLevel: 0.6, hcLevel: 0.7 }),
  kit("Trance", "Acid trance", { bdTune: 0.4, bdAttack: 0.65, bdDecay: 0.6, chDecay: 0.25, ohDecay: 0.5, hcLevel: 0.75, rsLevel: 0.7 }),
  kit("Trance", "Hard trance", { bdTune: 0.45, bdAttack: 0.9, bdDecay: 0.8, bdLevel: 1, hcLevel: 0.85, sdSnappy: 0.8, chDecay: 0.3, ohDecay: 0.45, crLevel: 0.8 }),
  kit("Trance", "Dream trance soft", { bdTune: 0.35, bdAttack: 0.35, bdDecay: 0.6, bdLevel: 0.8, sdTone: 0.35, sdSnappy: 0.45, hhLevel: 0.6, ohDecay: 0.6, rdLevel: 0.6 }),
  kit("Trance", "Tech trance", { bdTune: 0.45, bdAttack: 0.75, bdDecay: 0.45, rsLevel: 0.8, chDecay: 0.2, ohDecay: 0.35, hcLevel: 0.7 }),
  kit("Trance", "Breakdown long tails", { bdAttack: 0.4, bdDecay: 0.9, ohDecay: 0.9, crLevel: 0.85, crTune: 0.45, rdLevel: 0.7 }),
  kit("Trance", "Trance tom fills", { ltTune: 0.35, ltDecay: 0.7, ltLevel: 0.8, mtTune: 0.5, mtDecay: 0.7, mtLevel: 0.8, htTune: 0.65, htDecay: 0.7, htLevel: 0.8 }),

  kit("Techno", "Detroit low kick", { bdTune: 0.25, bdAttack: 0.5, bdDecay: 0.65, hcLevel: 0.75, chDecay: 0.3, ohDecay: 0.45, rsLevel: 0.7 }),
  kit("Techno", "Detroit warehouse", { bdTune: 0.3, bdDecay: 0.55, rdLevel: 0.7, rsLevel: 0.75, ltTune: 0.3, ltDecay: 0.9, ltLevel: 0.9 }),
  kit("Techno", "Techno percussion tom", { bdTune: 0.35, bdDecay: 0.6, ohDecay: 0.3, ltTune: 0.15, ltDecay: 1, ltLevel: 1 }),
  kit("Techno", "Berlin rolling", { bdTune: 0.3, bdAttack: 0.55, bdDecay: 0.85, chDecay: 0.2, ohDecay: 0.3, rdLevel: 0.7, hcLevel: 0.6 }),
  kit("Techno", "Minimal click", { bdTune: 0.55, bdAttack: 0.9, bdDecay: 0.25, bdLevel: 0.85, rsLevel: 0.8, chDecay: 0.1, ohDecay: 0.2, hcLevel: 0.5 }),
  kit("Techno", "Dark techno short kick", { bdTune: 0.3, bdAttack: 0.7, bdDecay: 0.3, rdLevel: 0.7, rdTune: 0.45, chDecay: 0.25, ohDecay: 0.7 }),
  kit("Techno", "Peak-time techno", { bdTune: 0.35, bdAttack: 0.75, bdDecay: 0.65, hcLevel: 0.8, rdLevel: 0.75, chDecay: 0.25, ohDecay: 0.4, crLevel: 0.75 }),
  kit("Techno", "Hard techno", { bdTune: 0.4, bdAttack: 1, bdDecay: 0.5, bdLevel: 1, hcLevel: 0.9, chDecay: 0.2, ohDecay: 0.3, rdLevel: 0.8 }),
  kit("Techno", "Schranz tight", { bdTune: 0.55, bdAttack: 1, bdDecay: 0.35, bdLevel: 1, sdTune: 0.7, hhLevel: 0.9, chDecay: 0.05, ohDecay: 0.15, rsLevel: 0.9, hcLevel: 0.85 }),
  kit("Techno", "Acid techno", { bdTune: 0.4, bdAttack: 0.8, bdDecay: 0.5, chDecay: 0.2, ohDecay: 0.35, hcLevel: 0.8, rsLevel: 0.7 }),
  kit("Techno", "Dub techno soft", { bdTune: 0.25, bdAttack: 0.3, bdDecay: 0.7, bdLevel: 0.8, hhLevel: 0.55, chDecay: 0.3, ohDecay: 0.5, rsLevel: 0.55, hcLevel: 0.5 }),
  kit("Techno", "Industrial", { bdTune: 0.35, bdAttack: 1, bdDecay: 0.75, bdLevel: 1, sdTune: 0.3, sdTone: 0.8, sdSnappy: 1, hcLevel: 0.9, ltTune: 0.2, ltDecay: 1 }),
  kit("Techno", "Tribal techno toms", { bdTune: 0.35, bdDecay: 0.6, ltTune: 0.3, ltDecay: 0.85, ltLevel: 0.9, mtTune: 0.45, mtDecay: 0.8, mtLevel: 0.85, htTune: 0.6, htDecay: 0.75, htLevel: 0.8, rsLevel: 0.8 }),
  kit("Techno", "Gabber long kick", { bdTune: 0.55, bdAttack: 1, bdDecay: 1, bdLevel: 1, chDecay: 0.2, ohDecay: 0.3, hcLevel: 0.8 }),

  kit("House and more", "House, after the DJ-808 tutorial", { bdLevel: 0.4, bdAttack: 0.17, bdDecay: 0.15, bdTune: 0.5, hcLevel: 0.5, hhLevel: 0.6, chDecay: 0.18, ohDecay: 0.29 }),
  kit("House and more", "Big room, after the DJ-808 tutorial", { bdLevel: 0.5, bdAttack: 0.3, bdDecay: 0.4, hcLevel: 0.48 }),
  kit("House and more", "Moombahton, after the DJ-808 tutorial", { bdLevel: 0.6, bdTune: 0.6, bdAttack: 0.43, bdDecay: 0.31, sdLevel: 0.68, sdTune: 0.73, hhLevel: 0.68, chDecay: 0.27 }),
  kit("House and more", "Chicago house", { bdTune: 0.45, bdAttack: 0.5, bdDecay: 0.45, hcLevel: 0.8, chDecay: 0.3, ohDecay: 0.5, rsLevel: 0.7 }),
  kit("House and more", "Electro snap", { bdTune: 0.3, bdDecay: 0.8, sdTone: 0.7, sdSnappy: 1, hcLevel: 0.85, chDecay: 0.2 }),
];
