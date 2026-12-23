// The brass-era Ford script as pen strokes (C-131 G10 and G11), for the radiator shell and the running boards.
//
// Plain numbers, no three.js: each stroke is a list of [x, y, width] points in units of the capital's height, joined by
// a smooth curve. Drawn after the lettering on 1909-1914 radiators (HISTORY.md H-083), not traced from a photograph.
// src/sim/modelTFittings.ts sweeps the strokes into raised metal.

export type PenPoint = readonly [x: number, y: number, width: number];

export const FORD_SCRIPT_STROKES: readonly (readonly PenPoint[])[] = [
  // F: the long wavy top bar with its curl at the left
  [[0.3, 0.62, 0.03], [0.14, 0.6, 0.05], [0.06, 0.74, 0.08], [0.18, 0.92, 0.1], [0.46, 0.97, 0.11], [0.78, 0.9, 0.1], [1.06, 0.9, 0.08], [1.22, 1.02, 0.03]],
  // F: stem, leaning, ending in a hook to the left
  [[0.74, 0.9, 0.06], [0.66, 0.66, 0.11], [0.56, 0.34, 0.12], [0.42, 0.08, 0.1], [0.2, -0.02, 0.07], [0.06, 0.08, 0.05], [0.12, 0.2, 0.03]],
  // F: middle bar
  [[0.4, 0.47, 0.03], [0.62, 0.5, 0.08], [0.86, 0.56, 0.03]],
  // o
  [[1.16, 0.5, 0.05], [0.98, 0.42, 0.1], [0.9, 0.2, 0.11], [1.0, 0.03, 0.09], [1.16, 0.08, 0.08], [1.26, 0.28, 0.1], [1.2, 0.48, 0.07], [1.1, 0.5, 0.04]],
  // r, joined from the top of the o
  [[1.2, 0.46, 0.03], [1.36, 0.4, 0.04], [1.5, 0.52, 0.07], [1.46, 0.28, 0.11], [1.4, 0.02, 0.1]],
  [[1.45, 0.24, 0.04], [1.56, 0.42, 0.07], [1.7, 0.5, 0.1], [1.76, 0.42, 0.06]],
  // d: bowl, then the tall stem leaning right and its tail
  [[2.16, 0.46, 0.05], [1.98, 0.48, 0.07], [1.84, 0.32, 0.11], [1.84, 0.1, 0.11], [1.98, 0.02, 0.08], [2.12, 0.14, 0.05], [2.2, 0.34, 0.04]],
  [[2.44, 1.0, 0.05], [2.36, 0.8, 0.1], [2.24, 0.44, 0.12], [2.18, 0.14, 0.11], [2.28, 0.02, 0.07], [2.46, 0.14, 0.03]],
];

/** Extent of the strokes' centrelines, so callers can centre and scale the word. */
export const FORD_SCRIPT_BOUNDS = (() => {
  const xs = FORD_SCRIPT_STROKES.flatMap((s) => s.map((p) => p[0]));
  const ys = FORD_SCRIPT_STROKES.flatMap((s) => s.map((p) => p[1]));
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) } as const;
})();

/** A stroke resampled along a Catmull-Rom curve through its points: `per` steps for each span. */
export function sampleStroke(stroke: readonly PenPoint[], per = 6): [number, number, number][] {
  const at = (i: number) => stroke[Math.max(0, Math.min(stroke.length - 1, i))];
  const out: [number, number, number][] = [];
  for (let i = 0; i < stroke.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < per; s++) {
      const t = s / per;
      const cr = (k: 0 | 1) =>
        0.5 *
        (2 * p1[k] +
          (p2[k] - p0[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
      out.push([cr(0), cr(1), p1[2] + (p2[2] - p1[2]) * t]);
    }
  }
  const last = stroke[stroke.length - 1];
  out.push([last[0], last[1], last[2]]);
  return out;
}
