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

// Grouped by the pattern styles of patterns.js, so every style has sound presets under its own name (checked at
// load by docs/dm909/main.tsx).
export const KITS = [
  kit("Factory", "Power-on settings", {}),

  kit("Classic trance", "Classic trance", { bdTune: 0.35, bdAttack: 0.7, bdDecay: 0.75, bdLevel: 0.9, hcLevel: 0.7, chDecay: 0.3, ohDecay: 0.45, sdSnappy: 0.6 }),

  kit("Uplifting trance", "Uplifting trance", { bdTune: 0.4, bdAttack: 0.6, bdDecay: 0.65, bdLevel: 0.9, hcLevel: 0.8, hhLevel: 0.7, chDecay: 0.35, ohDecay: 0.55, rdLevel: 0.55, crLevel: 0.7 }),
  kit("Uplifting trance", "Euro trance punch", { bdTune: 0.5, bdAttack: 0.8, bdDecay: 0.55, bdLevel: 0.95, sdTune: 0.55, sdTone: 0.6, sdSnappy: 0.7, hcLevel: 0.8, ohDecay: 0.4 }),

  kit("Progressive trance", "Progressive deep", { bdTune: 0.3, bdAttack: 0.4, bdDecay: 0.7, hcLevel: 0.6, rsLevel: 0.6, hhLevel: 0.6, chDecay: 0.25, ohDecay: 0.35 }),

  kit("Dream trance", "Dream trance soft", { bdTune: 0.35, bdAttack: 0.35, bdDecay: 0.6, bdLevel: 0.8, sdTone: 0.35, sdSnappy: 0.45, hhLevel: 0.6, ohDecay: 0.6, rdLevel: 0.6 }),

  kit("Psy and Goa trance", "Psy trance tight", { bdTune: 0.55, bdAttack: 0.85, bdDecay: 0.2, chDecay: 0.15, ohDecay: 0.3, hcLevel: 0.65, rdLevel: 0.5 }),
  kit("Psy and Goa trance", "Goa trance", { bdTune: 0.45, bdAttack: 0.75, bdDecay: 0.3, chDecay: 0.2, ohDecay: 0.4, rdTune: 0.6, rdLevel: 0.6, hcLevel: 0.7 }),

  kit("Acid", "Acid trance", { bdTune: 0.4, bdAttack: 0.65, bdDecay: 0.6, chDecay: 0.25, ohDecay: 0.5, hcLevel: 0.75, rsLevel: 0.7 }),
  kit("Acid", "Acid techno", { bdTune: 0.4, bdAttack: 0.8, bdDecay: 0.5, chDecay: 0.2, ohDecay: 0.35, hcLevel: 0.8, rsLevel: 0.7 }),

  kit("Hard trance", "Hard trance", { bdTune: 0.45, bdAttack: 0.9, bdDecay: 0.8, bdLevel: 1, hcLevel: 0.85, sdSnappy: 0.8, chDecay: 0.3, ohDecay: 0.45, crLevel: 0.8 }),

  kit("Tech trance", "Tech trance", { bdTune: 0.45, bdAttack: 0.75, bdDecay: 0.45, rsLevel: 0.8, chDecay: 0.2, ohDecay: 0.35, hcLevel: 0.7 }),

  kit("Detroit techno", "Detroit low kick", { bdTune: 0.25, bdAttack: 0.5, bdDecay: 0.65, hcLevel: 0.75, chDecay: 0.3, ohDecay: 0.45, rsLevel: 0.7 }),
  kit("Detroit techno", "Detroit warehouse", { bdTune: 0.3, bdDecay: 0.55, rdLevel: 0.7, rsLevel: 0.75, ltTune: 0.3, ltDecay: 0.9, ltLevel: 0.9 }),
  kit("Detroit techno", "Techno percussion tom", { bdTune: 0.35, bdDecay: 0.6, ohDecay: 0.3, ltTune: 0.15, ltDecay: 1, ltLevel: 1 }),

  kit("Berlin and minimal techno", "Berlin rolling", { bdTune: 0.3, bdAttack: 0.55, bdDecay: 0.85, chDecay: 0.2, ohDecay: 0.3, rdLevel: 0.7, hcLevel: 0.6 }),
  kit("Berlin and minimal techno", "Minimal click", { bdTune: 0.55, bdAttack: 0.9, bdDecay: 0.25, bdLevel: 0.85, rsLevel: 0.8, chDecay: 0.1, ohDecay: 0.2, hcLevel: 0.5 }),
  kit("Berlin and minimal techno", "Dark techno short kick", { bdTune: 0.3, bdAttack: 0.7, bdDecay: 0.3, rdLevel: 0.7, rdTune: 0.45, chDecay: 0.25, ohDecay: 0.7 }),
  kit("Berlin and minimal techno", "Tribal techno toms", { bdTune: 0.35, bdDecay: 0.6, ltTune: 0.3, ltDecay: 0.85, ltLevel: 0.9, mtTune: 0.45, mtDecay: 0.8, mtLevel: 0.85, htTune: 0.6, htDecay: 0.75, htLevel: 0.8, rsLevel: 0.8 }),

  kit("Hard techno and schranz", "Peak-time techno", { bdTune: 0.35, bdAttack: 0.75, bdDecay: 0.65, hcLevel: 0.8, rdLevel: 0.75, chDecay: 0.25, ohDecay: 0.4, crLevel: 0.75 }),
  kit("Hard techno and schranz", "Hard techno", { bdTune: 0.4, bdAttack: 1, bdDecay: 0.5, bdLevel: 1, hcLevel: 0.9, chDecay: 0.2, ohDecay: 0.3, rdLevel: 0.8 }),
  kit("Hard techno and schranz", "Schranz tight", { bdTune: 0.55, bdAttack: 1, bdDecay: 0.35, bdLevel: 1, sdTune: 0.7, hhLevel: 0.9, chDecay: 0.05, ohDecay: 0.15, rsLevel: 0.9, hcLevel: 0.85 }),
  kit("Hard techno and schranz", "Industrial", { bdTune: 0.35, bdAttack: 1, bdDecay: 0.75, bdLevel: 1, sdTune: 0.3, sdTone: 0.8, sdSnappy: 1, hcLevel: 0.9, ltTune: 0.2, ltDecay: 1 }),

  kit("Dub and deep techno", "Dub techno soft", { bdTune: 0.25, bdAttack: 0.3, bdDecay: 0.7, bdLevel: 0.8, hhLevel: 0.55, chDecay: 0.3, ohDecay: 0.5, rsLevel: 0.55, hcLevel: 0.5 }),
  kit("Dub and deep techno", "Deep techno", { bdTune: 0.3, bdAttack: 0.45, bdDecay: 0.75, bdLevel: 0.85, rsLevel: 0.65, hhLevel: 0.55, chDecay: 0.25, ohDecay: 0.4, rdLevel: 0.6, hcLevel: 0.55 }),

  kit("Hardcore and gabber", "Gabber long kick", { bdTune: 0.55, bdAttack: 1, bdDecay: 1, bdLevel: 1, chDecay: 0.2, ohDecay: 0.3, hcLevel: 0.8 }),
  kit("Hardcore and gabber", "Hardcore punch", { bdTune: 0.5, bdAttack: 1, bdDecay: 0.6, bdLevel: 1, sdTone: 0.7, sdSnappy: 0.85, hcLevel: 0.85, chDecay: 0.15, ohDecay: 0.3, crLevel: 0.8 }),

  kit("House and Chicago", "Chicago house", { bdTune: 0.45, bdAttack: 0.5, bdDecay: 0.45, hcLevel: 0.8, chDecay: 0.3, ohDecay: 0.5, rsLevel: 0.7 }),
  kit("House and Chicago", "House, after the DJ-808 tutorial", { bdLevel: 0.4, bdAttack: 0.17, bdDecay: 0.15, bdTune: 0.5, hcLevel: 0.5, hhLevel: 0.6, chDecay: 0.18, ohDecay: 0.29 }),
  kit("House and Chicago", "Big room, after the DJ-808 tutorial", { bdLevel: 0.5, bdAttack: 0.3, bdDecay: 0.4, hcLevel: 0.48 }),
  kit("House and Chicago", "Moombahton, after the DJ-808 tutorial", { bdLevel: 0.6, bdTune: 0.6, bdAttack: 0.43, bdDecay: 0.31, sdLevel: 0.68, sdTune: 0.73, hhLevel: 0.68, chDecay: 0.27 }),

  kit("Electro and breaks", "Electro snap", { bdTune: 0.3, bdDecay: 0.8, sdTone: 0.7, sdSnappy: 1, hcLevel: 0.85, chDecay: 0.2 }),
  kit("Electro and breaks", "Breakbeat", { bdTune: 0.45, bdAttack: 0.7, bdDecay: 0.4, sdTune: 0.55, sdTone: 0.6, sdSnappy: 0.75, sdLevel: 0.9, chDecay: 0.25, ohDecay: 0.45, rdLevel: 0.6 }),

  kit("Breakdowns and intros", "Breakdown long tails", { bdAttack: 0.4, bdDecay: 0.9, ohDecay: 0.9, crLevel: 0.85, crTune: 0.45, rdLevel: 0.7 }),

  kit("Builds", "Build snare roll", { bdDecay: 0.4, sdTune: 0.6, sdTone: 0.65, sdSnappy: 0.85, sdLevel: 0.9, hcLevel: 0.75, crTune: 0.5, crLevel: 0.85 }),

  kit("Fills", "Trance tom fills", { ltTune: 0.35, ltDecay: 0.7, ltLevel: 0.8, mtTune: 0.5, mtDecay: 0.7, mtLevel: 0.8, htTune: 0.65, htDecay: 0.7, htLevel: 0.8 }),
];
