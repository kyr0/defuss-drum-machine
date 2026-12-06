import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
// Serves the repository (the demo at /demo/) or, given a folder argument such as `docs`, that folder as a static
// site root. Cross-origin isolation headers on every response let the threaded engine use SharedArrayBuffer.
// VERIFIED: the parallel variant and the live ring need a cross-origin-isolated page (README, "Live rendering").
// COI=0 leaves those headers out, as GitHub Pages serves the site, so tests can check docs/coi.js.
const site = process.argv[2];
const root = resolve(fileURLToPath(new URL("../", import.meta.url)), site ?? ".");
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".wav": "audio/wav",
  ".png": "image/png",
  ".md": "text/plain",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const server = createServer(async (req, res) => {
  if (process.env.COI !== "0") {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  }
  res.setHeader("Cache-Control", "no-store");
  try {
    let path = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    if (path === "/" && !site) {
      res.writeHead(302, { Location: "/demo/" });
      res.end();
      return;
    }
    if (path.endsWith("/")) path += "index.html";
    const file = resolve(root, "." + path);
    if (!file.startsWith(root + sep) || !(await stat(file)).isFile())
      throw new Error();
    res.writeHead(200, {
      "Content-Type": types[extname(file)] ?? "application/octet-stream",
    });
    createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  } catch {
    res.writeHead(404);
    res.end("File not found");
  }
});
server.listen(Number(process.env.PORT ?? 4173), "127.0.0.1", () =>
  console.log(
    "http://127.0.0.1:" + server.address().port + (site ? "/" : "/demo/"),
  ),
);
