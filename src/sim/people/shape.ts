/**
 * Street people (C-141): the shape layer. Bodies and clothes are lofts (rings of points joined up) and patches laid on a
 * loft's own surface, so a lapel or an apron can never float off or sink into the coat under it. Plain numbers, no
 * three.js: streetPerson.ts turns the result into a skinned mesh, tests and previews read it as it is.
 *
 * Axes: +y up, +z the way the person faces, side 0 is -x (the rig's `left`), side 1 is +x.
 */
export type Rgb = readonly [number, number, number];
/** Up to four [bone, weight] pairs; weights add up to 1. */
export type Weights = readonly (readonly [number, number])[];

export interface Ring {
  /** Position along the loft's axis. */
  at: number;
  x?: number;
  /** Offset on the third axis (z for a loft along y, y for a loft along z). */
  o?: number;
  /** Half width, front half depth, back half depth. */
  rx: number;
  rf: number;
  rb: number;
  /** 1 = ellipse, below 1 = boxier. */
  square?: number;
  color: Rgb;
  weights: Weights | ((x: number, front: number) => Weights);
  /** Never left out by a coarser version (joints, colour edges). */
  keep?: boolean;
}

export interface LoftOptions {
  axis?: 'y' | 'z';
  capStart?: 'round' | 'flat' | 'open';
  capEnd?: 'round' | 'flat' | 'open';
  minSegments?: number;
  /** Folds: the radius varies by +-depth, `count` times round, growing from the first ring to the last. */
  folds?: { count: number; depth: number };
}

export interface FigureMesh {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  skinIndices: Uint16Array;
  skinWeights: Float32Array;
  indices: Uint16Array;
}

/** sRGB hex to the linear colour three.js expects in a vertex colour. */
export function rgb(hex: number, shade = 1): Rgb {
  const f = (c: number) => {
    const s = c / 255;
    return Math.min(1, (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * shade);
  };
  return [f((hex >> 16) & 255), f((hex >> 8) & 255), f(hex & 255)];
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Shares a point between two bones: `t` 0 is all `a`, 1 is all `b`. */
export const mix = (a: number, b: number, t: number): Weights => (t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]]);

const power = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

/** The point of a ring at `angle` from the front (0 = front, positive towards +x), as [across, offset]. */
function ringPoint(r: Ring, angle: number, scale = 1): [number, number] {
  const e = r.square ?? 1;
  const s = power(Math.sin(angle), e) * r.rx * scale;
  const c = power(Math.cos(angle), e);
  return [(r.x ?? 0) + s, (r.o ?? 0) + c * (c >= 0 ? r.rf : r.rb) * scale];
}

/** Weights part way between two, so a patch bends exactly as the cloth under it does. */
function blendWeights(a: Weights, b: Weights, t: number): Weights {
  const sum = new Map<number, number>();
  for (const [bone, w] of a) sum.set(bone, (sum.get(bone) ?? 0) + w * (1 - t));
  for (const [bone, w] of b) sum.set(bone, (sum.get(bone) ?? 0) + w * t);
  const top = [...sum].filter(([, w]) => w > 1e-4).sort((x, y) => y[1] - x[1]).slice(0, 4);
  const total = top.reduce((n, [, w]) => n + w, 0);
  return top.map(([bone, w]) => [bone, w / total] as const);
}

const weightsAt = (r: Ring, x: number, o: number): Weights => (typeof r.weights === 'function' ? r.weights(x, o) : r.weights);

const blendRing = (a: Ring, b: Ring, t: number): Ring => ({
  at: lerp(a.at, b.at, t),
  x: lerp(a.x ?? 0, b.x ?? 0, t),
  o: lerp(a.o ?? 0, b.o ?? 0, t),
  rx: lerp(a.rx, b.rx, t),
  rf: lerp(a.rf, b.rf, t),
  rb: lerp(a.rb, b.rb, t),
  square: lerp(a.square ?? 1, b.square ?? 1, t),
  color: a.color,
  weights: (x, o) => blendWeights(weightsAt(a, x, o), weightsAt(b, x, o), t),
});

/** How differently two rings at the same height are tied to the bones, 0 to 1. */
function bends(a: Ring, b: Ring): number {
  let worst = 0;
  for (const side of [-1, 1]) {
    const x = (a.x ?? 0) + side * a.rx;
    const wb = new Map(weightsAt(b, x, a.o ?? 0).map(([bone, w]) => [bone, w]));
    for (const [bone, w] of weightsAt(a, x, a.o ?? 0)) worst = Math.max(worst, Math.abs(w - (wb.get(bone) ?? 0)));
  }
  return worst;
}

/** The ring of a loft at a height between its ends. */
export function ringAt(rings: readonly Ring[], at: number): Ring {
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1];
    const b = rings[i];
    if ((at - a.at) * (at - b.at) <= 0 && a.at !== b.at) return blendRing(a, b, (at - a.at) / (b.at - a.at));
  }
  const first = rings[0];
  const last = rings[rings.length - 1];
  return Math.abs(at - first.at) < Math.abs(at - last.at) ? first : last;
}

/**
 * Collects one figure at one level of detail. `errorM`: how far the drawn outline may lie from the true curve.
 * `hiddenM`: parts that fit in a sphere of this radius are left out. Both come from DRAW_RULES (render/drawBudget.ts).
 */
export class ShapeBuilder {
  private pos: number[] = [];
  private col: number[] = [];
  private bones: number[] = [];
  private wts: number[] = [];
  private tri: number[] = [];
  private nor: number[] = [];

  constructor(
    readonly errorM: number,
    readonly hiddenM: number
  ) {}

  /** Versions for a distance drop the extra corners and rings that only near figures need. */
  private get coarse(): boolean {
    return this.errorM > 0.01;
  }

  /** Corners a circle of radius `r` needs to stay within the allowed error. */
  private segments(r: number, min: number): number {
    const c = 1 - this.errorM / Math.max(r, this.errorM * 1.2);
    return Math.round(clamp(Math.PI / Math.acos(c), this.coarse ? 4 : min, 26));
  }

  /** Corners sit a little outside the true curve and sides a little inside, so a shape with few sides keeps its width. */
  private swell(n: number): number {
    return Math.sqrt((2 * Math.PI) / (n * Math.sin((2 * Math.PI) / n)));
  }

  private vertex(p: readonly [number, number, number], color: Rgb, w: Weights): number {
    this.pos.push(p[0], p[1], p[2]);
    this.col.push(color[0], color[1], color[2]);
    for (let i = 0; i < 4; i++) {
      this.bones.push(w[i]?.[0] ?? 0);
      this.wts.push(w[i]?.[1] ?? 0);
    }
    return this.pos.length / 3 - 1;
  }

  /** Whatever `build` adds is bent afterwards: `move` gets each new corner and says where it goes. */
  bent(build: () => void, move: (p: [number, number, number]) => [number, number, number]): void {
    const [vertex, tri] = [this.pos.length / 3, this.tri.length];
    build();
    for (let i = vertex * 3; i < this.pos.length; i += 3) [this.pos[i], this.pos[i + 1], this.pos[i + 2]] = move([this.pos[i], this.pos[i + 1], this.pos[i + 2]]);
    this.nor.length = vertex * 3;
    this.finish(vertex, tri);
  }

  /** Smooth normals over the triangles added since `fromTri`, for the vertices since `fromVertex`. */
  private finish(fromVertex: number, fromTri: number): void {
    const n = this.pos.length / 3;
    for (let i = this.nor.length / 3; i < n; i++) this.nor.push(0, 0, 0);
    const p = this.pos;
    for (let t = fromTri; t < this.tri.length; t += 3) {
      const [a, b, c] = [this.tri[t] * 3, this.tri[t + 1] * 3, this.tri[t + 2] * 3];
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const i of [a, b, c]) {
        this.nor[i] += nx;
        this.nor[i + 1] += ny;
        this.nor[i + 2] += nz;
      }
    }
    for (let i = fromVertex * 3; i < this.nor.length; i += 3) {
      const l = Math.hypot(this.nor[i], this.nor[i + 1], this.nor[i + 2]) || 1;
      this.nor[i] /= l;
      this.nor[i + 1] /= l;
      this.nor[i + 2] /= l;
    }
  }

  /** Rings that a straight line between their neighbours does not already give, within the allowed error. */
  private needed(rings: readonly Ring[]): Ring[] {
    const out = [rings[0]];
    let from = 0;
    for (let i = 1; i < rings.length - 1; i++) {
      let fits = (this.coarse || !rings[i].keep) && rings[i].color === rings[i - 1].color;
      for (let k = from + 1; fits && k <= i; k++) {
        const r = rings[k];
        const g = blendRing(rings[from], rings[i + 1], (r.at - rings[from].at) / (rings[i + 1].at - rings[from].at || 1));
        const off = Math.max(
          Math.abs(g.rx - r.rx) + Math.abs((g.x ?? 0) - (r.x ?? 0)),
          Math.max(Math.abs(g.rf - r.rf), Math.abs(g.rb - r.rb)) + Math.abs((g.o ?? 0) - (r.o ?? 0))
        );
        // A joint keeps its ring: without it the limb would bend somewhere else.
        if (off > this.errorM * (this.coarse ? 0.45 : 0.8) || (this.coarse && bends(r, g) > 0.14)) fits = false;
      }
      if (fits) continue;
      out.push(rings[i]);
      from = i;
    }
    out.push(rings[rings.length - 1]);
    return out;
  }

  loft(all: readonly Ring[], opts: LoftOptions = {}): void {
    const biggest = all.reduce((m, r) => Math.max(m, r.rx, r.rf, r.rb), 0);
    const long = Math.abs(all[all.length - 1].at - all[0].at) / 2;
    if (Math.hypot(biggest, long) <= this.hiddenM) return;
    const rings = this.needed(all);
    const axisZ = opts.axis === 'z';
    const folds = opts.folds && opts.folds.depth > this.errorM ? opts.folds : null;
    const n = Math.max(this.segments(biggest, opts.minSegments ?? 5), folds ? folds.count * 3 : 0);
    const wide = axisZ ? 1 : this.swell(n);
    const v0 = this.pos.length / 3;
    const t0 = this.tri.length;
    const up = all[all.length - 1].at > all[0].at;
    // A loft along y going up with angles from +z towards +x winds outwards as (lower, next, upper).
    const flip = up === axisZ;
    const face = (a: number, b: number, c: number) => (flip ? this.tri.push(a, c, b) : this.tri.push(a, b, c));
    const span = all[all.length - 1].at - all[0].at || 1;
    const row = (r: Ring): number => {
      const start = this.pos.length / 3;
      const grow = folds ? folds.depth * clamp((r.at - all[0].at) / span, 0, 1) : 0;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const scale = wide * (grow ? 1 + (grow * Math.cos(a * folds!.count)) / Math.max(r.rx, 0.01) : 1);
        const [x, o] = ringPoint(r, a, scale);
        const w = weightsAt(r, x, o);
        this.vertex(axisZ ? [x, o, r.at] : [x, r.at, o], r.color, w);
      }
      return start;
    };
    const cap = (r: Ring, start: number, first: boolean, kind: 'round' | 'flat') => {
      const base = kind === 'flat' ? row(r) : start;
      const w = weightsAt(r, r.x ?? 0, r.o ?? 0);
      const mid = (r.rf - r.rb) / 2 + (r.o ?? 0);
      const c = this.vertex(axisZ ? [r.x ?? 0, mid, r.at] : [r.x ?? 0, r.at, mid], r.color, w);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (first) face(base + j, base + i, c);
        else face(base + i, base + j, c);
      }
    };
    const rows = rings.map(row);
    for (let r = 1; r < rows.length; r++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [a, b, c, d] = [rows[r - 1] + i, rows[r - 1] + j, rows[r] + j, rows[r] + i];
        face(a, b, c);
        face(a, c, d);
      }
    }
    if ((opts.capStart ?? 'open') !== 'open') cap(rings[0], rows[0], true, opts.capStart as 'round' | 'flat');
    if ((opts.capEnd ?? 'open') !== 'open') cap(rings[rings.length - 1], rows[rows.length - 1], false, opts.capEnd as 'round' | 'flat');
    this.finish(v0, t0);
  }

  /**
   * A thin piece lying on a loft along y (upright, going either way): between heights `from` (low) and `to` (high), from
   * angle `left(t)` to `right(t)`, t running 0 to 1 upwards. Lifted off the surface by a few millimetres. `small`: goes once
   * its narrow side is too small to see, not only when all of it is.
   */
  patch(
    on: readonly Ring[],
    p: { from: number; to: number; left: (t: number) => number; right: (t: number) => number; color: Rgb; lift?: number; rows?: number; small?: boolean }
  ): void {
    const mid = ringAt(on, (p.from + p.to) / 2);
    const widest = Math.max(Math.abs(p.right(0) - p.left(0)), Math.abs(p.right(1) - p.left(1)), Math.abs(p.right(0.5) - p.left(0.5)));
    const size = Math.hypot((widest * mid.rf) / 2, (p.to - p.from) / 2);
    const thin = Math.min((widest * mid.rf) / 2, (p.to - p.from) / 2);
    if (size <= this.hiddenM || (p.small && thin < this.hiddenM * 0.6)) return;
    // Clear of the corners of the surface it lies on.
    const biggest = on.reduce((m, r) => Math.max(m, r.rx, r.rf, r.rb), 0);
    const lift = (p.lift ?? 0.004) + biggest * (this.swell(this.segments(biggest, 9)) - 1) + (this.coarse ? this.errorM * 0.45 : 0.001);
    const cols = Math.max(1, Math.ceil(widest / (Math.PI / 9)));
    // A row at every ring it crosses, so the patch turns where the surface under it turns.
    const heights = [p.from, p.to];
    if (!p.rows) {
      for (const r of on) if (r.at > p.from + 0.012 && r.at < p.to - 0.012) heights.push(r.at);
      if (heights.length < 4) for (const t of [0.33, 0.67]) heights.push(lerp(p.from, p.to, t));
    }
    heights.sort((a, b) => a - b);
    const rows = heights.length - 1;
    const v0 = this.pos.length / 3;
    const t0 = this.tri.length;
    for (let r = 0; r <= rows; r++) {
      const at = heights[r];
      const t = (at - p.from) / (p.to - p.from);
      const ring = ringAt(on, at);
      const grown = { ...ring, rx: ring.rx + lift, rf: ring.rf + lift, rb: ring.rb + lift };
      for (let c = 0; c <= cols; c++) {
        const a = lerp(p.left(t), p.right(t), c / cols);
        const [gx, z] = ringPoint(grown, a);
        // Lifted off the front or back, not made wider: its edges stay where the near figure has them.
        const flat = Math.cos(a) ** 2;
        const x = lerp(gx, ringPoint(ring, a)[0], flat);
        this.vertex([x, at, z], p.color, weightsAt(ring, x, z));
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = v0 + r * (cols + 1) + c;
        const d = a + cols + 1;
        this.tri.push(a, a + 1, d + 1, a, d + 1, d);
      }
    }
    this.finish(v0, t0);
  }

  /** An ellipsoid: noses, ears, buns, flowers. */
  blob(c: readonly [number, number, number], r: readonly [number, number, number], color: Rgb, w: Weights, rows = 4): void {
    if (Math.max(r[0], r[1], r[2]) <= this.hiddenM) return;
    const rings: Ring[] = [];
    for (let i = 0; i <= rows; i++) {
      const a = lerp(-0.44, 0.44, i / rows) * Math.PI;
      const k = Math.cos(a);
      rings.push({ at: c[1] + Math.sin(a) * r[1], x: c[0], o: c[2], rx: r[0] * k, rf: r[2] * k, rb: r[2] * k, color, weights: w });
    }
    this.loft(rings, { capStart: 'round', capEnd: 'round', minSegments: 5 });
  }

  build(): FigureMesh {
    return {
      positions: Float32Array.from(this.pos),
      normals: Float32Array.from(this.nor),
      colors: Float32Array.from(this.col),
      skinIndices: Uint16Array.from(this.bones),
      skinWeights: Float32Array.from(this.wts),
      indices: Uint16Array.from(this.tri),
    };
  }
}
