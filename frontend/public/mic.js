// Runs on the audio thread: turns the microphone into 30 ms pieces of 16-bit sound at 16 kHz.
const PIECE = 480;

class Mic extends AudioWorkletProcessor {
  raw = new Float32Array(Math.round(sampleRate * 0.03));
  filled = 0;

  process([[channel]]) {
    for (const sample of channel ?? []) {
      this.raw[this.filled++] = sample;
      if (this.filled === this.raw.length) this.send();
    }
    return true;
  }

  /** Microphones run at 44 or 48 kHz. Averaging neighbours is good enough for speech. */
  send() {
    const piece = new Int16Array(PIECE);
    const step = this.raw.length / PIECE;
    for (let i = 0; i < PIECE; i++) {
      const from = Math.floor(i * step);
      const to = Math.max(from + 1, Math.floor((i + 1) * step));
      let sum = 0;
      for (let at = from; at < to; at++) sum += this.raw[at];
      piece[i] = Math.max(-1, Math.min(1, sum / (to - from))) * 32767;
    }
    this.filled = 0;
    this.port.postMessage(piece, [piece.buffer]);
  }
}

registerProcessor("mic", Mic);
