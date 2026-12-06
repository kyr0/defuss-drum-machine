import { wasi } from "./wasm.js";
type Input =
  | { module: WebAssembly.Module; memory: WebAssembly.Memory }
  | { id: number; arg: number };
let start: (id: number, arg: number) => void;
async function handle(data: Input, reply: (msg: unknown) => void) {
  try {
    if ("module" in data) {
      const instance = await WebAssembly.instantiate(data.module, {
        env: { memory: data.memory },
        wasi_snapshot_preview1: wasi(() => data.memory.buffer),
        wasi: { "thread-spawn": () => -6 },
      });
      start = instance.exports.wasi_thread_start as typeof start;
      reply({ ready: true });
    } else start(data.id, data.arg);
  } catch (e) {
    reply({ error: String(e) });
  }
}
if (typeof self !== "undefined") {
  self.onmessage = ({ data }: MessageEvent<Input>) =>
    void handle(data, (message) => self.postMessage(message));
} else {
  const name = "node:worker_threads";
  const { parentPort } = await import(name);
  parentPort.on(
    "message",
    (data: Input) =>
      void handle(data, (message) => parentPort.postMessage(message)),
  );
}
