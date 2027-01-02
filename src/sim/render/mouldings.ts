// Mouldings of a stone front (C-211): one outline, drawn along a level line or round an arch. An outline is a row in PROFILES, read off
// street view pictures of the stores that still stand (tools/measure/<id>.json, `profiles`): out from the wall and up (round an arch:
// outward from its middle), both from 0 to 1 of the size the front's table gives. A new moulding is a new row, never new geometry.
import * as THREE from 'three';

export type Point = [x: number, y: number];
type Outline = readonly (readonly [out: number, up: number])[];

export const PROFILES = {
  /** Two flat bands under a small roll: the beam that lies on the piers. */
  architrave: [[0, 0], [0.5, 0], [0.5, 0.46], [0.7, 0.5], [0.7, 0.76], [0.86, 0.8], [1, 0.88], [1, 1], [0, 1]],
  /** Bed mouldings, a deep shadow under the overhang, the upright face, the hollow above it. */
  cornice: [[0, 0], [0.1, 0], [0.1, 0.13], [0.17, 0.19], [0.24, 0.32], [0.24, 0.4], [0.3, 0.46], [0.36, 0.52], [0.76, 0.52], [0.76, 0.75], [0.81, 0.77], [0.84, 0.84], [0.93, 0.91], [1, 0.93], [1, 0.98], [0, 1]],
  /** The same without its bed: brackets stand there. */
  crown: [[0, 0], [0.12, 0], [0.2, 0.14], [0.68, 0.18], [0.68, 0.52], [0.74, 0.55], [0.78, 0.68], [0.9, 0.82], [1, 0.86], [1, 0.94], [0, 1]],
  /** What lies on carved brackets: a high upright face far out over them, a small moulding on it (Star and Garter). */
  corona: [[0, 0], [0.85, 0], [0.85, 0.55], [0.88, 0.6], [0.91, 0.74], [0.97, 0.84], [1, 0.86], [1, 1], [0, 1]],
  /** Between teeth and brackets: two small steps, and the plain stone the brackets grow out of. */
  bed: [[0, 0], [0.72, 0], [0.72, 0.2], [0.86, 0.26], [1, 0.34], [1, 0.48], [0.7, 0.54], [0.7, 1], [0, 1]],
  /** The band an arch springs from. */
  impost: [[0, 0], [0.3, 0], [0.3, 0.2], [0.45, 0.32], [0.8, 0.38], [0.8, 0.68], [0.9, 0.74], [1, 0.84], [1, 0.95], [0, 1]],
  /** Cap of a plain strip. */
  cap: [[0, 0], [0.3, 0], [0.42, 0.12], [0.2, 0.18], [0.2, 0.5], [0.7, 0.62], [1, 0.68], [1, 1], [0, 1]],
  /** A thin line round the neck of a pier. */
  neck: [[0, 0], [0.7, 0], [1, 0.3], [1, 0.7], [0.7, 1], [0, 1]],
  /** Foot of a pier: a plain block, a roll, a hollow, a smaller roll. */
  base: [[1, 0], [1, 0.56], [0.86, 0.6], [0.94, 0.68], [0.86, 0.77], [0.55, 0.82], [0.62, 0.9], [0.4, 1], [0, 1]],
  /** Plain, with its upper edge cut slantwise. */
  plinth: [[1, 0], [1, 0.86], [0, 1]],
  /** Round an arch, from its inner edge outward: three flat bands, each a step further out, and a roll. */
  archivolt: [[0, 0], [0.48, 0], [0.48, 0.32], [0.62, 0.35], [0.62, 0.56], [0.76, 0.59], [0.76, 0.76], [0.9, 0.8], [1, 0.88], [1, 0.97], [0, 1]],
  /** Two bands: a rim round a pediment. */
  rim: [[0, 0], [0.4, 0], [0.46, 0.2], [0.46, 0.42], [0.8, 0.5], [0.8, 0.76], [1, 0.84], [1, 0.96], [0, 1]],
  /** One raised band. */
  plain: [[0, 0], [1, 0], [1, 1], [0, 1]],
} as const satisfies Record<string, Outline>;
export type ProfileName = keyof typeof PROFILES;

/** What is left of an outline from afar: where it is widest, and where it ends. */
function farOutline(o: Outline): Outline {
  const widest = Math.max(...o.map((p) => p[0]));
  const first = o.find((p) => p[0] >= widest * 0.6)!;
  const foot = o[0][0] > 0 ? o[0] : ([Math.min(0.4, first[0]), 0] as const);
  return [foot, [foot[0], first[1]], [widest, Math.max(first[1], 0.01)], [widest, 1], [0, 1]];
}
/** Closes the end of a moulding that stops in the open: its outline at `x`, its back at `back`, looking along x (`side`), with `z` its wall. */
export function endCap(name: ProfileName, y0: number, y1: number, out: number, far: boolean): THREE.BufferGeometry {
  return new THREE.ShapeGeometry(new THREE.Shape(outlineOf(name, far).map(([d, up]) => new THREE.Vector2(d * out, y0 + up * (y1 - y0)))));
}
export const outlineOf = (name: ProfileName, far: boolean): Outline => (far ? farOutline(PROFILES[name]) : PROFILES[name]);

/** Corners of flat or bent faces, gathered as plain triangles. */
export class Skin {
  private readonly at: number[] = [];
  private readonly normals: number[] = [];
  private readonly lit: number[] = [];
  /** `lit`: how much of the sky each corner sees, 1 for all of it. */
  quad(p: readonly (readonly number[])[], n: readonly (readonly number[])[], lit: readonly number[] = [1, 1, 1, 1]): void {
    const same = (i: number, j: number) => p[i][0] === p[j][0] && p[i][1] === p[j][1] && p[i][2] === p[j][2];
    for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
      // Two corners in one place, as in a fan: nothing to see, and nothing to pay for.
      if (same(a, b) || same(b, c) || same(a, c)) continue;
      for (const i of [a, b, c]) {
        this.at.push(...p[i]);
        this.lit.push(lit[i]);
        this.normals.push(...n[Math.min(i, n.length - 1)]);
      }
    }
  }
  /** Four corners against the clock as seen from outside; its own normal. */
  flat(p: readonly (readonly number[])[], lit?: readonly number[]): void {
    const e = [0, 1, 2].map((k) => p[1][k] - p[0][k]);
    const f = [0, 1, 2].map((k) => p[3][k] - p[0][k]);
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const len = Math.hypot(...n);
    if (len < 1e-9) return;
    n = n.map((v) => v / len);
    this.quad(p, [n, n, n, n], lit);
  }
  get empty(): boolean {
    return this.at.length === 0;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    // The stone's picture runs in metres, as on the walls.
    const uv = Array.from({ length: this.at.length / 3 }, (_, i) => [this.at[i * 3] / 4, this.at[i * 3 + 1] / 4]).flat();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('lit', new THREE.Float32BufferAttribute(this.lit, 1));
    return g;
  }
}
/** Light at each point of an outline: what stands further out above it takes some of the sky, an inner corner some more. */
function litOutline(o: Outline): number[] {
  return o.map(([out, up], i) => {
    const over = Math.max(0, ...o.slice(i + 1).map(([d, u]) => (d - out) / Math.max(0.25, (u - up) * 1.6 + 0.25)));
    return Math.max(0.42, 1 - 0.62 * Math.min(1, over));
  });
}

/** A stretch where the wall behind a moulding stands `more` further out: over a pier the moulding breaks forward round it. */
export type Break = readonly [x0: number, x1: number, more: number];

/**
 * A moulding along x from x0 to x1 on heights y0 to y1, its back on z. At the breaks it turns forward and back in proper mitres.
 * `turned`: at its ends it goes round the corner to the wall (the overhang then reaches past x0 and x1), else it is cut off there. `root`:
 * how far behind z the wall lies, when the moulding goes round a pier that stands out from it. `mitre`: how far it reaches past each end for
 * every metre it stands out: 1 round a square corner, less where the next wall turns away at a slant (planShape.ts).
 */
export function levelMoulding(name: ProfileName, x0: number, x1: number, y0: number, y1: number, z: number, out: number, breaks: readonly Break[] = [], turned = true, far = false, root = 0, mitre: readonly [left: number, right: number] = [1, 1]): THREE.BufferGeometry {
  const o = outlineOf(name, far);
  const lit = litOutline(o);
  const steps = [...breaks].sort((a, b) => a[0] - b[0]);
  /** The line this point of the outline draws, seen from above. */
  const line = (d: number): Point[] => {
    const at = (x: number, side: 1 | -1): number => (x <= x0 + 1e-6 && side < 0) || (x >= x1 - 1e-6 && side > 0) ? (turned ? x + side * d * mitre[side < 0 ? 0 : 1] : x) : x + side * d;
    const points: Point[] = [];
    let depth = steps[0] && steps[0][0] <= x0 + 1e-6 ? steps[0][2] : 0;
    points.push([at(x0, -1), z - root], [at(x0, -1), z + depth + d]);
    for (const [a, b, more] of steps) {
      if (a > x0 + 1e-6) points.push([a - d, z + depth + d], [a - d, z + (depth = more) + d]);
      if (b < x1 - 1e-6) points.push([b + d, z + depth + d], [b + d, z + (depth = 0) + d]);
    }
    points.push([at(x1, 1), z + depth + d], [at(x1, 1), z - root]);
    return points;
  };
  const skin = new Skin();
  const h = y1 - y0;
  for (let i = 1; i < o.length; i++) {
    const [a, b] = [line(o[i - 1][0] * out), line(o[i][0] * out)];
    const [ya, yb] = [y0 + o[i - 1][1] * h, y0 + o[i][1] * h];
    for (let k = 1; k < a.length; k++) skin.flat([[a[k - 1][0], ya, a[k - 1][1]], [a[k][0], ya, a[k][1]], [b[k][0], yb, b[k][1]], [b[k - 1][0], yb, b[k - 1][1]]], [lit[i - 1], lit[i - 1], lit[i], lit[i]]);
  }
  return skin.geometry();
}

/** Round an arch: `path` gives the middle line's points and which way is outward there; the ring is `ring` wide outward from it. */
export function archMoulding(name: ProfileName, path: readonly { p: Point; n: Point }[], ring: number, z: number, out: number, far = false): THREE.BufferGeometry {
  const o = outlineOf(name, far);
  const lit = litOutline(o);
  const skin = new Skin();
  for (let i = 1; i < o.length; i++) {
    const [[da, ua], [db, ub]] = [o[i - 1], o[i]];
    const [dz, dr] = [(db - da) * out, (ub - ua) * ring];
    const len = Math.hypot(dz, dr);
    if (len < 1e-9) continue;
    // Outside of the outline: to the wall's front where it runs outward.
    const [nr, nz] = [-dz / len, dr / len];
    for (let k = 1; k < path.length; k++) {
      const [s, t] = [path[k - 1], path[k]];
      const at = (q: { p: Point; n: Point }, u: number, d: number) => [q.p[0] + q.n[0] * u * ring, q.p[1] + q.n[1] * u * ring, z + d * out];
      const normal = (q: { n: Point }) => [q.n[0] * nr, q.n[1] * nr, nz];
      // The path runs from left to right over the arch: its inner side lies on the right hand.
      skin.quad([at(s, ua, da), at(t, ua, da), at(t, ub, db), at(s, ub, db)], [normal(s), normal(t), normal(t), normal(s)], [lit[i - 1], lit[i - 1], lit[i], lit[i]]);
    }
  }
  return skin.geometry();
}

/** Up one side of a square opening, over its head and down the other, mitred at the corners; the box is its outer edge, `ring` its width. */
export function squareMoulding(name: ProfileName, x0: number, x1: number, y0: number, y1: number, ring: number, z: number, out: number, far = false): THREE.BufferGeometry {
  const o = outlineOf(name, far);
  const lit = litOutline(o);
  const skin = new Skin();
  /** The line a point of the outline draws round the opening. */
  const line = ([d, up]: readonly [number, number]): number[][] => {
    const inset = ring * (1 - up);
    return [[x0 + inset, y0], [x0 + inset, y1 - inset], [x1 - inset, y1 - inset], [x1 - inset, y0]].map((p) => [...p, z + d * out]);
  };
  for (let i = 1; i < o.length; i++) {
    const [a, b] = [line(o[i - 1]), line(o[i])];
    for (let k = 1; k < 4; k++) skin.flat([a[k - 1], a[k], b[k], b[k - 1]], [lit[i - 1], lit[i - 1], lit[i], lit[i]]);
  }
  return skin.geometry();
}

const CORNER_SHADE_M = 0.14;
/** A dressed stone that stands out from the wall: its `outline` (against the clock) with a smooth margin round a sunk field. Returns the field's outline too. */
export function dressedStone(outline: readonly Point[], z: number, out: number, margin: number, sunk: number, far = false, onWall = false): { stone: THREE.BufferGeometry; field: Point[] } {
  const skin = new Skin();
  const middle = outline.reduce((m, p): Point => [m[0] + p[0] / outline.length, m[1] + p[1] / outline.length], [0, 0]);
  const field = insetOutline(outline, margin);
  const n = outline.length;
  const ring = (a: readonly Point[], za: number, b: readonly Point[], zb: number, la = 1, lb = 1) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      skin.flat([[...a[i], za], [...a[j], za], [...b[j], zb], [...b[i], zb]], [la, la, lb, lb]);
    }
  };
  // The shade in the corner against the wall is a hand's breadth deep, however far the stone stands out. A pier that stands on a forward wall (`onWall`)
  // shows its whole side at the building's corner, in the open: no shade there.
  const knee = onWall ? 0 : Math.min(out, CORNER_SHADE_M);
  if (knee) ring(outline, z, outline, z + knee, 0.3, 0.9);
  if (knee < out - 1e-6) ring(outline, z + knee, outline, z + out, 0.9, 0.9);
  const fan = (a: readonly Point[], za: number) => {
    const m = [...middle, za];
    for (let i = 0; i < n; i++) skin.quad([m, [...a[i], za], [...a[(i + 1) % n], za], m], [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]]);
  };
  if (far) fan(outline, z + out);
  else {
    ring(outline, z + out, field, z + out);
    ring(field, z + out, field, z + out - sunk, 0.8, 0.45);
    fan(field, z + out - sunk);
  }
  return { stone: skin.geometry(), field };
}
/** Every side of a convex outline moved inward by `by`. */
export function insetOutline(outline: readonly Point[], by: number): Point[] {
  const n = outline.length;
  const sides = outline.map((a, i) => {
    const b = outline[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, ny] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    return { nx, ny, c: a[0] * nx + a[1] * ny + by };
  });
  return outline.map((_, i) => {
    const [p, q] = [sides[(i + n - 1) % n], sides[i]];
    const det = p.nx * q.ny - q.nx * p.ny;
    return [(p.c * q.ny - q.c * p.ny) / det, (p.nx * q.c - q.nx * p.c) / det];
  });
}
