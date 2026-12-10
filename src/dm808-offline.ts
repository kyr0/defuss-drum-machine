import { compileAsset, readAsset, supportsSimd } from "./wasm-assets.js";
import { wasi } from "./wasm.js";
import { frameNumber, romHash } from "./types.js";
import {
  checkRam808, prepare808, range, STOCK808_SHA1, VOICES808,
  type Command808, type Event808, type Firmware808, type Instruction808, type Options808, type PanelState808, type RearOutputs808,
  type Triggers808,
} from "./dm808-types.js";

interface Board808 {
  memory: WebAssembly.Memory;
  _initialize(): void;
  dm808_create(rate: number): number;
  dm808_destroy(handle: number): void;
  dm808_alloc(bytes: number): number;
  dm808_free(ptr: number): void;
  dm808_rom(handle: number, ptr: number, size: number): number;
  dm808_event(handle: number, op: number, a: number, b: number, value: number): number;
  dm808_pattern(handle: number, slot: number, variation: number, ptr: number, first: number, second: number, prescale: number): number;
  dm808_render(handle: number, frames: number, ptr: number): number;
  dm808_ram(handle: number, ptr: number, write: number): number;
  dm808_led(handle: number, i: number): number;
  dm808_pulses(handle: number): number;
  dm808_last_mask(handle: number): number;
  dm808_jack(handle: number, jack: number): number;
  dm808_io_enable(handle: number, on: number): number;
  dm808_io_read(handle: number, ptr: number, capacity: number): number;
  dm808_io_lost(handle: number): number;
}
export interface OfflineOptions808 extends Options808 { sampleRate: number }
const BLOCK = 512;
const SCRATCH_BYTES = Math.max(BLOCK * 2 * 4, 4096);
const MAX_EVENTS = 32768;
// While triggers are logged the board renders in spans this short, so a pulse's frame is known to within it. Why
// polling the pulse counter instead of a per-pulse log in C++: the existing exports suffice, and the shipped Wasm
// modules stay byte-identical to the ones the audio evidence pins (evidence/dm808). VERIFIED: tests/triggers808.test.mjs
// finds each logged cowbell within 32 frames before its rear-jack rise and the PCM unchanged by logging.
const TRIGGER_SPAN = 32;
const MAX_TRIGGERS = 4096;

export class Offline808 {
  private cursor = 0;
  private position = 0;
  private late = 0;
  private queue: {frame: number; instruction: Instruction808}[] = [];
  private triggers?: Triggers808["triggers"];
  private lostTriggers = 0;
  private pulses = 0;
  private constructor(
    private board: Board808, private handle: number, private scratch: number,
    readonly sampleRate: number, readonly variant: "scalar" | "simd", readonly firmware: Firmware808,
  ) {}

  static async open(options: OfflineOptions808): Promise<Offline808> {
    range(options.sampleRate, 32000, 192000, "sampleRate");
    if (options.captureOutputs !== undefined && typeof options.captureOutputs !== "boolean")
      throw new TypeError("captureOutputs must be boolean");
    if (options.captureTriggers !== undefined && typeof options.captureTriggers !== "boolean")
      throw new TypeError("captureTriggers must be boolean");
    if (options.ram !== undefined) checkRam808(options.ram);
    const jack = !options.outputJack || options.outputJack === "master" ? -1 : VOICES808.indexOf(options.outputJack);
    if (jack < 0 && options.outputJack !== undefined && options.outputJack !== "master")
      throw new RangeError("Unknown 808 output jack");
    if (options.oversampling !== undefined && !["reference", "1x"].includes(options.oversampling))
      throw new RangeError("Unknown 808 oversampling");
    if (options.firmware !== undefined && (!(options.firmware instanceof Uint8Array) || options.firmware.length !== 2048))
      throw new RangeError("DM-808 firmware must contain 2048 bytes");
    const fallback = new URL("../engines/", import.meta.url);
    const base = options.assetBase ? new URL(String(options.assetBase), fallback) : fallback;
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    const variant = !options.variant || options.variant === "auto" ? (supportsSimd() ? "simd" : "scalar") : options.variant;
    if (variant !== "simd" && variant !== "scalar") throw new RangeError("Unknown 808 Wasm variant");
    const supplied = options.firmware && new Uint8Array(options.firmware);
    const ram = options.ram && new Uint8Array(options.ram);
    const [module, rom] = await Promise.all([
      compileAsset(new URL("dm808-" + variant + ".wasm", base)),
      supplied ?? readAsset(new URL("dm808-free.bin", base)),
    ]);
    if (rom.length !== 2048) throw new RangeError("DM-808 firmware must contain 2048 bytes");
    const firmware: Firmware808 = supplied ? (await romHash(rom) === STOCK808_SHA1 ? "stock" : "custom") : "open";
    let board: Board808;
    const instance = await WebAssembly.instantiate(module, {wasi_snapshot_preview1: wasi(() => board.memory.buffer)});
    board = instance.exports as unknown as Board808;
    board._initialize();
    const handle = board.dm808_create(options.sampleRate);
    if (!handle) throw new Error("Cannot initialize the DM-808 circuit board");
    const scratch = board.dm808_alloc(SCRATCH_BYTES);
    const session = new Offline808(board, handle, scratch, options.sampleRate, variant, firmware);
    try {
      if (!scratch) throw new Error("Cannot allocate the DM-808 audio buffer");
      if (jack >= 0 && !board.dm808_jack(handle, jack)) throw new Error("Cannot select 808 output jack");
      if (options.oversampling === "1x" && !board.dm808_event(handle, 4, 0, 0, 1))
        throw new Error("Cannot select 1x oversampling");
      session.bytes(2048).set(rom);
      if (!board.dm808_rom(handle, scratch, 2048)) throw new Error("Cannot boot DM-808 controller ROM");
      if (options.captureOutputs && board.dm808_io_enable(handle, 1) !== 1)
        throw new Error("Cannot monitor rear-panel outputs");
      if (ram) session.loadRam(ram);
      if (options.captureTriggers) {
        session.triggers = [];
        session.pulses = board.dm808_pulses(handle) >>> 0;
      }
      if (options.initialEvents) session.schedule(options.initialEvents);
      return session;
    } catch (error) {
      session.close();
      throw error;
    }
  }
  get frame() { return this.position; }
  get lateEvents() { return this.late; }
  private requireOpen() { if (!this.handle) throw new Error("DM-808 is closed"); }
  private bytes(n: number) { return new Uint8Array(this.board.memory.buffer, this.scratch, n); }
  private execute(ins: Instruction808) {
    const b = this.board;
    if ("batch" in ins) {
      for (const part of ins.batch) this.execute(part);
    } else if ("masks" in ins) {
      new Uint16Array(b.memory.buffer, this.scratch, ins.masks.length).set(ins.masks);
      if (!b.dm808_pattern(this.handle, ins.slot, ins.variation, this.scratch, ins.len1, ins.len2, ins.prescale))
        throw new Error("DM-808 rejected the pattern");
    } else if (!b.dm808_event(this.handle, ins.op, ins.a, ins.b, ins.value)) {
      throw new Error("DM-808 rejected the control");
    }
  }
  /** Immediate board control. For frame-accurate playback, use schedule(). */
  send(command: Command808) {
    this.requireOpen();
    this.execute(prepare808(command));
  }
  /** Absolute frame since open. Validation is atomic and equal-frame operations preserve order. */
  schedule(events: readonly Event808[]) {
    this.requireOpen();
    if (events.length + this.queue.length - this.cursor > MAX_EVENTS) throw new RangeError("DM-808 event queue full");
    const additions = events.map(({frame, command}) => ({frame: frameNumber(frame), instruction: prepare808(command)}));
    this.queue = this.queue.slice(this.cursor).concat(additions).sort((a, b) => a.frame - b.frame);
    this.cursor = 0;
  }
  clear() { this.requireOpen(); this.queue = []; this.cursor = 0; }
  /** Writes interleaved stereo PCM, two floats per frame. */
  renderInto(out: Float32Array, frames = out.length / 2) {
    this.requireOpen();
    frameNumber(frames, "frames");
    frameNumber(this.frame + frames);
    if (out.length / 2 < frames) throw new RangeError("Short interleaved stereo output");
    let offset = 0;
    while (offset < frames) {
      while (this.cursor < this.queue.length && this.queue[this.cursor].frame <= this.frame) {
        const event = this.queue[this.cursor++];
        this.execute(event.instruction);
        if (event.frame < this.frame) this.late++;
      }
      const next = this.queue[this.cursor]?.frame ?? Infinity;
      const n = Math.min(BLOCK, frames - offset, next - this.frame);
      for (let done = 0; done < n;) {
        const span = this.triggers ? Math.min(TRIGGER_SPAN, n - done) : n;
        if (this.board.dm808_render(this.handle, span, this.scratch) !== span) throw new Error("DM-808 block render failed");
        out.set(new Float32Array(this.board.memory.buffer, this.scratch, 2 * span), 2 * (offset + done));
        if (this.triggers) this.logTrigger(this.position + done);
        done += span;
      }
      this.position += n;
      offset += n;
    }
    if (this.cursor && this.cursor === this.queue.length) this.clear();
  }
  render(frames: number): Float32Array {
    this.requireOpen();
    frameNumber(frames, "frames");
    const out = new Float32Array(frames * 2);
    this.renderInto(out, frames);
    return out;
  }
  private logTrigger(frame: number) {
    const pulses = this.board.dm808_pulses(this.handle) >>> 0;
    if (pulses === this.pulses) return;
    this.pulses = pulses;
    const mask = this.board.dm808_last_mask(this.handle);
    if (!mask) return;
    if (this.triggers!.length === MAX_TRIGGERS) {
      this.triggers!.shift();
      this.lostTriggers++;
    }
    this.triggers!.push({frame, mask});
  }
  /** Drains the controller's trigger pulses logged since the last read (captureTriggers). */
  readTriggers(): Triggers808 {
    this.requireOpen();
    const triggers = this.triggers?.splice(0) ?? [];
    return {triggers, lost: this.lostTriggers};
  }
  panel(): PanelState808 {
    this.requireOpen();
    return {leds: Array.from({length: 20}, (_, i) => this.board.dm808_led(this.handle, i)),
      pulses: this.board.dm808_pulses(this.handle) >>> 0, lastTriggerMask: this.board.dm808_last_mask(this.handle)};
  }
  /** Drain logical pin changes at their original sample frames. lost counts dropped transitions since capture began. */
  readRearOutputs(): RearOutputs808 {
    this.requireOpen();
    const transitions: RearOutputs808["transitions"] = [];
    const capacity = Math.floor(SCRATCH_BYTES / 12);
    let count: number;
    do {
      count = this.board.dm808_io_read(this.handle, this.scratch, capacity);
      if (count < 0 || count > capacity) throw new Error("Cannot read the 808 rear-panel outputs");
      const data = new Uint32Array(this.board.memory.buffer, this.scratch, count * 3);
      for (let i = 0; i < count * 3; i += 3)
        transitions.push({frame: data[i] + data[i + 1] * 0x100000000, mask: data[i + 2]});
    } while (count === capacity);
    return {transitions, lost: this.board.dm808_io_lost(this.handle) >>> 0};
  }
  saveRam(): Uint8Array {
    this.requireOpen();
    if (this.board.dm808_ram(this.handle, this.scratch, 0) !== 4096) throw new Error("Could not read 808 RAM");
    return this.bytes(4096).slice();
  }
  loadRam(bytes: Uint8Array) {
    this.requireOpen();
    checkRam808(bytes);
    this.bytes(4096).set(bytes);
    if (this.board.dm808_ram(this.handle, this.scratch, 1) !== 4096) throw new Error("Could not restore 808 RAM");
  }
  close() {
    if (!this.handle) return;
    this.queue = [];
    if (this.scratch) this.board.dm808_free(this.scratch);
    this.board.dm808_destroy(this.handle);
    this.scratch = this.handle = 0;
  }
}
