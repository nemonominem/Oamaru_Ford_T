/**
 * C-192: a picture of loose stones heaped on each other, from numbers, so it needs no file and no canvas. It repeats without a
 * seam. Drawn small it is shingle, drawn large it is broken stone: the metres of one repeat are the user's choice.
 * Grey only: the colour comes from the corners of the shape it lies on. `mean` is its mean light, to be divided out there.
 */
export const STONE_PICTURE = {
  size: 512,
  /** Stones to one repeat: how many, their half-length as a share of the picture, and how high they lie in the heap. */
  heaps: [
    { stones: 1500, from: 0.012, to: 0.022, liesAt: [0, 0.5] },
    { stones: 420, from: 0.022, to: 0.038, liesAt: [0.25, 0.9] },
    { stones: 70, from: 0.038, to: 0.058, liesAt: [0.6, 1.1] },
  ],
  /** How dark the holes are that go down to the bottom of the heap. */
  hole: 0.16,
} as const;

/** RGBA pixels, and the mean of their light (linear, 0 to 1). */
export function drawStones(): { data: Uint8Array; size: number; mean: number } {
  const { size, heaps, hole } = STONE_PICTURE;
  const height = new Float32Array(size * size).fill(-1);
  const light = new Float32Array(size * size).fill(hole);
  let seed = 1914;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const heap of heaps) {
    for (let n = 0; n < heap.stones; n++) {
      const [cx, cy] = [next() * size, next() * size];
      const long = (heap.from + (heap.to - heap.from) * next()) * size;
      const short = long * (0.6 + 0.35 * next());
      const turn = next() * Math.PI;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const lies = heap.liesAt[0] + (heap.liesAt[1] - heap.liesAt[0]) * next();
      const tone = 0.5 + 0.38 * next();
      const [tiltX, tiltY] = [(next() - 0.5) * 0.5, (next() - 0.5) * 0.5];
      const reach = Math.ceil(long * 1.1);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const [u, v] = [(dx * cos + dy * sin) / long, (dy * cos - dx * sin) / short];
          // Between an ellipse and a box: a worn stone with blunt corners.
          const out = Math.abs(u) ** 2.7 + Math.abs(v) ** 2.7;
          if (out >= 1) continue;
          const at = ((((cy | 0) + dy + size) % size) * size) + (((cx | 0) + dx + size) % size);
          const top = lies + 0.5 * (1 - out) + 0.25 * (u * tiltX + v * tiltY);
          if (top <= height[at]) continue;
          height[at] = top;
          // The light falls in from one side, and less of it deeper down.
          const facing = 1 - 0.3 * out * ((dx + dy) / (long + short)) * 2 + u * tiltX * 0.5 + v * tiltY * 0.5;
          const rim = 1 - 0.55 * out ** 4;
          light[at] = Math.max(hole, Math.min(1, tone * facing * rim * (0.6 + 0.4 * Math.min(1, lies))));
        }
      }
    }
  }
  const data = new Uint8Array(size * size * 4);
  let sum = 0;
  light.forEach((lit, i) => {
    sum += lit;
    data.fill(Math.round((lit <= 0.0031308 ? lit * 12.92 : 1.055 * lit ** (1 / 2.4) - 0.055) * 255), i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255;
  });
  return { data, size, mean: sum / light.length };
}
