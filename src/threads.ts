// WASI threads start synchronously from libc. Instantiate both helper workers before
// entering C++, so module loading and startup errors are resolved before any futex wait.
interface WorkerPort {
  postMessage(message: unknown): void;
  terminate(): unknown;
}
interface Pool {
  memory: WebAssembly.Memory;
  spawn(arg: number): number;
  close(): void;
}
export class ThreadInitError extends Error {}
export async function makeThreads(module: WebAssembly.Module): Promise<Pool> {
  if (
    typeof document !== "undefined" ||
    typeof SharedArrayBuffer === "undefined"
  )
    throw new ThreadInitError(
      "Parallel Wasm requires Node or a cross-origin-isolated browser Worker",
    );
  const memory = new WebAssembly.Memory({
    initial: 512,
    maximum: 2048,
    shared: true,
  });
  const isNode = typeof Worker === "undefined";
  const moduleName = "node:worker_threads";
  const NodeWorker = isNode ? (await import(moduleName)).Worker : undefined;
  const workers: WorkerPort[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  let issued = 0;
  try {
    await Promise.all(
      [0, 1].map(
        () =>
          new Promise<void>((resolve, reject) => {
            const url = new URL("./thread-entry.js", import.meta.url);
            const worker = isNode
              ? new NodeWorker(url, { execArgv: [] })
              : new Worker(url, { type: "module", name: "dm909-voice" });
            workers.push(worker);
            const timeout = setTimeout(
              () =>
                reject(new ThreadInitError("Voice worker startup timed out")),
              20000,
            );
            timers.push(timeout);
            const message = (data: { ready?: boolean; error?: string }) => {
              clearTimeout(timeout);
              if (data.ready) resolve();
              else
                reject(
                  new ThreadInitError(data.error || "Voice worker failed"),
                );
            };
            const failure = (reason: unknown) => {
              clearTimeout(timeout);
              reject(new ThreadInitError(String(reason)));
            };
            if (isNode) {
              worker.once("message", message);
              worker.once("error", failure);
            } else {
              worker.onmessage = (e: MessageEvent) => message(e.data);
              worker.onerror = (e: ErrorEvent) => failure(e.message);
            }
            worker.postMessage({ module, memory });
          }),
      ),
    );
  } catch (e) {
    for (const w of workers) w.terminate();
    throw new ThreadInitError(String(e));
  } finally {
    for (const timer of timers) clearTimeout(timer);
  }
  return {
    memory,
    spawn(arg: number) {
      if (issued >= workers.length) return -6; // WASI EAGAIN
      const id = ++issued;
      workers[id - 1].postMessage({ id, arg });
      return id;
    },
    close() {
      for (const w of workers) w.terminate();
    },
  };
}
