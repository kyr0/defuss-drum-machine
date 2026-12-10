// Single producer (worker), single consumer (AudioWorklet). Publish counters after copying PCM.
export const READ = 0, WRITE = 1, STOP = 2, UNDERRUNS = 3, MISSING = 4, LATE = 5, WAKE = 6;
export const HEADER = 64;
export const RENDERED = 0;
export class StereoRing {
    shared;
    control;
    totals;
    samples;
    capacity;
    lastPlayed = 0;
    playback;
    mask;
    constructor(shared) {
        this.shared = shared;
        this.control = new Int32Array(shared, 0, 8);
        this.totals = new BigInt64Array(shared, 32, 2);
        this.playback = new Int32Array(shared, 48, 3);
        this.samples = new Float32Array(shared, HEADER);
        this.capacity = this.samples.length / 2;
        this.mask = this.capacity - 1;
    }
    static make(frames) {
        if (!Number.isInteger(frames) ||
            frames < 512 ||
            frames > 65536 ||
            (frames & (frames - 1)) !== 0)
            throw new RangeError("latencyFrames must be a power of two from 512 to 65536");
        return new StereoRing(new SharedArrayBuffer(HEADER + frames * 8));
    }
    get available() {
        return ((Atomics.load(this.control, WRITE) - Atomics.load(this.control, READ)) >>>
            0);
    }
    publishPlayed(total) {
        Atomics.add(this.playback, 0, 1);
        Atomics.store(this.playback, 1, total >>> 0);
        Atomics.store(this.playback, 2, Math.floor(total / 4294967296));
        Atomics.add(this.playback, 0, 1);
    }
    get played() {
        for (let attempt = 0; attempt < 4; ++attempt) {
            const seq = Atomics.load(this.playback, 0);
            const lo = Atomics.load(this.playback, 1) >>> 0, hi = Atomics.load(this.playback, 2);
            if (!(seq & 1) && seq === Atomics.load(this.playback, 0)) {
                this.lastPlayed = hi * 4294967296 + lo;
                break;
            }
        }
        return this.lastPlayed;
    }
    write(left, right, frames) {
        const write = Atomics.load(this.control, WRITE);
        for (let i = 0; i < frames; ++i) {
            const index = (write + i) & this.mask;
            this.samples[index] = left[i];
            this.samples[index + this.capacity] = right[i];
        }
        Atomics.store(this.control, WRITE, write + frames);
    }
    writeInterleaved(pcm, frames) {
        const write = Atomics.load(this.control, WRITE);
        for (let i = 0; i < frames; ++i) {
            const index = (write + i) & this.mask;
            this.samples[index] = pcm[2 * i];
            this.samples[index + this.capacity] = pcm[2 * i + 1];
        }
        Atomics.store(this.control, WRITE, write + frames);
    }
    read(left, right) {
        const read = Atomics.load(this.control, READ);
        const count = Math.min(left.length, (Atomics.load(this.control, WRITE) - read) >>> 0);
        for (let i = 0; i < count; ++i) {
            const index = (read + i) & this.mask;
            left[i] = this.samples[index];
            right[i] = this.samples[index + this.capacity];
        }
        if (count < left.length) {
            left.fill(0, count);
            right.fill(0, count);
            Atomics.add(this.control, UNDERRUNS, 1);
            Atomics.add(this.control, MISSING, left.length - count);
        }
        Atomics.store(this.control, READ, read + count);
        Atomics.add(this.control, WAKE, 1);
        Atomics.notify(this.control, WAKE, 1);
        return count;
    }
}
