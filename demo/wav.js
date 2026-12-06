// Unnormalized stereo PCM16 RIFF/WAVE. Full-scale excursions saturate on integer conversion.
export function encodeWav(left, right, rate) {
  if (left.length !== right.length)
    throw new RangeError("Channel length mismatch");
  const buffer = new ArrayBuffer(44 + left.length * 4);
  const view = new DataView(buffer);
  const tag = (i, text) => {
    for (let k = 0; k < text.length; k++)
      view.setUint8(i + k, text.charCodeAt(k));
  };
  tag(0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, buffer.byteLength - 44, true);
  const pcm = (x) =>
    Math.round(x < 0 ? Math.max(-1, x) * 32768 : Math.min(1, x) * 32767);
  for (let i = 0; i < left.length; i++) {
    view.setInt16(44 + 4 * i, pcm(left[i]), true);
    view.setInt16(46 + 4 * i, pcm(right[i]), true);
  }
  return buffer;
}
