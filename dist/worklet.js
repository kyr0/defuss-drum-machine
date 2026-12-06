import { StereoRing, STOP } from "./ring.js";
class DrumOutput extends AudioWorkletProcessor {
    ring;
    total = 0;
    constructor({ processorOptions, }) {
        super();
        this.ring = new StereoRing(processorOptions.shared);
    }
    process(_inputs, outputs) {
        if (Atomics.load(this.ring.control, STOP))
            return false;
        const stereo = outputs[0];
        if (stereo?.length === 2) {
            const n = this.ring.read(stereo[0], stereo[1]);
            this.total += n;
            this.ring.publishPlayed(this.total);
        }
        return true;
    }
}
registerProcessor("defuss-drum-machine-output-v1", DrumOutput);
