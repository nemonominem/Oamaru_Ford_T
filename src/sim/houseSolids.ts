// The solids every timber house is built from, as plain triangles: no three.js here. Each function returns triangles in the
// house's own frame, three points each, wound to face outward. Read by countryHouses.ts (C-157) and hillVillas.ts (U-069).

export type P3 = [number, number, number];

/** Thickness of a roof sheet with its battens, m. */
export const SHEET_M = 0.07;

/** A convex solid from its corner points and faces (each face a convex polygon, any winding): triangles facing outward. */
export function solid(points: P3[], faces: number[][]): P3[] {
  const centre: P3 = [0, 0, 0];
  for (const p of points) for (let i = 0; i < 3; i++) centre[i] += p[i] / points.length;
  const out: P3[] = [];
  for (const face of faces) {
    for (let k = 1; k < face.length - 1; k++) {
      const a = points[face[0]];
      const b = points[face[k]];
      const c = points[face[k + 1]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const m = [(a[0] + b[0] + c[0]) / 3 - centre[0], (a[1] + b[1] + c[1]) / 3 - centre[1], (a[2] + b[2] + c[2]) / 3 - centre[2]];
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] >= 0) out.push(a, b, c);
      else out.push(a, c, b);
    }
  }
  return out;
}

/** A box by its centre and sizes. */
export function box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): P3[] {
  const x0 = cx - sx / 2;
  const x1 = cx + sx / 2;
  const y0 = cy - sy / 2;
  const y1 = cy + sy / 2;
  const z0 = cz - sz / 2;
  const z1 = cz + sz / 2;
  return solid(
    [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
    ],
    [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]
  );
}

/**
 * A convex outline pushed along an axis. Along 'x' the outline is given as (z, y) points and runs from x = from
 * to x = to; along 'z' it is given as (x, y) points.
 */
export function extrude(outline: [number, number][], axis: 'x' | 'z', from: number, to: number): P3[] {
  const at = (p: [number, number], t: number): P3 => (axis === 'x' ? [t, p[1], p[0]] : [p[0], p[1], t]);
  const n = outline.length;
  const points: P3[] = [...outline.map((p) => at(p, from)), ...outline.map((p) => at(p, to))];
  const faces: number[][] = [outline.map((_, i) => i), outline.map((_, i) => n + i)];
  for (let i = 0; i < n; i++) faces.push([i, (i + 1) % n, n + ((i + 1) % n), n + i]);
  return solid(points, faces);
}

/** A roof sheet SHEET_M thick between two points of an outline, pushed along an axis: it has an underside. */
export function sheet(a: [number, number], b: [number, number], axis: 'x' | 'z', from: number, to: number, thick = SHEET_M): P3[] {
  return extrude([a, b, [b[0], b[1] - thick], [a[0], a[1] - thick]], axis, from, to);
}

/** A solid between two horizontal outlines of as many (x, z) points each: a prism when they are alike, a taper when not. */
export function taper(low: [number, number][], y0: number, high: [number, number][], y1: number): P3[] {
  const n = low.length;
  const points: P3[] = [...low.map(([x, z]): P3 => [x, y0, z]), ...high.map(([x, z]): P3 => [x, y1, z])];
  const faces: number[][] = [low.map((_, i) => i), low.map((_, i) => n + i)];
  for (let i = 0; i < n; i++) faces.push([i, (i + 1) % n, n + ((i + 1) % n), n + i]);
  return solid(points, faces);
}

/** A regular outline of n corners about (x, z), for pots, balusters and finials. */
export function ring(x: number, z: number, r: number, n: number): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    return [x + Math.cos(a) * r, z + Math.sin(a) * r];
  });
}
