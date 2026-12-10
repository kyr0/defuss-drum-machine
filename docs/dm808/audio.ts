import { Live808, STOCK808_SHA1, type Command808, type Event808 } from '../../src/dm808.js';
import { controlCommands, loadRam, persistRam, selectOnBoot, type Knob, type Settings } from './state.js';

export const assetBase = new URL('../lib/engines/', document.baseURI).href;
const RAM_PREFIX = 'defuss.dm808.ram.v1.';

/** The worker clocks the physical switches, including the minimum key hold at slow tempos. */
export class AudioPanel {
  live?: Live808;
  context?: AudioContext;
  firmware?: Uint8Array;
  firmwareLabel = 'Built-in open firmware';
  private ramKey = RAM_PREFIX + 'open';
  private ram = loadRam(this.ramKey);
  private bootEnd = 0;
  /** Level knobs of voices that a dropped sample replaces: their circuits stay at level 0. */
  private silenced = new Set<Knob>();
  private opening?: Promise<Live808>;
  private closing?: Promise<void>;

  constructor(private settings: Settings, private powered: (on: boolean) => void) {}

  get active() { return Boolean(this.live || this.opening); }
  get rate() { return this.context?.sampleRate ?? 48000; }
  frame(engine: Live808) { return Math.max(this.bootEnd, engine.stats().renderedFrames + 256); }

  powerOn(): Promise<Live808> {
    if (this.closing) return this.closing.then(() => this.powerOn());
    if (this.opening) return this.opening;
    if (this.live) return Promise.resolve(this.live);
    // Resume inside the input gesture, before fetching the Wasm and the ROM.
    const context = new AudioContext({latencyHint:'interactive'});
    this.context = context;
    const boot = selectOnBoot(this.settings, context.sampleRate, 0);
    this.bootEnd = boot.end;
    const initialEvents: Event808[] = [
      {frame:0, command:{type:'panel', name:'reset', value:1}},
      ...controlCommands(this.settings).map(command => ({frame:0, command:this.circuit(command)})), ...boot.events,
    ];
    this.opening = (async () => {
      try {
        await context.resume();
        const live = await Live808.open({context, assetBase, firmware:this.firmware, ram:this.ram, initialEvents, captureTriggers:true});
        this.live = live;
        live.output.connect(context.destination);
        this.powered(true);
        return live;
      } catch (error) {
        this.live?.close();
        this.live = undefined;
        this.context = undefined;
        await context.close().catch(() => undefined);
        this.powered(false);
        throw error;
      } finally { this.opening = undefined; }
    })();
    return this.opening;
  }

  /** The command as the circuit gets it: a silenced voice's level stays at 0. */
  private circuit(command: Command808): Command808 {
    return command.type === 'knob' && this.silenced.has(command.knob) ? {...command, value:0} : command;
  }
  /** Silences or restores the circuit behind a level knob (a dropped sample plays instead). The settings keep the
   * player's level, which scales the sample; only what the board receives is 0, so removing the sample restores the
   * circuit at the level the knob shows. VERIFIED: send() and circuit() never write this.settings. */
  async silence(level: Knob, on: boolean) {
    if (on) this.silenced.add(level); else this.silenced.delete(level);
    await this.send({type:'knob', knob:level, value:this.settings.knobs[level]});
  }
  get silencedLevels() { return [...this.silenced]; }

  /** A dial/switch is physical state even while power is off. Its value is applied on power-up. */
  async send(command: Command808, wake = false) {
    command = this.circuit(command);
    if (!wake && (!this.active || this.closing)) return;
    const engine = await this.powerOn();
    // Voice jacks and analog controls work during the controller's panel scan at startup.
    const frame = command.type === 'hit' || command.type === 'knob' || command.type === 'switch' || command.type === 'midi'
      ? engine.stats().renderedFrames + 256 : this.frame(engine);
    await engine.schedule([{frame, command}]);
  }

  async snapshot() {
    const engine = this.live ?? (this.opening && await this.opening);
    return engine ? await engine.saveRam() : this.ram?.slice();
  }

  async remember() {
    const key = this.ramKey;
    const bytes = await this.snapshot();
    if (bytes && key === this.ramKey && (!this.ram || bytes.some((value, i) => value !== this.ram![i]))) {
      this.ram = bytes;
      // A file download remains available if browser storage is disabled or full.
      try { persistRam(key, bytes); } catch { /* Keep the in-session copy. */ }
    }
  }

  async restoreRam(bytes: Uint8Array) {
    if (this.closing) await this.closing;
    if (this.active) await (await this.powerOn()).loadRam(bytes);
    this.ram = bytes.slice();
    try { persistRam(this.ramKey, bytes); } catch { /* Keep the in-session copy. */ }
  }

  powerOff(): Promise<void> {
    if (this.closing) return this.closing;
    if (!this.active) return Promise.resolve();
    this.closing = (async () => {
      const engine = this.live ?? (this.opening && await this.opening);
      if (!engine) return;
      try {
        await this.remember();
        await engine.clear();
        await engine.send({type:'panel', name:'reset', value:0});
      } finally {
        engine.close();
        const context = this.context;
        this.live = undefined;
        this.context = undefined;
        if (context?.state !== 'closed') await context?.close();
        this.powered(false);
      }
    })().finally(() => { this.closing = undefined; });
    return this.closing;
  }

  async replaceFirmware(rom?: Uint8Array, name = 'Built-in open firmware') {
    const digest = rom && await crypto.subtle.digest('SHA-1', new Uint8Array(rom));
    const id = digest ? Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('') : 'open';
    const wasOn = this.active;
    await this.powerOff();
    this.ramKey = RAM_PREFIX + id;
    this.ram = loadRam(this.ramKey);
    this.firmware = rom;
    this.firmwareLabel = id === STOCK808_SHA1 ? `Original 808 controller ROM · ${name}` : rom ? `User controller ROM · ${name}` : name;
    if (wasOn) await this.powerOn();
  }
}
