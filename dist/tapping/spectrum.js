// SPDX-License-Identifier: AGPL-3.0-only
export const BAND_EDGES = [28, 65, 115, 200, 450, 1200, 3200, 10000];
export const bands = BAND_EDGES.length - 1;
export const toDb = (power) => 10 * Math.log10(Math.max(1e-14, power));
export const toPower = (db) => 10 ** (db / 10);
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export function quantile(values, q) {
    if (!values.length)
        throw new RangeError("Empty sample");
    const sorted = [...values].sort((a, b) => a - b);
    const k = q * (sorted.length - 1), i = Math.floor(k);
    return (sorted[i] +
        (k - i) * (sorted[Math.min(i + 1, sorted.length - 1)] - sorted[i]));
}
let loading;
async function load() {
    const url = new URL("../../engines/tap-fft.wasm", import.meta.url);
    if (url.protocol === "file:") {
        const fs = "node:fs/promises";
        const { readFile } = await import(fs);
        return WebAssembly.compile(await readFile(url));
    }
    const response = await fetch(url);
    if (!response.ok)
        throw new Error("Tap FFT load failed: HTTP " + response.status);
    return WebAssembly.compile(await response.arrayBuffer());
}
export class Spectrum {
    kernel;
    rate;
    hop;
    size;
    output;
    input;
    fill = 0;
    frame = 0;
    constructor(kernel, rate) {
        this.kernel = kernel;
        this.rate = rate;
        this.hop = Math.round(rate / 250);
        this.size = 2 ** Math.round(Math.log2(rate * 0.042667));
        if (!kernel.tap_init(rate, this.size, this.hop))
            throw new RangeError("Unsupported FFT setup");
        this.input = new Float32Array(kernel.memory.buffer, kernel.tap_input(), this.hop);
        this.output = new Float32Array(kernel.memory.buffer, kernel.tap_output(), bands + 6);
    }
    static async open(rate) {
        if (!Number.isInteger(rate) || rate < 16000 || rate > 96000)
            throw new RangeError("Tap input supports 16000–96000 Hz");
        loading ??= load().catch((e) => {
            loading = undefined;
            throw e;
        });
        const instance = await WebAssembly.instantiate(await loading, {
            env: { cos: Math.cos, sin: Math.sin },
        });
        return new Spectrum(instance.exports, rate);
    }
    // The callback receives borrowed data valid through the next hop.
    push(pcm, each) {
        if (!(pcm instanceof Float32Array))
            throw new TypeError("Expected Float32Array microphone PCM");
        for (const sample of pcm)
            if (!Number.isFinite(sample))
                throw new RangeError("Microphone PCM must be finite");
        for (let pos = 0; pos < pcm.length;) {
            const take = Math.min(this.hop - this.fill, pcm.length - pos);
            this.input.set(pcm.subarray(pos, pos + take), this.fill);
            this.fill += take;
            pos += take;
            if (this.fill === this.hop) {
                this.kernel.tap_frame();
                this.frame += this.hop;
                this.fill = 0;
                each(this.frame, this.output);
            }
        }
    }
}
