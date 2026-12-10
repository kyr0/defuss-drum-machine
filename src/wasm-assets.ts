const simdProbe = Uint8Array.of(
  0,
  97,
  115,
  109,
  1,
  0,
  0,
  0,
  1,
  5,
  1,
  96,
  0,
  1,
  123,
  3,
  2,
  1,
  0,
  10,
  22,
  1,
  20,
  0,
  253,
  12,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  11,
);
export function supportsSimd() { return WebAssembly.validate(simdProbe); }

const compiled = new Map<string, Promise<WebAssembly.Module>>();

async function compile(url: URL): Promise<WebAssembly.Module> {
  if (url.protocol === "file:") {
    // Node's fetch does not handle file: package assets.
    const nodeFs = "node:fs/promises";
    const { readFile } = await import(nodeFs);
    return WebAssembly.compile(await readFile(url));
  }
  const response = await fetch(url);
  if (!response.ok)
    throw new Error("Cannot load " + url + " (HTTP " + response.status + ")");
  if (
    response.headers.get("content-type")?.split(";")[0] === "application/wasm"
  )
    return WebAssembly.compileStreaming(response);
  return WebAssembly.compile(await response.arrayBuffer());
}

export function compileAsset(url: URL): Promise<WebAssembly.Module> {
  let pending = compiled.get(url.href);
  if (!pending) {
    pending = compile(url).catch((error) => {
      compiled.delete(url.href);
      throw error;
    });
    compiled.set(url.href, pending);
  }
  return pending;
}

/** Load a binary asset both from an installed Node package and from a static web server. */
export async function readAsset(url: URL): Promise<Uint8Array> {
  if (url.protocol === "file:") {
    const nodeFs = "node:fs/promises";
    const { readFile } = await import(nodeFs);
    return new Uint8Array(await readFile(url));
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error("Cannot load " + url + " (HTTP " + response.status + ")");
  return new Uint8Array(await response.arrayBuffer());
}
