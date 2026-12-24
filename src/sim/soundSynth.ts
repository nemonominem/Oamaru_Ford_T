// Shared tools of the generated sounds (engineVoice.ts, streetSoundSynth.ts): numbers in, samples out, no audio context.

/** Buffers are rendered at this rate: nothing in them lies above 8 kHz, and it halves their size. */
export const VOICE_SAMPLE_RATE = 24000;

/** A resonance as [centre Hz, Q, level]. */
export type Resonance = readonly [number, number, number];

/** Small seeded generator: the same loops on every machine, and no draws taken from the game's own random stream. */
export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Band-pass resonances over `input`. With `loop`, the filters run over the signal twice and the second pass is kept,
 * so the end of the loop rings into its start and it repeats without a seam.
 */
export function resonate(input: Float32Array, bands: readonly Resonance[], sampleRate: number, loop: boolean): Float32Array {
  const out = new Float32Array(input.length);
  for (const [hz, q, level] of bands) {
    const w = (2 * Math.PI * hz) / sampleRate;
    const alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    const b0 = alpha / a0;
    const a1 = (-2 * Math.cos(w)) / a0;
    const a2 = (1 - alpha) / a0;
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let pass = loop ? 0 : 1; pass < 2; pass++) {
      for (let i = 0; i < input.length; i++) {
        const x = input[i];
        const y = b0 * (x - x2) - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = x;
        y2 = y1;
        y1 = y;
        if (pass === 1) out[i] += y * level;
      }
    }
  }
  return out;
}

export function scaleToRms(data: Float32Array, rms: number): Float32Array {
  let sum = 0;
  for (const v of data) sum += v * v;
  const k = sum > 0 ? rms / Math.sqrt(sum / data.length) : 0;
  for (let i = 0; i < data.length; i++) data[i] *= k;
  return data;
}

export function scaleToPeak(data: Float32Array, peak = 1): Float32Array {
  let top = 0;
  for (const v of data) top = Math.max(top, Math.abs(v));
  if (top > 0) for (let i = 0; i < data.length; i++) data[i] *= peak / top;
  return data;
}
