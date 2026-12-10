import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

test("free 808 firmware reassembles byte for byte", () => {
  execFileSync("python3", ["firmware/dm808/build.py", "--check"], { cwd: root });
});

test("free 808 firmware operates the physical board ports", () => {
  const temp = mkdtempSync(join(tmpdir(), "dm808-controller-"));
  const executable = join(temp, "board-test");
  const core = "vendor/lemus808/core";
  try {
    execFileSync("c++", [
      "-std=c++17", "-O2", "-I", core, "tests/firmware808-board.cpp",
      join(core, "ucom43.cpp"), join(core, "machine.cpp"), "-o", executable,
    ], { cwd: root });
    execFileSync(executable, ["engines/dm808-free.bin"], { cwd: root });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
