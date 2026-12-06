// Preset patterns for the docs machine: 15 styles of 8 grooves from classic and dream trance to techno, then the
// breakdowns, builds and fills that go between them. One string of 16 steps per instrument (x = hit), keyed by the
// panel's short names; rows left out are empty. Each preset is a starting point the page edits in place, like a pattern
// memory on the hardware. app.js rejects a malformed row, a duplicate pattern and a closed and open hat on the same step
// (one voice on the 909).
//
// Breakdowns, builds and fills carry no tempo (bpm null): choosing one keeps the tempo that is playing, so a fill drops
// into a 145 BPM psy groove as well as into a 128 BPM progressive one.
//
// Tempos are each style's convention, not measurements. VERIFIED: (read 2026-12-06) the Detroit grooves follow Attack
// Magazine's "Belleville Techno": 120-125 BPM, four-on-the-floor, a simple clap and closed hats mainly on offbeats.
const K = "x...x...x...x..."; // four on the floor
const O = "..x...x...x...x."; // offbeat 8ths
const B24 = "....x.......x..."; // beats 2 and 4
const B4 = "............x..."; // beat 4
const E = "x.x.x.x.x.x.x.x."; // 8ths
const S = "xxxxxxxxxxxxxxxx"; // 16ths
const S3 = "xx.xxx.xxx.xxx.x"; // 16ths around the offbeats, so an open hat can ring there
const SO = ".x.x.x.x.x.x.x.x"; // the 16ths between the 8ths
const ONE = "x...............";

const style = (name, list) => list.map(([title, bpm, rows]) => ({ group: name, name: title, bpm, rows }));
const tempoFree = (name, list) => list.map(([title, rows]) => ({ group: name, name: title, bpm: null, rows }));
// Kick, offbeat hat and beat-two clap for the first three beats only, leaving the fourth beat free for a fill.
const K3 = "x...x...x.......";
const O3 = "..x...x...x.....";
const C3 = "....x...........";

export const PATTERNS = [
  ...style("Classic trance", [
    ["Classic trance offbeat", 138, { BD: K, CP: B24, OH: O }],
    ["Offbeat and 16th hats", 138, { BD: K, CP: B24, CH: S3, OH: O }],
    ["Offbeat with 8th ride", 138, { BD: K, CP: B24, OH: O, RD: E }],
    ["Clap and snare layer", 138, { BD: K, SD: B24, CP: B24, OH: O }],
    ["Rim drive", 137, { BD: K, CP: B24, RS: "...x..x....x..x.", OH: O }],
    ["Late clap", 136, { BD: K, CP: B4, CH: S3, OH: O }],
    ["Shuffled closed hats", 138, { BD: K, CP: B24, CH: "x..xx..xx..xx..x", OH: O }],
    ["Crash on the one", 138, { BD: K, CP: B24, CH: S3, OH: O, CR: ONE }],
  ]),
  ...style("Uplifting trance", [
    ["Uplifting 138", 138, { BD: K, CP: B24, CH: S3, OH: O, RD: O }],
    ["Uplifting with snare", 138, { BD: K, SD: B24, CP: B24, CH: S3, OH: O }],
    ["Uplifting 16th ride", 140, { BD: K, CP: B24, OH: O, RD: S }],
    ["Uplifting clap pickup", 138, { BD: K, CP: "....x.......x.x.", CH: S3, OH: O }],
    ["Uplifting gallop hats", 138, { BD: K, CP: B24, CH: "xx..xx..xx..xx..", OH: O }],
    ["Uplifting tom accents", 138, { BD: K, CP: B24, OH: O, MT: "..............x.", LT: "...............x" }],
    ["Uplifting anthem ride", 140, { BD: K, CP: B24, CH: S3, OH: O, RD: E, CR: ONE }],
    ["Euro trance", 140, { BD: K, SD: B24, CP: B24, CH: K, OH: O, CR: ONE }],
  ]),
  ...style("Progressive trance", [
    ["Progressive groove", 130, { BD: K, CP: B4, RS: "...x.....x....x.", CH: S3, OH: O }],
    ["Progressive rim lattice", 128, { BD: K, RS: "..x..x...x..x...", CH: S3, CP: B4 }],
    ["Progressive dotted hats", 130, { BD: K, CP: B24, CH: "x..x..x..x..x..x", RD: O }],
    ["Progressive toms", 130, { BD: K, OH: O, LT: "......x.......x.", MT: "...x.......x....", CP: B4 }],
    ["Progressive ride", 130, { BD: K, CP: B24, CH: S3, RD: O }],
    ["Progressive shuffle hats", 129, { BD: K, CP: B4, CH: "x.xx.xx.x.xx.xx." }],
    ["Balearic sunrise", 128, { BD: K, CP: B24, RS: "......x.......x.", OH: O, RD: E }],
    ["Progressive hypnotic", 130, { BD: K, CH: SO, OH: "..x.......x.....", RS: "..........x....." }],
  ]),
  ...style("Dream trance", [
    ["Dream trance", 137, { BD: K, SD: B24, OH: O, RD: K }],
    ["Dream offbeat and 16ths", 136, { BD: K, SD: B24, CP: B24, OH: O, CH: SO }],
    ["Dream shaker hats", 136, { BD: K, SD: B24, CH: ".xxx.xxx.xxx.xxx", RD: K }],
    ["Dream piano groove", 134, { BD: K, CP: B24, OH: O, RS: "...x.......x...." }],
    ["Dream clap and ride", 138, { BD: K, CP: B24, SD: B24, RD: O, CH: SO }],
    ["Dream tom melody", 136, { BD: K, CP: B24, OH: O, LT: "...........x....", MT: ".......x........", HT: "...x............" }],
    ["Dream soft snare", 135, { BD: K, SD: "....x.......x..x", OH: O, CH: K }],
    ["Dream sunrise ride", 134, { BD: K, CP: B4, RD: S, OH: O }],
  ]),
  ...style("Psy and Goa trance", [
    ["Goa gallop", 145, { BD: K, CP: B24, CH: ".xx..xx..xx..xx.", RD: E }],
    ["Psy rolling", 145, { BD: K, SD: "..............x.", CH: "xxx.xxx.xxx.xxx.", OH: "...x...x...x...x" }],
    ["Psy offbeat closed", 143, { BD: K, CP: B24, CH: O }],
    ["Goa ride drive", 145, { BD: K, CP: B24, CH: SO, RD: E }],
    ["Full-on psy", 146, { BD: K, CP: B24, CH: S3, OH: O, RS: "..........x....x" }],
    ["Dark psy", 148, { BD: K, RD: O, CH: SO, SD: "...............x" }],
    ["Morning psy", 142, { BD: K, SD: B24, CH: S3, OH: O }],
    ["Goa tribal toms", 144, { BD: K, LT: "..x.....x.x.....", HT: "......x.......x.", CH: SO }],
  ]),
  ...style("Acid", [
    ["Acid trance", 140, { BD: K, CP: B24, RS: "..x.......x..x..", CH: S3, OH: O }],
    ["Acid techno 909", 135, { BD: K, CP: B24, CH: E }],
    ["Acid stomp", 132, { BD: K, CP: "....x..x....x...", CH: S3, OH: O }],
    ["Acid 16th ride", 136, { BD: K, RD: S, CP: B4 }],
    ["Acid rim syncopation", 138, { BD: K, RS: "x..x..x...x..x..", OH: O }],
    ["Acid clap push", 136, { BD: K, CP: "....x......xx...", CH: S3, OH: O }],
    ["Acid open hats", 134, { BD: K, OH: O, CH: K }],
    ["Acid house jack", 126, { BD: K, SD: B24, CH: E, RS: "...x......x....." }],
  ]),
  ...style("Hard trance", [
    ["Hard trance", 150, { BD: "x...x...x...x.x.", CP: B24, CH: S3, OH: O, CR: ONE }],
    ["Hard trance drive", 148, { BD: K, CP: B24, SD: B24, CH: S3, OH: O, RD: O }],
    ["Hard trance offbeat kick", 150, { BD: "x...x...x...x..x", CP: B24, OH: O }],
    ["Hard trance snare tail", 150, { BD: K, CP: B24, SD: "............xxxx", OH: O }],
    ["Driving ride", 145, { BD: K, CP: B24, CH: S3, OH: O, RD: S }],
    ["Hard trance tom stab", 148, { BD: K, CP: B24, OH: O, LT: "...x.......x....", HT: ".......x.......x" }],
    ["Hard trance clap roll", 150, { BD: K, CP: "....x.......xxxx", CH: S3, OH: O }],
    ["Hard house bounce", 145, { BD: K, CP: B24, OH: O, RS: "x..x..x..x..x..x" }],
  ]),
  ...style("Tech trance", [
    ["Tech trance", 135, { BD: K, CP: B4, RS: "..x..x....x..x..", CH: S3, OH: O }],
    ["Tech trance rim grid", 136, { BD: K, RS: "..x..x..x..x..x.", CH: SO, CP: B24 }],
    ["Tech trance metallic", 137, { BD: K, CP: B24, CH: S, RD: O }],
    ["Tech trance stutter clap", 136, { BD: K, CP: "....x.......x..x", CH: S3, OH: O }],
    ["Tech trance tom pulse", 135, { BD: K, MT: "..x...x...x...x.", CP: B4, CH: SO }],
    ["Tribal trance", 136, { BD: K, LT: "...x......x.....", MT: ".......x......x.", HT: ".x.......x......", RS: "x..x..x..x..x...", OH: O }],
    ["Tech trance driving", 138, { BD: K, CP: B24, SD: ".......x.......x", CH: S3, OH: O }],
    ["Tech trance ride", 136, { BD: K, CP: B24, RD: E, RS: "...x.......x...." }],
  ]),
  ...style("Detroit techno", [
    ["Detroit four", 124, { BD: K, CP: B24, CH: O, OH: "...............x" }],
    ["Detroit 16th hats", 125, { BD: K, CP: B24, CH: S, RS: "..x......x......" }],
    ["Detroit ride", 126, { BD: K, CP: B24, RD: O, CH: SO }],
    ["Detroit percussive toms", 124, { BD: K, CP: B4, LT: "...x..x....x....", RS: "x.....x...x....." }],
    ["Detroit warehouse", 128, { BD: K, SD: B24, CH: E, OH: "...x.......x...." }],
    ["Detroit shaker hats", 123, { BD: K, CP: B24, CH: ".xxx.xxx.xxx.xxx" }],
    ["Detroit double clap", 125, { BD: K, CP: "....x......x.x..", CH: O }],
    ["Detroit minimal rim", 122, { BD: K, RS: "...x..x...x....x", CH: O }],
  ]),
  ...style("Berlin and minimal techno", [
    ["Berlin rolling", 130, { BD: K, CH: SO, RD: O, CP: B4 }],
    ["Berlin hypnotic ride", 132, { BD: K, RD: S, OH: O }],
    ["Berlin warehouse", 130, { BD: K, CP: B24, CH: SO }],
    ["Minimal click", 126, { BD: K, RS: "..x.......x..x..", CH: SO }],
    ["Minimal sparse", 125, { BD: K, CH: O }],
    ["Minimal rim shuffle", 127, { BD: K, RS: "...x..x...x..x..", OH: "..x...........x." }],
    ["Berlin tom rumble", 130, { BD: K, LT: "..x...x...x...x.", CP: B4, CH: SO }],
    ["Minimal half clap", 126, { BD: K, CP: "........x.......", CH: S3, OH: O }],
  ]),
  ...style("Hard techno and schranz", [
    ["Hard techno", 145, { BD: K, CP: B24, CH: S, RS: ".x...x...x...x.." }],
    ["Hard techno skip kick", 148, { BD: "x..xx...x..xx...", CP: B24, CH: O }],
    ["Schranz loop", 152, { BD: K, RS: "..xx..xx..xx..xx", CH: S, CP: B24 }],
    ["Schranz 16th rims", 155, { BD: K, RS: S, OH: O }],
    ["Schranz clap stab", 150, { BD: K, CP: O, CH: SO }],
    ["Hard techno ride", 146, { BD: K, RD: S, CP: B24, CH: O }],
    ["Hard techno tom drive", 148, { BD: K, LT: "..x...x...x...x.", HT: ".x...x...x...x..", CP: B24 }],
    ["Industrial stomp", 140, { BD: "x..x..x.x..x..x.", SD: B24, CH: E }],
  ]),
  ...style("Dub and deep techno", [
    ["Dub techno", 120, { BD: K, RS: "......x.......x.", CH: O }],
    ["Dub techno shuffle", 122, { BD: K, CH: "..x..xx...x..xx.", RS: "...x.......x...." }],
    ["Deep chord pulse", 118, { BD: K, OH: O, RS: "..............x." }],
    ["Dub rim echo", 121, { BD: K, RS: "...x..x..x..x...", OH: "..x.......x....." }],
    ["Deep techno ride", 124, { BD: K, RD: O, RS: "..........x....." }],
    ["Dub clap on four", 120, { BD: K, CP: B4, CH: SO }],
    ["Deep tom bed", 122, { BD: K, LT: "......x.......x.", CH: O }],
    ["Dub techno sparse", 118, { BD: "x.......x.......", RS: "....x.......x...", CH: O }],
  ]),
  ...style("Hardcore and gabber", [
    ["Gabber four", 175, { BD: K, CP: B24, CR: ONE }],
    ["Gabber offbeat hats", 170, { BD: K, OH: O, SD: B24 }],
    ["Gabber offbeat snare", 180, { BD: K, SD: O }],
    ["Hardcore rolling kick", 165, { BD: "x...x...x...x.xx", CP: B24, CH: O }],
    ["Early hardcore", 160, { BD: K, SD: B24, CH: E }],
    ["Hardcore crash drive", 168, { BD: K, CR: "x.......x.......", CP: B24 }],
    ["Speedcore stomp", 190, { BD: E, SD: B24 }],
    ["Gabber tom fill", 172, { BD: "x...x...x.......", LT: "............xxxx", CP: "....x..........." }],
  ]),
  ...style("House and Chicago", [
    ["Classic house", 120, { BD: K, CP: B24, OH: O, CH: K }],
    ["Chicago jack", 124, { BD: K, SD: B24, CH: E, RS: O }],
    ["Deep house", 120, { BD: K, RS: "...x......x.....", CH: SO, OH: O, CP: B4 }],
    ["Garage house", 124, { BD: K, CP: B24, RD: O, RS: "...x...x...x...x" }],
    ["Tech house", 125, { BD: K, CP: B24, CH: SO, OH: O }],
    ["Big room", 126, { BD: K, CP: B24, MT: "......x.......x." }],
    ["Hip house", 118, { BD: "x..x..x.x.......", SD: B24, CH: E }],
    ["Piano house", 122, { BD: K, CP: B24, SD: B24, OH: O, RD: E }],
  ]),
  ...style("Electro and breaks", [
    ["909 electro", 128, { BD: "x......x..x.....", SD: B24, CH: E }],
    ["Electro funk", 125, { BD: "x.....x...x.....", CP: B24, CH: S }],
    ["Breakbeat", 132, { BD: "x.........x.....", SD: "....x..x.x..x...", CH: E }],
    ["Big beat", 110, { BD: "x.....x.x.......", SD: B24, OH: O, CH: K }],
    ["Two-step", 130, { BD: "x.........x.....", SD: B24, CH: E }],
    ["Nu-skool breaks", 134, { BD: "x..x......x.....", SD: "....x.......x..x", CH: S3 }],
    ["Electro clap", 126, { BD: "x...x..x..x.....", CP: B24, RS: O }],
    ["Miami bass", 130, { BD: "x......x..x...x.", CP: B24, CH: S }],
  ]),
  ...tempoFree("Breakdowns and intros", [
    ["Breakdown: hats only", { CH: S3, OH: O }],
    ["Breakdown: half-time", { BD: "x.......x.......", CP: "........x.......", OH: O }],
    ["Breakdown: ride wash", { RD: E, CR: ONE }],
    ["Breakdown: clap pulse", { CP: B24, CH: O }],
    ["Intro: kick only", { BD: K }],
    ["Intro: kick and offbeat", { BD: K, OH: O }],
    ["Intro: kick and closed hats", { BD: K, CH: S3 }],
    ["Outro: fade to ride", { BD: "x...x...x.......", RD: O }],
  ]),
  // Builds: one bar each, from sparse to dense; chain them (quarters, 8ths, 16ths) for a classic trance riser.
  ...tempoFree("Builds", [
    ["Build: quarter snares", { BD: K, SD: K, OH: O }],
    ["Build: 8th snares", { BD: K, SD: E, OH: O }],
    ["Build: 16th snares", { BD: K, SD: S, CR: "...............x" }],
    ["Build: snare 8ths to 16ths", { BD: K, SD: "x.x.x.x.xxxxxxxx", OH: "..x...x........." }],
    ["Build: snare accelerando", { BD: K, SD: "x...x...x.x.xxxx" }],
    ["Build: dotted snares", { BD: K, SD: "x..x..x..x..x..x", OH: O }],
    ["Build: snare triplet feel", { BD: K, SD: "x..x..x..x..x.xx" }],
    ["Build: half-bar snare roll", { BD: K, CP: B24, SD: "........xxxxxxxx", OH: O }],
    ["Build: 16th snares, no kick", { SD: S, OH: O }],
    ["Build: last beat stop", { BD: K3, SD: "xxxxxxxxxxxx...." }],
    ["Build: clap 8ths", { BD: K, CP: E, OH: O }],
    ["Build: clap roll", { BD: K, CP: "....x.......x.xx", OH: O }],
    ["Build: 16th claps", { BD: K, CP: S }],
    ["Build: kick roll", { BD: "x...x...x...xxxx", SD: "x.x.x.x.xxxxxxxx" }],
    ["Build: 8th kicks", { BD: E, SD: K, OH: O }],
    ["Build: 16th kicks", { BD: S, CR: ONE }],
    ["Build: kick and snare 8ths", { BD: E, SD: E }],
    ["Build: tom climb", { BD: K, LT: "xxxx............", MT: "....xxxx........", HT: "........xxxxxxxx" }],
    ["Build: tom 16ths", { BD: K, LT: "xxxxxxxx........", HT: "........xxxxxxxx" }],
    ["Build: snare into toms", { BD: K, SD: "xxxxxxxx........", HT: "........xxxx....", MT: "............xx..", LT: "..............xx" }],
    ["Build: open hat 16ths", { BD: K, CP: B24, OH: S }],
    ["Build: ride 16ths, snare 8ths", { BD: K, RD: S, SD: E }],
    ["Build: crash 8ths", { BD: K, CR: E, SD: E }],
    ["Build: rim 16ths", { BD: K, RS: S, CP: B24 }],
  ]),
  // Fills: a groove for three beats, then a fill on the fourth (or the second half) that leads into the next bar.
  ...tempoFree("Fills", [
    ["Fill: tom run", { BD: K3, CP: C3, HT: "............xx..", MT: "..............x.", LT: "...............x", OH: O3 }],
    ["Fill: toms down", { BD: K3, CP: C3, OH: O3, HT: "............x...", MT: ".............x..", LT: "..............xx" }],
    ["Fill: toms up", { BD: K3, CP: C3, OH: O3, LT: "............x...", MT: ".............x..", HT: "..............xx" }],
    ["Fill: half-bar tom run", { BD: "x...x...........", CP: C3, OH: "..x...x.........", HT: "........xx......", MT: "..........xx....", LT: "............xxxx" }],
    ["Fill: tom gallop", { BD: K3, CP: C3, OH: O3, HT: "........x..x....", MT: "............x..x", LT: "..............x." }],
    ["Fill: snare and toms", { BD: K3, SD: "........x.x.....", HT: "............xx..", LT: "..............xx" }],
    ["Fill: snare and tom trade", { BD: K3, CP: C3, OH: O3, SD: "............x.x.", LT: ".............x.x" }],
    ["Fill: snare 16ths", { BD: K, CP: B24, OH: O3, SD: "............xxxx" }],
    ["Fill: two-beat snare roll", { BD: "x...x...........", OH: "..x...x.........", SD: "........xxxxxxxx" }],
    ["Fill: snare and rim", { BD: K, SD: "............x.xx", RS: "..........x.x...", OH: O3 }],
    ["Fill: snare flams", { BD: K, SD: "...........xx.xx", OH: O3 }],
    ["Fill: clap flurry", { BD: K, OH: O3, CP: "....x.......xxxx" }],
    ["Fill: clap and rim answer", { BD: K, CP: "....x.......x..x", RS: ".............x..", OH: O3 }],
    ["Fill: rim roll", { BD: K, CP: B24, RS: "............xxxx", OH: O3 }],
    ["Fill: kick stutter", { BD: "x...x...x...x.xx", CP: B24, OH: O3 }],
    ["Fill: syncopated kick", { BD: "x...x...x..x..x.", CP: B24, OH: "..x...x........." }],
    ["Fill: kick drop", { BD: K3, CP: B24, OH: O }],
    ["Fill: silence on four", { BD: K3, CP: C3, OH: O3 }],
    ["Fill: crash on four", { BD: K3, CP: C3, OH: O3, CR: "............x..." }],
    ["Fill: crash and stop", { BD: K3, SD: "..........xx....", CR: "............x..." }],
    ["Fill: open hat lift", { BD: K, CP: B24, OH: "..x...x...x.xxxx" }],
    ["Fill: hat choke", { BD: K, CP: B24, OH: "..x...x...x..x..", CH: "...............x" }],
    ["Fill: ride push", { BD: K, CP: B24, RD: "............xxxx", OH: O3 }],
    ["Fill: full kit hit", { BD: "x...x...x...x..x", SD: "...............x", CR: "...............x", OH: O3 }],
  ]),
];
