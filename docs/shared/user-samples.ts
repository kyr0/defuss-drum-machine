// Samples the player drops on an instrument's label. The instrument then plays that file instead of its emulated
// circuit or factory recording, on this device only: the files stay in this browser's IndexedDB as dropped and are
// decoded once per AudioContext. If IndexedDB refuses (storage blocked), a dropped file lasts until the page closes.
// Why IndexedDB and not localStorage, where the presets live: VERIFIED: Web Storage holds strings only, so a WAV would
// be stored base64-encoded at 4/3 of its size; IndexedDB keeps the ArrayBuffer itself. Why the original file and not
// decoded PCM: the browser resamples it to each AudioContext's rate when decoding, and the file is the smaller form.
// VERIFIED: tests/docs/browser.py and tests/docs/dm808.py drop a WAV, reload (808), play it from the sequencer and reset.
const DB = 'defuss-drum-samples', STORE = 'samples';
interface Entry { name: string; bytes: ArrayBuffer }

const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
let opening: Promise<IDBDatabase> | undefined;
function database() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}
async function store(mode: IDBTransactionMode) {
  return (await database()).transaction(STORE, mode).objectStore(STORE);
}

export class UserSamples {
  private entries = new Map<string, Entry>();
  private decoded = new WeakMap<BaseAudioContext, Map<string, Promise<AudioBuffer>>>();
  /** `machine` keeps each panel's samples apart in the shared database. */
  constructor(private machine: string) {}
  private key(id: string) { return this.machine + ':' + id; }

  /** Reads this machine's saved samples; resolves with their ids. */
  async load(): Promise<string[]> {
    try {
      const keys = await done((await store('readonly')).getAllKeys()) as string[];
      for (const key of keys.filter(k => k.startsWith(this.machine + ':'))) {
        const entry = await done((await store('readonly')).get(key)) as Entry | undefined;
        if (entry?.bytes instanceof ArrayBuffer && typeof entry.name === 'string') this.entries.set(key.slice(this.machine.length + 1), entry);
      }
    } catch { /* No IndexedDB: dropped files last for this page only. */ }
    return [...this.entries.keys()];
  }
  has(id: string) { return this.entries.has(id); }
  name(id: string) { return this.entries.get(id)?.name; }
  ids() { return [...this.entries.keys()]; }

  /** Checks that the browser can decode `file`, then keeps it for instrument `id`. */
  async set(id: string, file: File) {
    const bytes = await file.arrayBuffer();
    try {
      await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.slice(0));
    } catch {
      throw new Error(`${file.name} is not an audio file this browser can decode.`);
    }
    const entry = {name: file.name, bytes};
    this.entries.set(id, entry);
    this.decoded = new WeakMap();
    try { await done((await store('readwrite')).put(entry, this.key(id))); } catch { /* Kept for this page only. */ }
  }
  async remove(id: string) {
    this.entries.delete(id);
    this.decoded = new WeakMap();
    try { await done((await store('readwrite')).delete(this.key(id))); } catch { /* Nothing stored. */ }
  }
  /** The decoded sample for `context`, resampled to its rate by the browser. */
  buffer(context: BaseAudioContext, id: string): Promise<AudioBuffer> {
    const entry = this.entries.get(id);
    if (!entry) return Promise.reject(new Error('No sample for ' + id));
    let cache = this.decoded.get(context);
    if (!cache) this.decoded.set(context, cache = new Map());
    let buffer = cache.get(id);
    if (!buffer) cache.set(id, buffer = context.decodeAudioData(entry.bytes.slice(0)));
    return buffer;
  }
}

/** One instrument sounds one hit at a time, as a drum voice does: a new hit cuts the previous one after 3 ms. */
export class SamplePlayer {
  private sounding = new Map<string, {source: AudioBufferSourceNode; gain: GainNode}>();
  constructor(private context: BaseAudioContext, private destination: AudioNode) {}
  play(id: string, buffer: AudioBuffer, gain: number, when: number) {
    const at = Math.max(when, this.context.currentTime);
    const level = new GainNode(this.context, {gain});
    const source = new AudioBufferSourceNode(this.context, {buffer});
    source.connect(level).connect(this.destination);
    const previous = this.sounding.get(id);
    if (previous) {
      previous.gain.gain.setTargetAtTime(0, at, 0.003);
      previous.source.stop(at + 0.03);
    }
    this.sounding.set(id, {source, gain: level});
    source.onended = () => { if (this.sounding.get(id)?.source === source) this.sounding.delete(id); };
    source.start(at);
  }
  stopAll() {
    for (const {source} of this.sounding.values()) source.stop();
    this.sounding.clear();
  }
}

/** Lets `element` take a dropped file; it carries `data-drop` while a file is dragged over it. */
export function dropFile(element: Element, onFile: (file: File) => void) {
  const over = (event: Event) => {
    const drag = event as DragEvent;
    if (!drag.dataTransfer?.types.includes('Files')) return;
    drag.preventDefault();
    drag.dataTransfer.dropEffect = 'copy';
    element.setAttribute('data-drop', '');
  };
  element.addEventListener('dragenter', over);
  element.addEventListener('dragover', over);
  element.addEventListener('dragleave', () => element.removeAttribute('data-drop'));
  element.addEventListener('drop', (event) => {
    const drag = event as DragEvent;
    element.removeAttribute('data-drop');
    const file = drag.dataTransfer?.files[0];
    if (!file) return;
    drag.preventDefault();
    onFile(file);
  });
}
