// Measures for generated sound (C-097), the same ones MOOD.md section 2.0 gives for Gilles's reference videos: loudness,
// strongest tone and energy by band. Used by tests/engineVoice.test.mjs (Node) and tests/smoke.mjs (browser graph).

/** Level of the master bus in audio.ts: what reaches the speakers is a voice times this. */
export const MASTER_LEVEL = 0.36;

function powerSpectrum(samples) {
  let n = 1;
  while (n * 2 <= samples.length) n *= 2;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = samples[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(a * k);
        const s = Math.sin(a * k);
        const p = i + k;
        const q = p + len / 2;
        const xr = re[q] * c - im[q] * s;
        const xi = re[q] * s + im[q] * c;
        re[q] = re[p] - xr;
        im[q] = im[p] - xi;
        re[p] += xr;
        im[p] += xi;
      }
    }
  }
  return Float64Array.from({ length: n / 2 }, (_, i) => re[i] ** 2 + im[i] ** 2);
}

/** { rmsDb, peak, toneHz (25-400 Hz), share(from, to) = share of the energy above 20 Hz, 0 to 1 }. */
export function measureVoice(samples, sampleRate) {
  let sum = 0;
  let peak = 0;
  for (const v of samples) {
    sum += v * v;
    peak = Math.max(peak, Math.abs(v));
  }
  const power = powerSpectrum(samples);
  const hz = sampleRate / 2 / power.length;
  const share = (from, to) => {
    let band = 0;
    let all = 0;
    power.forEach((p, i) => {
      const f = i * hz;
      if (f >= 20) all += p;
      if (f >= from && f < to) band += p;
    });
    return band / (all || 1);
  };
  let toneHz = 0;
  let best = 0;
  for (let i = Math.ceil(25 / hz) + 2; i * hz < 400; i++) {
    const p = power[i - 2] + power[i - 1] + power[i] + power[i + 1] + power[i + 2];
    if (p > best) {
      best = p;
      toneHz = i * hz;
    }
  }
  return { rmsDb: 20 * Math.log10(Math.sqrt(sum / samples.length) || 1e-9), peak, toneHz, share };
}
