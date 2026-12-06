// The audio thread only copies microphone PCM. FFT, calibration, and grid fitting run elsewhere.
export {};
declare const currentFrame: number;
declare class AudioWorkletProcessor {
  port: MessagePort;
}
declare function registerProcessor(name: string, c: typeof Capture): void;
class Capture extends AudioWorkletProcessor {
  private output?: MessagePort;
  private block = new Float32Array(512);
  private returned: Float32Array<ArrayBuffer>[] = [];
  private used = 0;
  private first = 0;
  constructor() {
    super();
    this.port.onmessage = ({ data }) => {
      const p: MessagePort = data;
      this.output = p;
      p.onmessage = (e) => {
        if (this.returned.length < 8) this.returned.push(e.data);
      };
    };
  }
  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    const mono = inputs[0]?.[0];
    const out = outputs[0]?.[0];
    out?.fill(0);
    if (!this.output || !out) return true;
    for (let i = 0; i < out.length; ) {
      if (!this.used) this.first = currentFrame + i;
      const take = Math.min(out.length - i, this.block.length - this.used);
      if (mono)
        for (let j = 0; j < take; j++) this.block[this.used + j] = mono[i + j];
      else this.block.fill(0, this.used, this.used + take);
      this.used += take;
      i += take;
      if (this.used === this.block.length) {
        this.output.postMessage({ first: this.first, pcm: this.block }, [
          this.block.buffer,
        ]);
        this.block = this.returned.pop() ?? new Float32Array(512);
        this.used = 0;
      }
    }
    return true;
  }
}
registerProcessor("defuss-microphone-taps-v1", Capture);
