/**
 * Cheaper versions of a skinned or plain mesh for the distance (C-139 rule: same angle on the screen, whatever the distance): the same
 * vertices joined by fewer triangles, one list for each of `maxErrorsM` (small to large; each goes on from the one before), so skin weights, colours and normals stay what they are and all versions share one set of buffers.
 *
 * Edges are collapsed onto one of their own ends, cheapest first, by quadric error (Garland and Heckbert 1997): the distance the surface moves.
 * A collapse is refused when it would move the surface by more than the error allowed, turn a triangle over, or join vertices whose colours
 * differ clearly (a white blaze stays a blaze). Vertices at one place are treated as one. Plain arrays, no three.js.
 *
 * `hardNormal`, the normals of a thing with hard edges or paint that ends at one (a cart, a monument): several vertices lie at each of its
 * corners, one for every face or colour that meets there. Each triangle then keeps to vertices that look like its own, and a collapse
 * that would leave it none is refused. Without it a triangle takes any vertex of the place, which a smooth skin does not show.
 */
export function coarserIndices(
  position: ArrayLike<number>,
  index: ArrayLike<number>,
  maxErrorsM: readonly number[],
  color?: ArrayLike<number>,
  hardNormal?: ArrayLike<number>
): number[][] {
  const count = position.length / 3;
  // One number for each place.
  const rep = new Int32Array(count);
  const seen = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const key = `${position[i * 3].toFixed(5)},${position[i * 3 + 1].toFixed(5)},${position[i * 3 + 2].toFixed(5)}`;
    const known = seen.get(key);
    if (known === undefined) seen.set(key, i);
    rep[i] = known ?? i;
  }
  const tri: number[] = [];
  /** The vertex each corner of a triangle had to begin with: how it is to look, wherever it ends. */
  const own: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [rep[index[t]], rep[index[t + 1]], rep[index[t + 2]]];
    if (a === b || b === c || c === a) continue;
    tri.push(a, b, c);
    if (hardNormal) own.push(index[t], index[t + 1], index[t + 2]);
  }
  const alive = new Uint8Array(tri.length / 3).fill(1);
  const near: number[][] = Array.from({ length: count }, () => []);
  // Quadric of each vertex: xx xy xz xd yy yz yd zz zd dd, and the area behind it.
  const quad = new Float64Array(count * 11);
  const P = (v: number, k: number) => position[v * 3 + k];
  const normalOf = (a: number, b: number, c: number, out: Float64Array): number => {
    const [ux, uy, uz] = [P(b, 0) - P(a, 0), P(b, 1) - P(a, 1), P(b, 2) - P(a, 2)];
    const [vx, vy, vz] = [P(c, 0) - P(a, 0), P(c, 1) - P(a, 1), P(c, 2) - P(a, 2)];
    out[0] = uy * vz - uz * vy;
    out[1] = uz * vx - ux * vz;
    out[2] = ux * vy - uy * vx;
    const l = Math.hypot(out[0], out[1], out[2]);
    if (l > 0) for (let k = 0; k < 3; k++) out[k] /= l;
    return l / 2;
  };
  const n = new Float64Array(3);
  const m = new Float64Array(3);
  const addPlane = (v: number, x: number, y: number, z: number, d: number, w: number) => {
    const q = v * 11;
    const t = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
    for (let k = 0; k < 10; k++) quad[q + k] += t[k] * w;
    quad[q + 10] += w;
  };
  const edges = new Map<number, number>();
  const edgeKey = (a: number, b: number) => (a < b ? a * count + b : b * count + a);
  for (let f = 0; f < alive.length; f++) {
    const v = [tri[f * 3], tri[f * 3 + 1], tri[f * 3 + 2]];
    const area = normalOf(v[0], v[1], v[2], n);
    const d = -(n[0] * P(v[0], 0) + n[1] * P(v[0], 1) + n[2] * P(v[0], 2));
    for (let k = 0; k < 3; k++) {
      near[v[k]].push(f);
      addPlane(v[k], n[0], n[1], n[2], d, area);
      const key = edgeKey(v[k], v[(k + 1) % 3]);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  // An open rim keeps its line.
  const rim = new Uint8Array(count);
  for (const [key, uses] of edges) {
    if (uses !== 1) continue;
    rim[Math.floor(key / count)] = 1;
    rim[key % count] = 1;
  }
  // A flat sheet could still shrink along itself for nothing, such as one stone of a wall built of loose faces: a plane that stands on each open
  // edge holds it.
  if (hardNormal) {
    for (let f = 0; f < alive.length; f++) {
      for (let k = 0; k < 3; k++) {
        const [a, b] = [tri[f * 3 + k], tri[f * 3 + ((k + 1) % 3)]];
        if (edges.get(edgeKey(a, b)) !== 1) continue;
        normalOf(tri[f * 3], tri[f * 3 + 1], tri[f * 3 + 2], n);
        const [ex, ey, ez] = [P(b, 0) - P(a, 0), P(b, 1) - P(a, 1), P(b, 2) - P(a, 2)];
        const long = Math.hypot(ex, ey, ez);
        const [x, y, z] = [(ey * n[2] - ez * n[1]) / long, (ez * n[0] - ex * n[2]) / long, (ex * n[1] - ey * n[0]) / long];
        const d = -(x * P(a, 0) + y * P(a, 1) + z * P(a, 2));
        for (const v of [a, b]) addPlane(v, x, y, z, d, long * long);
      }
    }
  }
  const errorAt = (q: number, r: number, v: number): number => {
    const [x, y, z] = [P(v, 0), P(v, 1), P(v, 2)];
    const s = (k: number) => quad[q * 11 + k] + quad[r * 11 + k];
    const e = s(0) * x * x + 2 * s(1) * x * y + 2 * s(2) * x * z + 2 * s(3) * x + s(4) * y * y + 2 * s(5) * y * z + 2 * s(6) * y + s(7) * z * z + 2 * s(8) * z + s(9);
    return Math.max(0, e) / Math.max(1e-12, s(10));
  };
  let maxErrorM = 0;
  let limit = 0;
  const colourGap = (a: number, b: number): number => {
    if (!color) return 0;
    let g = 0;
    for (let k = 0; k < 3; k++) g = Math.max(g, Math.abs(Math.sqrt(Math.max(0, color[a * 3 + k])) - Math.sqrt(Math.max(0, color[b * 3 + k]))));
    return g;
  };
  const atPlace = new Map<number, number[]>();
  if (hardNormal) {
    for (const v of new Set(own)) {
      const list = atPlace.get(rep[v]);
      if (list) list.push(v);
      else atPlace.set(rep[v], [v]);
    }
  }
  /** The vertex at `place` that looks most like `v`, or -1 if none is near enough in colour and in the way it faces. */
  const alike = (v: number, place: number): number => {
    let best = -1;
    let least = Infinity;
    for (const w of atPlace.get(place)!) {
      const turned = 1 - (hardNormal![v * 3] * hardNormal![w * 3] + hardNormal![v * 3 + 1] * hardNormal![w * 3 + 1] + hardNormal![v * 3 + 2] * hardNormal![w * 3 + 2]);
      const gap = colourGap(v, w);
      if (gap > 0.14 || turned > 0.3) continue;
      if (gap + turned < least) [least, best] = [gap + turned, w];
    }
    return best;
  };
  // A heap of [cost, from, onto, stamp of from, stamp of onto].
  const heap: number[][] = [];
  const up = (item: number[]) => {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = (): number[] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        let s = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[s][0]) s = c;
        if (s === i) break;
        [heap[s], heap[i]] = [heap[i], heap[s]];
        i = s;
      }
    }
    return top;
  };
  const stamp = new Int32Array(count);
  const gone = new Uint8Array(count);
  const offer = (a: number, b: number) => {
    if (rim[a] && !rim[b]) return;
    const gap = colourGap(a, b);
    // Up to a seventh of the scale passes for shading; beyond that a colour edge may move by the allowed error, no more.
    const len = Math.hypot(P(a, 0) - P(b, 0), P(a, 1) - P(b, 1), P(a, 2) - P(b, 2));
    const cost = errorAt(a, b, b) + (gap > 0.14 ? (gap * len) ** 2 : 0);
    if (cost <= limit) up([cost, a, b, stamp[a], stamp[b]]);
  };
  const collapse = () => {
    while (heap.length) {
      const [, a, b, sa, sb] = pop();
      if (gone[a] || gone[b] || stamp[a] !== sa || stamp[b] !== sb) continue;
      // Refuse to fold the surface over, or to pinch it: the two may share only the corners of the faces between them.
      const ring = (v: number) => new Set(near[v].flatMap((f) => [tri[f * 3], tri[f * 3 + 1], tri[f * 3 + 2]]));
      const ra = ring(a);
      const between = near[a].filter((f) => tri[f * 3] === b || tri[f * 3 + 1] === b || tri[f * 3 + 2] === b).length;
      let shared = 0;
      for (const v of ring(b)) if (v !== a && v !== b && ra.has(v)) shared++;
      // Thinner than the error allows (a strand of the mane): it may close up.
      const thin = Math.hypot(P(a, 0) - P(b, 0), P(a, 1) - P(b, 1), P(a, 2) - P(b, 2)) < 2 * maxErrorM;
      if (shared !== between && !thin) continue;
      let folds = false;
      for (const f of near[a]) {
        const v = [tri[f * 3], tri[f * 3 + 1], tri[f * 3 + 2]];
        if (v.includes(b)) continue;
        normalOf(v[0], v[1], v[2], n);
        if (hardNormal && alike(own[f * 3 + v.indexOf(a)], b) < 0) {
          folds = true;
          break;
        }
        const w = v.map((x) => (x === a ? b : x));
        const area = normalOf(w[0], w[1], w[2], m);
        if (!thin && (area < 1e-10 || n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0.35)) {
          folds = true;
          break;
        }
      }
      if (folds) continue;
      for (const f of near[a]) {
        const k = [0, 1, 2].find((i) => tri[f * 3 + i] === b);
        if (k !== undefined) {
          alive[f] = 0;
          continue;
        }
        for (let i = 0; i < 3; i++) if (tri[f * 3 + i] === a) tri[f * 3 + i] = b;
        near[b].push(f);
      }
      // Two sides of a closed strand on the same three corners: nothing between them, neither is drawn.
      const faces = new Map<string, number>();
      for (const f of near[b]) {
        if (!alive[f]) continue;
        const key = [tri[f * 3], tri[f * 3 + 1], tri[f * 3 + 2]].sort((x, y) => x - y).join();
        const twin = faces.get(key);
        if (twin === undefined) faces.set(key, f);
        else {
          alive[f] = alive[twin] = 0;
          faces.delete(key);
        }
      }
      for (const v of [...ra, ...ring(b)]) if (v !== a) near[v] = near[v].filter((f) => alive[f]);
      near[a] = [];
      gone[a] = 1;
      stamp[b]++;
      for (let k = 0; k < 11; k++) quad[b * 11 + k] += quad[a * 11 + k];
      for (const v of ring(b)) {
        if (v === b) continue;
        offer(v, b);
        offer(b, v);
      }
    }
  };
  return maxErrorsM.map((error) => {
    maxErrorM = error;
    limit = error * error;
    for (let f = 0; f < alive.length; f++) {
      if (!alive[f]) continue;
      for (let k = 0; k < 3; k++) {
        // An edge between two faces is met twice, once each way; a rim edge has only this one.
        const [a, b] = [tri[f * 3 + k], tri[f * 3 + ((k + 1) % 3)]];
        offer(a, b);
        if (rim[a] || rim[b]) offer(b, a);
      }
    }
    collapse();
    const out: number[] = [];
    for (let f = 0; f < alive.length; f++) {
      if (!alive[f]) continue;
      for (let k = f * 3; k < f * 3 + 3; k++) out.push(hardNormal ? alike(own[k], tri[k]) : tri[k]);
    }
    return out;
  });
}
