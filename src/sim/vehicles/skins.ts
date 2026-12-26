// Shapes for a vehicle's body that are neither a box nor a cylinder: skins over a grid of points, bent tubes, padded blocks.
// Every one has normals that stay sharp at an edge and smooth over a curve, and a uv from 0 to 1 along its rows and columns,
// which a picture's cell takes up (busPicture.ts). Corners are not shared, so they merge with anything (PartBin).
import * as THREE from 'three';

export type Vec3 = readonly [number, number, number];
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface SkinOptions {
  /** Degrees between two faces from which their joint is an edge. */
  crease?: number;
  /** The last column joins the first. */
  wrap?: boolean;
  /** Closes the first and the last row, for a wrapped skin. */
  caps?: boolean;
  /** The side it is seen from: the way most of it should face. Not for a wrapped skin, which always faces outwards. */
  facing?: THREE.Vector3;
}

/** A skin over rows of points, all rows of one length; v runs along the rows' order, u along each row, by length. */
export function skin(rows: THREE.Vector3[][], { crease = 40, wrap = false, caps = false, facing }: SkinOptions = {}): THREE.BufferGeometry {
  const nr = rows.length - 1;
  const cols = rows[0].length;
  const nc = wrap ? cols : cols - 1;
  const at = (r: number, c: number) => rows[r][c % cols];
  const normal: THREE.Vector3[][] = [];
  const sum = new THREE.Vector3();
  let outward = 0;
  const mid = V(0, 0, 0);
  for (let r = 0; r < nr; r++) {
    normal.push([]);
    if (wrap) mid.set(0, 0, 0);
    if (wrap) for (let c = 0; c < cols; c++) mid.addScaledVector(rows[r][c], 0.5 / cols).addScaledVector(rows[r + 1][c], 0.5 / cols);
    for (let c = 0; c < nc; c++) {
      const [p00, p01, p10, p11] = [at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)];
      const area = p11.clone().sub(p00).cross(p10.clone().sub(p01));
      sum.add(area);
      if (wrap) outward += area.dot(p00.clone().add(p11).multiplyScalar(0.5).sub(mid));
      normal[r].push(area.normalize());
    }
  }
  const flip = wrap ? outward < 0 : facing !== undefined && sum.dot(facing) < 0;
  if (flip) for (const row of normal) for (const n of row) n.negate();

  // How far each column and row lies along the skin, 0 to 1.
  const share = (n: number, step: (i: number) => number) => {
    const s = [0];
    for (let i = 1; i <= n; i++) s.push(s[i - 1] + step(i));
    return s.map((x) => x / (s[n] || 1));
  };
  const longest = (n: number, d: (i: number, k: number) => number, over: number) => share(n, (i) => {
    let m = 0;
    for (let k = 0; k < over; k++) m += d(i, k);
    return m;
  });
  const us = longest(nc, (c, r) => at(r, c).distanceTo(at(r, c - 1)), rows.length);
  const vs = longest(nr, (r, c) => at(r, c).distanceTo(at(r - 1, c)), cols);

  const sharp = Math.cos(THREE.MathUtils.degToRad(crease));
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const smooth = new THREE.Vector3();
  const corner = (r: number, c: number, own: THREE.Vector3) => {
    const p = at(r, c);
    smooth.set(0, 0, 0);
    for (const rr of [r - 1, r]) for (const cc of [c - 1, c]) {
      const n = normal[rr]?.[wrap ? (cc + nc) % nc : cc];
      if (n && n.dot(own) >= sharp) smooth.add(n);
    }
    if (smooth.lengthSq() < 1e-9) smooth.copy(own);
    smooth.normalize();
    pos.push(p.x, p.y, p.z);
    nor.push(smooth.x, smooth.y, smooth.z);
    uv.push(us[c], vs[r]);
  };
  for (let r = 0; r < nr; r++)
    for (let c = 0; c < nc; c++) {
      const own = normal[r][c];
      const quad: [number, number][] = [[r, c], [r, c + 1], [r + 1, c + 1], [r, c], [r + 1, c + 1], [r + 1, c]];
      for (const k of flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5]) corner(...quad[k], own);
    }
  if (caps)
    for (const r of [0, nr]) {
      const centre = rows[r].reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(cols);
      const inner = rows[r === 0 ? 1 : nr - 1].reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(cols);
      const out = centre.clone().sub(inner).normalize();
      for (let c = 0; c < nc; c++) {
        const [a, b] = [at(r, c), at(r, c + 1)];
        const turned = a.clone().sub(centre).cross(b.clone().sub(centre)).dot(out) < 0;
        for (const p of turned ? [centre, b, a] : [centre, a, b]) {
          pos.push(p.x, p.y, p.z);
          nor.push(out.x, out.y, out.z);
          uv.push(p === centre ? 0.5 : us[p === a ? c : c + 1], r === 0 ? 0 : 1);
        }
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** The same points with each corner replaced by an arc that starts `radius` before it. */
export function rounded(points: THREE.Vector3[], radius: number, steps = 4, closed = false): THREE.Vector3[] {
  const n = points.length;
  const out: THREE.Vector3[] = [];
  points.forEach((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) return void out.push(p.clone());
    const before = points[(i + n - 1) % n];
    const after = points[(i + 1) % n];
    const reach = (q: THREE.Vector3) => p.clone().lerp(q, Math.min(0.5, radius / p.distanceTo(q)));
    const [a, b] = [reach(before), reach(after)];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      out.push(a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(b, t * t));
    }
  });
  return out;
}

/** A bent tube through `path`; `radius` may change along it (0 to 1) and round it (angle). u runs round it, v along it. */
export function tube(path: THREE.Vector3[], radius: number | ((t: number, angle: number) => number), sides = 6, closed = false): THREE.BufferGeometry {
  const pts = closed ? [...path, path[0]] : path;
  const last = pts.length - 1;
  const tangent = pts.map((_, i) => {
    const a = closed && i === 0 ? pts[last - 1] : pts[Math.max(0, i - 1)];
    const b = closed && i === last ? pts[1] : pts[Math.min(last, i + 1)];
    return b.clone().sub(a).normalize();
  });
  const length = pts.reduce<number[]>((s, p, i) => [...s, i ? s[i - 1] + p.distanceTo(pts[i - 1]) : 0], []);
  // Carry one direction square to the tube along it, so that it doesn't twist. A closed tube lies in a plane or nearly: its seam closes.
  const side = Math.abs(tangent[0].y) < 0.9 ? V(0, 1, 0) : V(0, 0, 1);
  const rows = pts.map((p, i) => {
    side.addScaledVector(tangent[i], -side.dot(tangent[i])).normalize();
    const across = tangent[i].clone().cross(side);
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      const r = typeof radius === 'number' ? radius : radius(length[i] / length[last], a);
      return p.clone().addScaledVector(side, r * Math.cos(a)).addScaledVector(across, r * Math.sin(a));
    });
  });
  return skin(rows, { wrap: true, caps: !closed, crease: sides < 5 ? 100 : 75 });
}

/** A box; long sides are cut up so that shade can change along them. */
export function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): THREE.BufferGeometry {
  const [w, h, d] = [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)];
  const cuts = (len: number, other: number) => (other < 0.08 ? 1 : Math.max(1, Math.min(5, Math.round(len / 0.45))));
  const g = new THREE.BoxGeometry(w, h, d, cuts(w, Math.max(h, d)), cuts(h, Math.max(w, d)), cuts(d, Math.max(w, h)));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}
