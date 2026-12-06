import {
  ROM_SPECS,
  romHash,
  type EngineOptions,
  type RomSlot,
  type Variant,
} from "./types.js";

import { makeThreads } from "./threads.js";

export interface Core {
  memory: WebAssembly.Memory;
  _initialize(): void;
  dm_open(rate: number, flags: number, hostRateOnly: number): number;
  dm_close(): void;
  dm_block_size(): number;
  dm_slot(slot: number): number;
  dm_midi_buffer(): number;
  dm_midi(size: number): void;
  dm_knob(id: number, value: number): void;
  dm_key(id: number, down: number): void;
  dm_left(): number;
  dm_right(): number;
  dm_render(count: number): number;
  dm_ram(): number;
  dm_digit(i: number): number;
  dm_led(i: number): number;
  dm_writes(): number;
}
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

// A WASI reactor with an empty environment and no preopened directories. The netlists are embedded.
export function wasi(
  getMemory: () => ArrayBufferLike,
): WebAssembly.ModuleImports {
  const u32 = (ptr: number, value: number) =>
    new DataView(getMemory()).setUint32(ptr, value, true);
  const sizes = (count: number, bytes: number) => {
    u32(count, 0);
    u32(bytes, 0);
    return 0;
  };
  const badFd = () => 8; // WASI EBADF
  return {
    sched_yield: () => 0,
    args_sizes_get: sizes,
    args_get: () => 0,
    environ_sizes_get: sizes,
    environ_get: () => 0,
    fd_close: badFd,
    fd_read: badFd,
    fd_seek: badFd,
    fd_tell: badFd,
    fd_fdstat_get: badFd,
    fd_fdstat_set_flags: badFd,
    fd_filestat_get: badFd,
    fd_prestat_get: badFd,
    fd_prestat_dir_name: badFd,
    path_open: badFd,
    fd_write(fd: number, iovs: number, n: number, count: number) {
      if (fd !== 1 && fd !== 2) return 8;
      const mem = getMemory(),
        view = new DataView(mem);
      let size = 0,
        message = "";
      const decoder = new TextDecoder();
      for (let i = 0; i < n; ++i) {
        const address = view.getUint32(iovs + i * 8, true),
          len = view.getUint32(iovs + i * 8 + 4, true);
        size += len;
        message += decoder.decode(new Uint8Array(mem, address, len).slice());
      }
      u32(count, size);
      if (message.trim()) console.warn(message.trim());
      return 0;
    },
    random_get(ptr: number, n: number) {
      const dest = new Uint8Array(getMemory(), ptr, n);
      for (let off = 0; off < n; off += 65536) {
        const bytes = new Uint8Array(Math.min(n - off, 65536));
        crypto.getRandomValues(bytes);
        dest.set(bytes, off);
      }
      return 0;
    },
    clock_time_get(id: number, _precision: bigint, dst: number) {
      if (id !== 0 && id !== 1) return 28;
      const time =
        id === 0
          ? BigInt(Date.now()) * 1000000n
          : BigInt(Math.floor(performance.now() * 1e6));
      new DataView(getMemory()).setBigUint64(dst, time, true);
      return 0;
    },
    proc_exit(code: number) {
      throw new Error("DM-909 reactor exited with code " + code);
    },
  };
}

export async function openCore(rate: number, options: EngineOptions) {
  if (!Number.isInteger(rate) || rate < 32000 || rate > 192000)
    throw new RangeError("sampleRate must be an integer from 32000 to 192000");
  if (
    options.oversampling !== undefined &&
    options.oversampling !== "reference" &&
    options.oversampling !== "1x"
  )
    throw new RangeError("Unknown oversampling mode");
  const variant: Variant =
    options.variant === "auto" || options.variant === undefined
      ? WebAssembly.validate(simdProbe)
        ? "simd"
        : "scalar"
      : options.variant;
  if (variant !== "simd" && variant !== "scalar" && variant !== "parallel")
    throw new RangeError("Unknown Wasm variant");
  const url = options.assetBase
    ? new URL("dm909-" + variant + ".wasm", options.assetBase)
    : variant === "parallel"
      ? new URL("../engines/dm909-parallel.wasm", import.meta.url)
      : variant === "simd"
        ? new URL("../engines/dm909-simd.wasm", import.meta.url)
        : new URL("../engines/dm909-scalar.wasm", import.meta.url);
  const slots = Object.keys(ROM_SPECS) as RomSlot[];
  const roms = options.roms ?? {};
  if (Object.keys(roms).some((k) => !Object.hasOwn(ROM_SPECS, k)))
    throw new TypeError("Unknown ROM slot");
  const parts: (Uint8Array | undefined)[] = slots.map((k) =>
    roms[k] === undefined ? undefined : new Uint8Array(roms[k]!),
  );
  for (const [i, key] of slots.entries()) {
    const data = parts[i];
    if (!data) continue;
    const spec = ROM_SPECS[key];
    if (data.length !== spec.bytes)
      throw new RangeError(key + " requires " + spec.bytes + " bytes");
    const strict =
      !options.allowCustomSampleRoms || key === "firmware" || key === "factory";
    if (strict && (await romHash(data)) !== spec.sha1)
      throw new Error("Unrecognized " + key + " ROM hash");
  }
  if ((parts[4] || options.ram) && !parts[0])
    throw new Error("Battery RAM and factory patterns require v4 firmware");
  if (options.ram && options.ram.length !== 8192)
    throw new RangeError("Battery RAM requires 8192 bytes");
  parts.push(options.ram && new Uint8Array(options.ram));
  let pending = compiled.get(url.href);
  if (!pending) {
    pending = compile(url).catch((e) => {
      compiled.delete(url.href);
      throw e;
    });
    compiled.set(url.href, pending);
  }
  const module = await pending;
  const pool = variant === "parallel" ? await makeThreads(module) : undefined;
  let core: Core;
  const imports: WebAssembly.Imports = {
    wasi_snapshot_preview1: wasi(
      () => pool?.memory.buffer ?? core.memory.buffer,
    ),
  };
  if (pool) {
    imports.env = { memory: pool.memory };
    imports.wasi = { "thread-spawn": pool.spawn };
  }
  try {
    const instance = await WebAssembly.instantiate(module, imports);
    core = instance.exports as unknown as Core;
    core._initialize();
    let flags = 0;
    parts.forEach((data, i) => {
      if (!data) return;
      new Uint8Array(core.memory.buffer, core.dm_slot(i), data.length).set(
        data,
      );
      flags |= 1 << i;
    });
    if (!core.dm_open(rate, flags, Number(options.oversampling === "1x")))
      throw new Error("Could not initialize DM-909");
    return {
      core,
      variant,
      firmware: Boolean(flags & 1),
      releaseThreads: () => pool?.close(),
    };
  } catch (e) {
    pool?.close();
    throw e;
  }
}
