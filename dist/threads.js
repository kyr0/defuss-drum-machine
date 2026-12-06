export class ThreadInitError extends Error {
}
export async function makeThreads(module) {
    if (typeof document !== "undefined" ||
        typeof SharedArrayBuffer === "undefined")
        throw new ThreadInitError("Parallel Wasm requires Node or a cross-origin-isolated browser Worker");
    const memory = new WebAssembly.Memory({
        initial: 512,
        maximum: 2048,
        shared: true,
    });
    const isNode = typeof Worker === "undefined";
    const moduleName = "node:worker_threads";
    const NodeWorker = isNode ? (await import(moduleName)).Worker : undefined;
    const workers = [];
    const timers = [];
    let issued = 0;
    try {
        await Promise.all([0, 1].map(() => new Promise((resolve, reject) => {
            const url = new URL("./thread-entry.js", import.meta.url);
            const worker = isNode
                ? new NodeWorker(url, { execArgv: [] })
                : new Worker(url, { type: "module", name: "dm909-voice" });
            workers.push(worker);
            const timeout = setTimeout(() => reject(new ThreadInitError("Voice worker startup timed out")), 20000);
            timers.push(timeout);
            const message = (data) => {
                clearTimeout(timeout);
                if (data.ready)
                    resolve();
                else
                    reject(new ThreadInitError(data.error || "Voice worker failed"));
            };
            const failure = (reason) => {
                clearTimeout(timeout);
                reject(new ThreadInitError(String(reason)));
            };
            if (isNode) {
                worker.once("message", message);
                worker.once("error", failure);
            }
            else {
                worker.onmessage = (e) => message(e.data);
                worker.onerror = (e) => failure(e.message);
            }
            worker.postMessage({ module, memory });
        })));
    }
    catch (e) {
        for (const w of workers)
            w.terminate();
        throw new ThreadInitError(String(e));
    }
    finally {
        for (const timer of timers)
            clearTimeout(timer);
    }
    return {
        memory,
        spawn(arg) {
            if (issued >= workers.length)
                return -6; // WASI EAGAIN
            const id = ++issued;
            workers[id - 1].postMessage({ id, arg });
            return id;
        },
        close() {
            for (const w of workers)
                w.terminate();
        },
    };
}
