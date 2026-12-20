// No output connection: microphone samples go only to the press-to-talk port.
// The integer accumulator keeps 44.1 kHz and 48 kHz inputs aligned across render quanta.
const TARGET = 16000;
const PACKET = 320; // 20 ms of PCM16

class BoardMicrophone extends AudioWorkletProcessor {
  constructor() {
    super();
    this.active = true;
    this.frame = new DataView(new ArrayBuffer(PACKET * 2));
    this.index = this.weight = this.sum = 0;
    this.port.onmessage = () => { this.active = false; this.frame = null; };
    // Fourth-order low-pass before decimation. Keep speech below the 8 kHz output Nyquist limit.
    this.filters = [];
    if (sampleRate > TARGET) {
      const w = 2 * Math.PI * 7100 / sampleRate;
      for (const q of [0.5411961, 1.306563]) {
        const a = Math.sin(w) / (2 * q);
        this.filters.push({ b: (1 - Math.cos(w)) / (2 * (1 + a)), a1: -2 * Math.cos(w) / (1 + a),
          a2: (1 - a) / (1 + a), z1: 0, z2: 0 });
      }
    }
  }

  process([channels]) {
    if (!this.active) return false;
    if (!channels?.length) return true;
    for (let i = 0; i < channels[0].length; i++) {
      let x = 0;
      for (const channel of channels) x += channel[i];
      x /= channels.length;
      for (const f of this.filters) {
        const y = f.b * x + f.z1;
        f.z1 = 2 * f.b * x - f.a1 * y + f.z2;
        f.z2 = f.b * x - f.a2 * y;
        x = y;
      }
      let left = TARGET;
      while (left > 0) {
        const weight = Math.min(left, sampleRate - this.weight);
        this.sum += weight * x;
        this.weight += weight;
        left -= weight;
        if (this.weight < sampleRate) continue;
        const value = Math.max(-32768, Math.min(32767, Math.round(32768 * this.sum / sampleRate)));
        this.frame.setInt16(2 * this.index++, value, true);
        this.sum = this.weight = 0;
        if (this.index === PACKET) {
          const packet = this.frame.buffer;
          this.port.postMessage(packet, [packet]);
          this.frame = new DataView(new ArrayBuffer(PACKET * 2));
          this.index = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('board-microphone', BoardMicrophone);
