// Bundle local browser views. Keep the public DSP package external so workers and Wasm
// resolve their own assets against dist/ in both the checkout and a static deployment.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { chdir } from "node:process";

chdir(fileURLToPath(new URL("../", import.meta.url)));
const target = process.argv[2] ?? "all";
if (!["all", "demo", "docs"].includes(target)) throw new Error("Usage: node scripts/build-ui.mjs [demo|docs]");
const options = {
  bundle: true, format: "esm", platform: "browser", target: "es2022",
  jsx: "automatic", jsxImportSource: "defuss-morph", legalComments: "inline",
  banner: {js: "// Generated from TSX by scripts/build-ui.mjs."},
};
if (target !== "docs") {
  await build({...options, entryPoints: ["demo/main.tsx"], outfile: "demo/ui.js",
    external: ["../dist/*", "./score.js", "./rom-files.js"]});
}
if (target !== "demo") {
  await build({...options, entryPoints: {dm909: "docs/dm909/main.tsx", dm808: "docs/dm808/main.tsx",
    "dm808-export": "docs/dm808/export-worker.ts"}, outdir: "docs/lib/ui",
    external: ["defuss-drum-machine/*", "#dm909/*"],
    plugins: [{
      name: "published-dm808-module",
      setup(plugin) {
        plugin.onResolve({filter: /^\.\.\/\.\.\/src\/dm808\.js$/}, () => ({path: "../dist/dm808.js", external: true}));
      },
    }],
  });
}
