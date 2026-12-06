class Capture extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    this.left = new Float32Array(opts.processorOptions.frames);
    this.right = new Float32Array(this.left.length);
    this.count = 0;
  }
  process(inputs, outputs) {
    const input = inputs[0],
      out = outputs[0];
    if (input.length < 2) return true;
    const n = Math.min(input[0].length, this.left.length - this.count);
    for (let i = 0; i < n; i++) {
      this.left[this.count + i] = input[0][i];
      this.right[this.count + i] = input[1][i];
    }
    out[0].set(input[0]);
    out[1].set(input[1]);
    this.count += n;
    if (this.count === this.left.length) {
      this.port.postMessage({ left: this.left, right: this.right }, [
        this.left.buffer,
        this.right.buffer,
      ]);
      return false;
    }
    return true;
  }
}
registerProcessor("record-test-output", Capture);
