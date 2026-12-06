import { OfflineDrumMachine } from "../dist/offline.js";
const rate = Number(process.argv[2]);
const engine = await OfflineDrumMachine.open({
  sampleRate: rate,
  variant: "simd",
});
try {
  engine.send(Uint8Array.of(0x99, 36, 80));
  const { left } = engine.render(Math.floor(rate / 4));
  process.stdout.write(
    Buffer.from(left.buffer, left.byteOffset, left.byteLength),
  );
} finally {
  engine.close();
}
