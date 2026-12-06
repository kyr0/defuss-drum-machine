import { unzipSync } from "../vendor/fflate/browser.js";
import { identifyRom } from "../dist/offline.js";

export async function readRoms(files) {
  const roms = {};
  for (const file of files) {
    if (!file.size || file.size > 8 * 1024 * 1024)
      throw new Error("Choose raw ROMs or a ZIP up to 8 MiB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    let candidates = [bytes];
    if (
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      bytes[2] === 3 &&
      bytes[3] === 4
    ) {
      let count = 0;
      const entries = unzipSync(bytes, {
        filter(entry) {
          if (
            entry.name
              .split("/")
              .some((part) => part === "__MACOSX" || part.startsWith("."))
          )
            return false;
          if (entry.originalSize !== 8192 && entry.originalSize !== 32768)
            return false;
          if (++count > 32)
            throw new Error("Too many candidate ROMs in " + file.name);
          return true;
        },
      });
      candidates = Object.values(entries);
    }
    let found = false;
    for (const data of candidates) {
      const key = await identifyRom(data);
      if (key) {
        roms[key] = data;
        found = true;
      }
    }
    if (!found) throw new Error("No recognized 909 ROM in " + file.name);
  }
  return roms;
}
