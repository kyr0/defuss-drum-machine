export const tracks = [
  ["Kick", 36, [0, 4, 8, 12]],
  ["Snare", 38, [4, 12]],
  ["Low tom", 43, [14]],
  ["Mid tom", 47, []],
  ["High tom", 50, []],
  ["Rim", 37, [10]],
  ["Clap", 39, [12]],
  ["Closed hat", 42, [0, 2, 4, 6, 8, 10, 12, 14]],
  ["Open hat", 46, [7, 15]],
  ["Crash", 49, []],
  ["Ride", 51, []],
];
export function stepEvents(pattern, step, frame) {
  return pattern.flatMap((row, i) =>
    row[step]
      ? [
          {
            frame,
            bytes: Uint8Array.of(0x99, tracks[i][1], step % 4 === 0 ? 108 : 82),
          },
        ]
      : [],
  );
}
export function barEvents(pattern, rate, bpm) {
  return Array.from({ length: 16 }, (_, i) =>
    stepEvents(pattern, i, Math.round((i * rate * 60) / (bpm * 4))),
  ).flat();
}
