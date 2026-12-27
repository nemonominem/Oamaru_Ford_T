// Stone worked with the chisel, as a picture computed from numbers (C-211): a height for every point, lit from above and from the left,
// dark in the grooves. For faces so fine that corners would be wasted on them.

/** The worm-eaten face of the Harbour Board's stones: points, and points to a metre. The pattern repeats every `pitchM`, about, in all directions. */
export const WORM = { w: 288, h: 192, perM: 320, pitchM: 0.036 } as const;

/** `deep`: cut deep enough for the grooves to lie in the dark, as on the Loan and Mercantile store. */
export function wormPicture(deep: boolean): Uint8ClampedArray<ArrayBuffer> {
  const { w, h, perM, pitchM } = WORM;
  let seed = 29;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Waves of one length from all sides: their sum winds about zero like the tracks of worms.
  const waves = Array.from({ length: 14 }, (_, i) => {
    const a = ((i + dice()) / 14) * Math.PI * 2;
    const k = ((Math.PI * 2) / (pitchM * perM)) * (0.85 + 0.3 * dice());
    return [Math.cos(a) * k, Math.sin(a) * k, dice() * Math.PI * 2];
  });
  const high = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sum = 0;
    for (const [kx, ky, at] of waves) sum += Math.sin(x * kx + y * ky + at);
    const t = Math.min(1, Math.max(0, deep ? (sum / 14 + 0.025) * 5 + 0.5 : (sum / 14 + 0.06) * 3.4 + 0.5));
    high[y * w + x] = t * t * (3 - 2 * t);
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (dx: number, dy: number) => high[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))];
    const slope = (at(1, 0) - at(-1, 0)) * 0.35 + (at(0, 1) - at(0, -1)) * 0.75;
    const light = (deep ? 0.3 + 0.62 * at(0, 0) : 0.66 + 0.26 * at(0, 0)) + 0.26 * slope;
    out.set([226 * light, 214 * light * (0.96 + 0.04 * light), 190 * light * (0.88 + 0.12 * light), 255], (y * w + x) * 4);
  }
  return out;
}
