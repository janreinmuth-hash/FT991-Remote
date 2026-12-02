class Ft8Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 12000;
    this.held = 0;
    this.sum = 0;
    this.count = 0;
    this.buf = new Float32Array(2400);
    this.n = 0;
  }

  process(inputs) {
    const channels = inputs[0];
    if (!channels?.length) return true;
    const left = channels[0];
    const right = channels[1];
    for (let i = 0; i < left.length; i += 1) {
      const sample = right ? (left[i] + right[i]) * 0.5 : left[i];
      this.sum += sample;
      this.count += 1;
      this.held += 1;
      if (this.held < this.ratio) continue;
      this.buf[this.n] = this.sum / this.count;
      this.n += 1;
      this.sum = 0;
      this.count = 0;
      this.held -= this.ratio;
      if (this.n === this.buf.length) {
        const block = this.buf;
        this.buf = new Float32Array(block.length);
        this.n = 0;
        this.port.postMessage(block, [block.buffer]);
      }
    }
    return true;
  }
}

registerProcessor("ft8-capture", Ft8Capture);
