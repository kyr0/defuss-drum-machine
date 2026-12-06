import { StereoRing, STOP } from "./ring.js";
declare class AudioWorkletProcessor {
  constructor();
}
declare function registerProcessor(
  name: string,
  processor: typeof DrumOutput,
): void;
class DrumOutput extends AudioWorkletProcessor {
  private ring: StereoRing;
  private total = 0;
  constructor({
    processorOptions,
  }: {
    processorOptions: { shared: SharedArrayBuffer };
  }) {
    super();
    this.ring = new StereoRing(processorOptions.shared);
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    if (Atomics.load(this.ring.control, STOP)) return false;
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
