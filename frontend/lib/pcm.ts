/** Turns raw 16-bit sound into samples. A chunk can end in the middle of one, so keep the rest. */
export function pcmReader(): (chunk: Uint8Array) => Float32Array<ArrayBuffer> {
  let kept = new Uint8Array(0);
  return (chunk) => {
    const bytes = new Uint8Array(kept.length + chunk.length);
    bytes.set(kept);
    bytes.set(chunk, kept.length);
    const samples = new Float32Array(bytes.length >> 1);
    const view = new DataView(bytes.buffer);
    for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
    kept = bytes.slice(samples.length * 2);
    return samples;
  };
}
