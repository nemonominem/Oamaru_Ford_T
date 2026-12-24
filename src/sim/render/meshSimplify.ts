import { finish, type Steps } from './slices';

/**
 * Cheaper versions of a generated model for drawing it further off (docs/TECHNICAL.md §4.1).
 *
 * Works on plain arrays: positions, triangles and, optionally, vertex colours. Every version uses the model's own
 * vertices, joined by fewer triangles, so normals, colours and bone weights stay valid and all versions share one
 * vertex buffer. Method: Garland and Heckbert's quadric error, collapsing an edge onto one of its two ends, cheapest
 * first. The error of a version is the furthest a removed vertex lies from the planes of the faces it stood for.
 */
export interface SimplifySource {
  /** x, y, z per vertex. */
  positions: ArrayLike<number>;
  /** Three vertex numbers per triangle. */
  index: ArrayLike<number>;
  /** r, g, b per vertex. */
  colours?: ArrayLike<number>;
  /** Metres of shape error that one full unit of colour difference counts for, so eyes, nose and hooves keep their edges. */
  colourMetres?: number;
}

/** One index list per entry of `maxErrorsM` (ascending), each within that many metres of the full shape. */
export function simplifyMesh(source: SimplifySource, maxErrorsM: readonly number[]): Uint32Array[] {
  return finish(simplifySteps(source, maxErrorsM));
}

/** The same work in small steps, for `finishInSlices()`. */
export function* simplifySteps(source: SimplifySource, maxErrorsM: readonly number[]): Steps<Uint32Array[]> {
  const { positions: p, index, colours } = source;
  const colourMetres = source.colourMetres ?? 0.03;
  const vertexCount = p.length / 3;
  const faceCount = index.length / 3;
  const faces = Uint32Array.from(index as ArrayLike<number>);
  const faceAlive = new Uint8Array(faceCount).fill(1);
  const facesOf: number[][] = Array.from({ length: vertexCount }, () => []);
  // Sum of squared distances to planes, as the ten numbers of a symmetric 4 x 4 matrix.
  const quadric = new Float64Array(vertexCount * 10);
  const version = new Uint32Array(vertexCount);
  const gone = new Uint8Array(vertexCount);

  const normal = (a: number, b: number, c: number, out: number[]): number => {
    const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z);
    out[0] = l > 0 ? x / l : 0;
    out[1] = l > 0 ? y / l : 0;
    out[2] = l > 0 ? z / l : 0;
    return l;
  };
  const addPlane = (v: number, a: number, b: number, c: number, d: number) => {
    const o = v * 10;
    quadric[o] += a * a; quadric[o + 1] += a * b; quadric[o + 2] += a * c; quadric[o + 3] += a * d;
    quadric[o + 4] += b * b; quadric[o + 5] += b * c; quadric[o + 6] += b * d;
    quadric[o + 7] += c * c; quadric[o + 8] += c * d; quadric[o + 9] += d * d;
  };

  const n = [0, 0, 0];
  const edgeUses = new Map<number, number>();
  const edgeKey = (a: number, b: number) => (a < b ? a * vertexCount + b : b * vertexCount + a);
  for (let f = 0; f < faceCount; f++) {
    const [a, b, c] = [faces[f * 3], faces[f * 3 + 1], faces[f * 3 + 2]];
    if (a === b || b === c || a === c) { faceAlive[f] = 0; continue; }
    normal(a, b, c, n);
    const d = -(n[0] * p[a * 3] + n[1] * p[a * 3 + 1] + n[2] * p[a * 3 + 2]);
    for (const v of [a, b, c]) {
      facesOf[v].push(f);
      addPlane(v, n[0], n[1], n[2], d);
    }
    for (const [u, v] of [[a, b], [b, c], [c, a]]) edgeUses.set(edgeKey(u, v), (edgeUses.get(edgeKey(u, v)) ?? 0) + 1);
  }
  yield;
  // An open edge (a ribbon's rim) is held by a plane standing on it, or it would shrink for free.
  for (let f = 0; f < faceCount; f++) {
    if (!faceAlive[f]) continue;
    for (let k = 0; k < 3; k++) {
      const a = faces[f * 3 + k], b = faces[f * 3 + ((k + 1) % 3)];
      if (edgeUses.get(edgeKey(a, b)) !== 1) continue;
      normal(faces[f * 3], faces[f * 3 + 1], faces[f * 3 + 2], n);
      const ex = p[b * 3] - p[a * 3], ey = p[b * 3 + 1] - p[a * 3 + 1], ez = p[b * 3 + 2] - p[a * 3 + 2];
      const x = ey * n[2] - ez * n[1], y = ez * n[0] - ex * n[2], z = ex * n[1] - ey * n[0];
      const l = Math.hypot(x, y, z) || 1;
      const d = -(x * p[a * 3] + y * p[a * 3 + 1] + z * p[a * 3 + 2]) / l;
      addPlane(a, x / l, y / l, z / l, d);
      addPlane(b, x / l, y / l, z / l, d);
    }
  }

  /** Squared error of standing vertex `from` (and all it already stands for) on the place of `to`. */
  const costOf = (from: number, to: number): number => {
    const x = p[to * 3], y = p[to * 3 + 1], z = p[to * 3 + 2];
    const q = (i: number) => quadric[from * 10 + i];
    let e = q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y
      + q(7) * z * z + 2 * q(8) * z + q(9);
    if (colours) {
      const dr = colours[from * 3] - colours[to * 3], dg = colours[from * 3 + 1] - colours[to * 3 + 1], db = colours[from * 3 + 2] - colours[to * 3 + 2];
      e += (dr * dr + dg * dg + db * db) * colourMetres * colourMetres;
    }
    return Math.max(0, e);
  };

  // A binary heap of candidate collapses; stale ones are recognised by the vertices' version numbers when they come up.
  const heap: { cost: number; from: number; to: number; vf: number; vt: number }[] = [];
  const push = (from: number, to: number) => {
    const item = { cost: costOf(from, to), from, to, vf: version[from], vt: version[to] };
    let i = heap.push(item) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up].cost <= item.cost) break;
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let kid = 2 * i + 1;
        if (kid >= heap.length) break;
        if (kid + 1 < heap.length && heap[kid + 1].cost < heap[kid].cost) kid++;
        if (heap[kid].cost >= last.cost) break;
        heap[i] = heap[kid];
        i = kid;
      }
      heap[i] = last;
    }
    return top;
  };
  let count = 0;
  for (const key of edgeUses.keys()) {
    if (++count % 1000 === 0) yield;
    const a = Math.floor(key / vertexCount), b = key % vertexCount;
    push(a, b);
    push(b, a);
  }

  const neighbours = (v: number): Set<number> => {
    const out = new Set<number>();
    for (const f of facesOf[v]) for (let k = 0; k < 3; k++) if (faces[f * 3 + k] !== v) out.add(faces[f * 3 + k]);
    return out;
  };
  const before = [0, 0, 0];
  const after = [0, 0, 0];
  /** A collapse may not fold a face over, nor pinch the surface into a sheet with no inside. */
  const allowed = (from: number, to: number): boolean => {
    let shared = 0;
    for (const f of facesOf[from]) {
      const [a, b, c] = [faces[f * 3], faces[f * 3 + 1], faces[f * 3 + 2]];
      if (a === to || b === to || c === to) { shared++; continue; }
      const l0 = normal(a, b, c, before);
      const l1 = normal(a === from ? to : a, b === from ? to : b, c === from ? to : c, after);
      if (l1 <= 1e-12 || (l0 > 1e-12 && before[0] * after[0] + before[1] * after[1] + before[2] * after[2] < 0.25)) return false;
    }
    const near = neighbours(to);
    let common = 0;
    for (const v of neighbours(from)) if (near.has(v)) common++;
    return common === shared;
  };

  const snapshot = (): Uint32Array => {
    const out: number[] = [];
    for (let f = 0; f < faceCount; f++) if (faceAlive[f]) out.push(faces[f * 3], faces[f * 3 + 1], faces[f * 3 + 2]);
    return Uint32Array.from(out);
  };

  const versions: Uint32Array[] = [];
  for (const maxError of maxErrorsM) {
    const limit = maxError * maxError;
    while (heap.length && heap[0].cost <= limit) {
      if (++count % 200 === 0) yield;
      const { from, to, vf, vt } = pop();
      if (gone[from] || gone[to] || version[from] !== vf || version[to] !== vt || !allowed(from, to)) continue;
      for (const f of facesOf[from]) {
        if (faces[f * 3] === to || faces[f * 3 + 1] === to || faces[f * 3 + 2] === to) {
          faceAlive[f] = 0;
          for (let k = 0; k < 3; k++) {
            const v = faces[f * 3 + k];
            if (v !== from) facesOf[v] = facesOf[v].filter((x) => x !== f);
          }
        } else {
          for (let k = 0; k < 3; k++) if (faces[f * 3 + k] === from) faces[f * 3 + k] = to;
          facesOf[to].push(f);
        }
      }
      for (let i = 0; i < 10; i++) quadric[to * 10 + i] += quadric[from * 10 + i];
      gone[from] = 1;
      version[to]++;
      for (const v of neighbours(to)) {
        push(to, v);
        push(v, to);
      }
    }
    versions.push(snapshot());
  }
  return versions;
}
