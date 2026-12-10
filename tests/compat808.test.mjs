import test from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
test("stock and open controllers exchange composed tracks and all eight-clock part lengths", {
  skip: !process.env.DM808_ROM && "set DM808_ROM to include the stock cross-play fixtures",
}, () => {
  const temp = mkdtempSync(join(tmpdir(), "dm808-interchange-"));
  const executable = join(temp, "compat808-tracks");
  const core = "vendor/lemus808/core";
  try {
    execFileSync(process.env.CXX || "c++", ["-std=c++17", "-O2", "-I", core, "tests/compat808-tracks.cpp",
      join(core, "machine.cpp"), join(core, "ucom43.cpp"), "-o", executable], {cwd:root});
    execFileSync(executable, [process.env.DM808_ROM, "engines/dm808-free.bin"], {cwd:root});
  } finally { rmSync(temp, {recursive:true, force:true}); }
});
