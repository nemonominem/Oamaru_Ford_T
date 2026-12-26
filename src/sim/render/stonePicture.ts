/**
 * C-192: pictures of loose stones heaped on each other, from numbers, so they need no file and no canvas. They repeat without a
 * seam. The metres of one repeat are the user's choice. The paint comes from the corners of the shape a picture lies on; the
 * picture only makes one stone differ from the next. `mean` is its mean light, to be divided out there.
 */
export const STONE_PICTURES = {
  /** Blunt stones of one rock. Drawn small it is the beach, drawn large the edge of the land and the mole. */
  broken: {
    size: 512,
    /** Stones to one repeat: how many, their half-length as a share of the picture, and how high they lie in the heap. */
    heaps: [
      { stones: 1500, from: 0.012, to: 0.022, liesAt: [0, 0.5] },
      { stones: 420, from: 0.022, to: 0.038, liesAt: [0.25, 0.9] },
      { stones: 70, from: 0.038, to: 0.058, liesAt: [0.6, 1.1] },
    ],
    /** 2 is an ellipse, more is squarer. */
    corners: 2.7,
    /** Lightest and darkest stone, before shading. */
    tones: [0.5, 0.88],
    /** Red, green and blue of the kinds of stone; each stone is one of them. */
    kinds: [[1, 1, 1]],
    /** How dark the holes are that go down to the bottom of the heap. */
    hole: 0.16,
  },
  /** The gravel under the railway: small, mixed, mostly grey, with darker, browner and a few white ones. */
  gravel: {
    size: 512,
    heaps: [
      { stones: 5200, from: 0.005, to: 0.01, liesAt: [0, 0.6] },
      { stones: 1500, from: 0.009, to: 0.017, liesAt: [0.2, 0.8] },
      { stones: 170, from: 0.016, to: 0.028, liesAt: [0.5, 1] },
    ],
    corners: 2.1,
    tones: [0.3, 0.72],
    kinds: [[1, 1, 1], [0.95, 1, 1.05], [0.97, 1, 1.02], [1, 1, 0.99], [1.1, 1, 0.86], [1.16, 0.98, 0.82], [0.62, 0.64, 0.67], [1.32, 1.3, 1.24]],
    hole: 0.12,
  },
} as const;
/** A wall of rough stone laid in lime mortar: stones of all sizes in rough courses, no two joints in line. */
export const LAID_PICTURES = {
  rubble: {
    size: 512,
    /** Heights of the courses, in turn, as weights; the stones of a course are `long` times as long as it is high. */
    courses: [1, 0.7, 1.25, 0.8, 1.1, 0.65, 1.2, 0.9, 0.75, 1.05],
    long: [0.8, 2.1],
    /** This share of the stones is two flat ones on each other. */
    split: 0.3,
    /** How far the joints wander and how wide the mortar is, as shares of the picture. */
    wander: 0.011,
    mortar: 0.0052,
    tones: [0.34, 0.78],
    /** Brown, buff, grey and rust-brown faces. */
    kinds: [[1.1, 0.96, 0.76], [1.16, 1, 0.76], [1, 0.97, 0.9], [1.24, 0.93, 0.66], [0.94, 0.96, 0.95]],
    mortarPaint: [0.74, 0.68, 0.57],
  },
} as const;
export type LaidPicture = keyof typeof LAID_PICTURES;
export type StonePicture = keyof typeof STONE_PICTURES;

/** RGBA pixels of a laid wall, and the mean of their light. It repeats without a seam both ways. */
export function drawLaid(which: LaidPicture): { data: Uint8Array; size: number; mean: number } {
  const L = LAID_PICTURES[which];
  const { size } = L;
  /** An even number from 0 to 1 for a stone and a purpose. */
  const pick = (a: number, b: number, c: number) => {
    const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const TURN = Math.PI * 2;
  /** Slow and quick waves that fit the picture a whole number of times. */
  const wave = (u: number, v: number, k: number) =>
    (Math.sin(TURN * (3 * u + 2 * v + k * 0.31)) + Math.sin(TURN * (5 * v - 4 * u + k * 0.57)) + 0.6 * Math.sin(TURN * (11 * u + 7 * v + k * 0.13)) + 0.5 * Math.sin(TURN * (13 * v - 9 * u + k * 0.77))) / 3.1;
  const total = L.courses.reduce((a, b) => a + b, 0);
  let foot = 0;
  const courses = L.courses.map((c, row) => {
    const h = c / total;
    const widths: number[] = [];
    for (let x = 0; x < 1; ) {
      widths.push(h * (L.long[0] + (L.long[1] - L.long[0]) * pick(row, widths.length, 1)));
      x += widths[widths.length - 1];
    }
    const scale = 1 / widths.reduce((a, b) => a + b, 0);
    let from = 0;
    const stones = widths.map((w) => ({ from, to: (from += w * scale) }));
    const course = { y0: foot, y1: (foot += h), stones, shift: pick(row, 0, 2) };
    return course;
  });
  const data = new Uint8Array(size * size * 4);
  let sum = 0;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const [u0, v0] = [(i + 0.5) / size, (j + 0.5) / size];
      const v = (v0 + wave(u0, v0, 1) * L.wander + 1) % 1;
      const row = Math.min(courses.length - 1, Math.max(0, courses.findIndex((c) => v < c.y1)));
      const c = courses[row];
      const u = (u0 + wave(u0, v0, 2) * L.wander + c.shift + 1) % 1;
      const at = Math.max(0, c.stones.findIndex((s) => u < s.to));
      const s = c.stones[at];
      let [y0, y1, part] = [c.y0, c.y1, 0];
      if (pick(row, at, 3) < L.split) {
        const cut = y0 + (y1 - y0) * (0.4 + 0.2 * pick(row, at, 4));
        if (v < cut) y1 = cut;
        else [y0, part] = [cut, 1];
      }
      // Blunt corners: near one, both edges count.
      const [ex, ey] = [Math.min(u - s.from, s.to - u), Math.min(v - y0, y1 - v)];
      const round = 0.012;
      const edge = ex < round && ey < round ? round - Math.hypot(round - ex, round - ey) : Math.min(ex, ey);
      const id = row * 40 + at * 2 + part;
      const grain = 0.5 + 0.5 * wave(u0 * 3, v0 * 3, id);
      const fine = pick(i, j, 5);
      let lit: number[];
      if (edge < L.mortar) lit = L.mortarPaint.map((m) => m * (0.9 + 0.1 * fine));
      else {
        const tone = L.tones[0] + (L.tones[1] - L.tones[0]) * pick(id, 1, 6);
        const rim = Math.min(1, (edge - L.mortar) / 0.006);
        // Light from above: the top edge of a stone is bright, the foot dark.
        const lean = (v - (y0 + y1) / 2) / (y1 - y0);
        const light = tone * (0.72 + 0.28 * rim) * (1 + 0.16 * lean) * (0.86 + 0.2 * grain + 0.08 * fine);
        lit = L.kinds[Math.floor(pick(id, 2, 7) * L.kinds.length)].map((k) => k * light);
      }
      for (let k = 0; k < 3; k++) {
        const own = Math.min(1, lit[k]);
        sum += own / 3;
        data[(j * size + i) * 4 + k] = Math.round((own <= 0.0031308 ? own * 12.92 : 1.055 * own ** (1 / 2.4) - 0.055) * 255);
      }
      data[(j * size + i) * 4 + 3] = 255;
    }
  }
  return { data, size, mean: sum / (size * size) };
}

/** RGBA pixels, and the mean of their light (linear, 0 to 1). */
export function drawStones(which: StonePicture): { data: Uint8Array; size: number; mean: number } {
  const { size, heaps, hole, corners, tones, kinds } = STONE_PICTURES[which];
  const height = new Float32Array(size * size).fill(-1);
  const light = new Float32Array(size * size).fill(hole);
  const kindAt = new Uint8Array(size * size);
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
      const tone = tones[0] + (tones[1] - tones[0]) * next();
      const kind = Math.floor(next() * kinds.length);
      const [tiltX, tiltY] = [(next() - 0.5) * 0.5, (next() - 0.5) * 0.5];
      const reach = Math.ceil(long * 1.1);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const [u, v] = [(dx * cos + dy * sin) / long, (dy * cos - dx * sin) / short];
          // Between an ellipse and a box: a worn stone with blunt corners.
          const out = Math.abs(u) ** corners + Math.abs(v) ** corners;
          if (out >= 1) continue;
          const at = ((((cy | 0) + dy + size) % size) * size) + (((cx | 0) + dx + size) % size);
          const top = lies + 0.5 * (1 - out) + 0.25 * (u * tiltX + v * tiltY);
          if (top <= height[at]) continue;
          height[at] = top;
          kindAt[at] = kind;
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
    kinds[kindAt[i]].forEach((share, c) => {
      const own = Math.min(1, lit * share);
      sum += own / 3;
      data[i * 4 + c] = Math.round((own <= 0.0031308 ? own * 12.92 : 1.055 * own ** (1 / 2.4) - 0.055) * 255);
    });
    data[i * 4 + 3] = 255;
  });
  return { data, size, mean: sum / light.length };
}
