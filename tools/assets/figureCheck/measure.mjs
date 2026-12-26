// What the figure check measures on one posed figure. Plain numbers in and out: no three.js, no game code, no limits.
// `skin` is one figure in one pose (poses.mjs): rest and posed positions in metres, triangles, and the bone each vertex
// follows most. Names of places are bone names, so a fault says where it is.

/** Vertices split along picture seams share a place: weld them, so an edge with one face really is open. */
export function weld(positions, sameToM = 1e-5) {
  const seen = new Map();
  const of = new Uint32Array(positions.length / 3);
  for (let i = 0; i < of.length; i++) {
    const key = `${Math.round(positions[3 * i] / sameToM)},${Math.round(positions[3 * i + 1] / sameToM)},${Math.round(positions[3 * i + 2] / sameToM)}`;
    if (!seen.has(key)) seen.set(key, i);
    of[i] = seen.get(key);
  }
  return of;
}

const sub = (p, a, b) => [p[3 * a] - p[3 * b], p[3 * a + 1] - p[3 * b + 1], p[3 * a + 2] - p[3 * b + 2]];
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const len = (u) => Math.hypot(u[0], u[1], u[2]);
const unit = (u) => { const l = len(u) || 1; return [u[0] / l, u[1] / l, u[2] / l]; };

function edgesOf(skin) {
  const at = weld(skin.rest);
  const edges = new Map();
  for (let f = 0; f < skin.index.length; f += 3) {
    for (let k = 0; k < 3; k++) {
      const a = at[skin.index[f + k]];
      const b = at[skin.index[f + ((k + 1) % 3)]];
      if (a === b) continue;
      const key = a < b ? a * 1e6 + b : b * 1e6 + a;
      const e = edges.get(key);
      if (e) e.faces.push(f);
      else edges.set(key, { a, b, faces: [f] });
    }
  }
  return edges;
}

/** Skin pulled between two bones that move apart: the edge that grew most, in metres. `cloth(bone)` picks the edges to look at. */
export function pulledSkin(skin, cloth = () => true) {
  let worst = { m: 0, at: null };
  for (const { a, b } of edgesOf(skin).values()) {
    if (!cloth(skin.bone(a)) || !cloth(skin.bone(b))) continue;
    const grew = len(sub(skin.posed, a, b)) - skin.scale * len(sub(skin.rest, a, b));
    if (grew > worst.m) worst = { m: grew, at: skin.bone(a) };
  }
  return worst;
}

const angleBetween = (p, index, f, g) => {
  const n = (t) => unit(cross(sub(p, index[t + 1], index[t]), sub(p, index[t + 2], index[t])));
  return Math.acos(Math.max(-1, Math.min(1, dot(n(f), n(g)))));
};

/**
 * Faces crumpled by the pose: folded back on a neighbour (more than `foldedRad` between the two) where the resting figure had
 * less than half of that. What looks() finds of them from outside is what somebody sees as boards, shards and saw-teeth.
 */
export function foldedFaces(skin, foldedRad = 2.1) {
  const faces = new Set();
  for (const { faces: fs } of edgesOf(skin).values()) {
    if (fs.length !== 2) continue;
    if (angleBetween(skin.posed, skin.index, fs[0], fs[1]) < foldedRad) continue;
    if (angleBetween(skin.rest, skin.index, fs[0], fs[1]) > foldedRad / 2) continue;
    faces.add(fs[0] / 3).add(fs[1] / 3);
  }
  return faces;
}

/** Along an outline front and back meet at the same depth: there the front counts. */
const OUTLINE_M = 0.003;
/** Faces seen this nearly edge on (cosine) are a line with no side to speak of. */
const EDGE_ON = 0.02;

/** Views from all round and above and below, as somebody in the street or in the car can have them. */
export const VIEWS = (() => {
  const out = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) out.push(unit([x, y, z]));
  return out;
})();

/**
 * Draws the figure from every view into a depth picture, with what stands round it (`skin.around`: the car's seats and sides),
 * and looks at what can be seen. Overlapping parts show nothing wrong and count for nothing. Returns, each with its bone and view:
 *   inside   the largest connected patch, cm2, that shows the back of the surface: a hole, a torn seam, skin turned inside out;
 *   crumpled the most surface, cm2, of foldedFaces() that one view shows.
 */
export function looks(skin, { pixelM = 0.004, views = VIEWS } = {}) {
  const inside = { cm2: 0, at: null, view: null };
  const crumpled = { cm2: 0, at: null, view: null };
  const folded = foldedFaces(skin);
  const cm2Each = pixelM * pixelM * 1e4;
  const keepWorst = (worst, pixels, bones, view) => {
    if (pixels * cm2Each <= worst.cm2) return;
    worst.cm2 = pixels * cm2Each;
    worst.at = Object.entries(bones).sort((p, q) => q[1] - p[1])[0][0];
    worst.view = view.map((v) => Math.round(v * 10) / 10);
  };
  const boneOfFace = (f) => skin.bone(skin.index[3 * f]);
  const around = skin.around ?? [];
  const n = skin.posed.length / 3, m = around.length / 3;
  const sx = new Float32Array(n + m), sy = new Float32Array(n + m), sz = new Float32Array(n + m);
  for (const view of views) {
    const right = unit(cross(Math.abs(view[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], view));
    const up = cross(view, right);
    for (let i = 0; i < n + m; i++) {
      const [from, k] = i < n ? [skin.posed, 3 * i] : [around, 3 * (i - n)];
      const p = [from[k], from[k + 1], from[k + 2]];
      sx[i] = dot(p, right) / pixelM; sy[i] = dot(p, up) / pixelM; sz[i] = dot(p, view);
    }
    let loX = Infinity, loY = Infinity, hiX = -Infinity, hiY = -Infinity;
    for (const i of skin.index) { loX = Math.min(loX, sx[i]); hiX = Math.max(hiX, sx[i]); loY = Math.min(loY, sy[i]); hiY = Math.max(hiY, sy[i]); }
    const w = Math.ceil(hiX - loX) + 2, h = Math.ceil(hiY - loY) + 2;
    const depth = new Float32Array(w * h).fill(-Infinity);
    const seen = new Int32Array(w * h); // 0 nothing or the car, face + 1 its front, -(face + 1) its back
    const draw = (a, b, c, face) => {
      const ax = sx[a] - loX, ay = sy[a] - loY, bx = sx[b] - loX, by = sy[b] - loY, cx = sx[c] - loX, cy = sy[c] - loY;
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      const real = Math.hypot(area, (by - ay) * (sz[c] - sz[a]) / pixelM - (cy - ay) * (sz[b] - sz[a]) / pixelM, (cx - ax) * (sz[b] - sz[a]) / pixelM - (bx - ax) * (sz[c] - sz[a]) / pixelM);
      if (Math.abs(area) <= EDGE_ON * real) return;
      const mark = area > 0 ? face : -face;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy)));
      const x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area;
        const v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area;
        const t = 1 - u - v;
        if (u < 0 || v < 0 || t < 0) continue;
        const z = u * sz[a] + v * sz[b] + t * sz[c] - (mark < 0 ? OUTLINE_M : 0);
        const at = y * w + x;
        if (z > depth[at]) { depth[at] = z; seen[at] = mark; }
      }
    };
    for (let i = n; i < n + m; i += 3) draw(i, i + 1, i + 2, 0);
    for (let f = 0; f < skin.index.length; f += 3) draw(skin.index[f], skin.index[f + 1], skin.index[f + 2], f / 3 + 1);
    let count = 0;
    let bones = {};
    for (const mark of seen) {
      if (mark <= 0 || !folded.has(mark - 1)) continue;
      count++;
      bones[boneOfFace(mark - 1)] = (bones[boneOfFace(mark - 1)] ?? 0) + 1;
    }
    keepWorst(crumpled, count, bones, view);
    const done = new Uint8Array(w * h);
    for (let start = 0; start < seen.length; start++) {
      if (seen[start] >= 0 || done[start]) continue;
      const stack = [start];
      bones = {};
      count = 0;
      done[start] = 1;
      while (stack.length) {
        const at = stack.pop();
        count++;
        const bone = boneOfFace(-seen[at] - 1);
        bones[bone] = (bones[bone] ?? 0) + 1;
        for (const next of [at - 1, at + 1, at - w, at + w]) {
          if (next < 0 || next >= seen.length || seen[next] >= 0 || done[next]) continue;
          done[next] = 1;
          stack.push(next);
        }
      }
      keepWorst(inside, count, bones, view);
    }
  }
  return { inside, crumpled };
}

const minus = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];

/** Distance from a point to a triangle (Ericson, Real-Time Collision Detection, 5.1.5). */
function pointToFace(p, a, b, c) {
  const ab = minus(b, a), ac = minus(c, a), ap = minus(p, a);
  const at = (s, t) => len(minus(p, [a[0] + s * ab[0] + t * ac[0], a[1] + s * ab[1] + t * ac[1], a[2] + s * ab[2] + t * ac[2]]));
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return at(0, 0);
  const bp = minus(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
  const cp = minus(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const t = (d4 - d3) / (d4 - d3 + d5 - d6);
    return at(1 - t, t);
  }
  const k = 1 / (va + vb + vc);
  return at(vb * k, vc * k);
}

/**
 * Hands sunk into the figure's own clothes or legs: for each hand, the depth in metres that a tenth of its vertices pass.
 * A vertex is inside when two of three rays from it cross the rest of the body an odd number of times.
 */
export function buriedHands(skin) {
  const isHand = (v) => /^(hand|grip|index|middle|ring|pinky|thumb)/.test(skin.bone(v));
  const isArm = (v) => isHand(v) || /^(forearm|cuff|twist|elbow)/.test(skin.bone(v));
  const at = (i) => [skin.posed[3 * i], skin.posed[3 * i + 1], skin.posed[3 * i + 2]];
  const body = [];
  for (let f = 0; f < skin.index.length; f += 3) {
    const ids = [skin.index[f], skin.index[f + 1], skin.index[f + 2]];
    if (!ids.some(isArm)) body.push(ids.map(at));
  }
  const rays = [[0.31, 0.9, 0.3], [-0.42, 0.85, -0.31], [0.12, 0.35, 0.93]].map(unit);
  const crosses = (p, d, [a, b, c]) => {
    const e1 = minus(b, a), e2 = minus(c, a), q = cross(d, e2), det = dot(e1, q);
    if (Math.abs(det) < 1e-12) return false;
    const s = minus(p, a), u = dot(s, q) / det;
    if (u < 0 || u > 1) return false;
    const r = cross(s, e1), t = dot(d, r) / det;
    return t >= 0 && u + t <= 1 && dot(e2, r) / det > 0;
  };
  const depths = { L: [], R: [] };
  for (const v of new Set(skin.index)) {
    if (!isHand(v)) continue;
    const p = at(v);
    let votes = 0;
    for (const d of rays) {
      let hits = 0;
      for (const face of body) if (crosses(p, d, face)) hits++;
      votes += hits % 2;
    }
    let deep = 0;
    if (votes >= 2) {
      deep = Infinity;
      for (const face of body) deep = Math.min(deep, pointToFace(p, ...face));
    }
    depths[skin.bone(v).endsWith('_L') ? 'L' : 'R'].push(deep);
  }
  const tenth = (d) => (d.length ? d.sort((x, y) => y - x)[Math.floor(d.length / 10)] : 0);
  return { L: tenth(depths.L), R: tenth(depths.R) };
}

/**
 * The bend at each joint of `table` (name -> bones above, at and below it), in degrees. `folds`: +1 where the lower limb folds
 * back (a knee), -1 where it folds forward; such a joint counts negative when it bends the way no body does.
 */
export function jointAngles(joints, table) {
  const out = {};
  for (const [name, { bones, folds }] of Object.entries(table)) {
    const [p, q, r] = bones.map((n) => joints[n]);
    if (!p || !q || !r) continue;
    const u = unit(minus(q, p)), v = unit(minus(r, q));
    const deg = (Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180) / Math.PI;
    out[name] = folds ? deg * Math.sign(folds * cross(u, v)[0] || 1) : deg; // figures face +Z: their left is +X
  }
  return out;
}

/** Bones of what a person carries: drones that stand over his head do not make him taller. */
const CARRIED = /^(pipes|drones|blowpipe|chanter)/;

/**
 * A person's arms against each other and against their height (highest and lowest place of the resting figure, hat and all): `forearm`, its length as a share of the
 * upper arm's, the longer of the two sides; `wristAt`, how high the wrist of an arm hanging straight down is, as a share of the height, the lower side; `sides`, how
 * much longer the longer arm is.
 */
export function armBuild(skin) {
  let lo = Infinity, hi = -Infinity;
  for (const i of skin.index) {
    if (CARRIED.test(skin.bone(i))) continue;
    lo = Math.min(lo, skin.rest[3 * i + 1]);
    hi = Math.max(hi, skin.rest[3 * i + 1]);
  }
  const [left, right] = ['L', 'R'].map((side) => {
    const [s, e, w] = ['upperarm', 'forearm', 'hand'].map((b) => skin.restJoints[`${b}_${side}`]);
    const upper = len(minus(e, s)), fore = len(minus(w, e));
    return { all: upper + fore, forearm: fore / upper, wristAt: (s[1] - upper - fore - lo) / (hi - lo) };
  });
  return {
    forearm: Math.max(left.forearm, right.forearm),
    wristAt: Math.min(left.wristAt, right.wristAt),
    sides: Math.max(left.all, right.all) / Math.min(left.all, right.all) - 1,
  };
}

/** How thick a sleeve is, as the mean distance of its points from the arm's line, metres: `upper` in the middle of the upper arm, `elbow` round the joint, `forearm` in the middle of the forearm. */
export function sleeveGirth(skin, side, points = skin.posed, joints = skin.joints) {
  const [s, e, w] = ['upperarm', 'forearm', 'hand'].map((b) => joints[`${b}_${side}`]);
  const parts = [[minus(e, s), s, 0], [minus(w, e), e, 1]];
  const zones = { upper: [0.3, 0.75], elbow: [0.85, 1.15], forearm: [1.25, 1.75] };
  const sums = Object.fromEntries(Object.keys(zones).map((z) => [z, [0, 0]]));
  const ofArm = new RegExp(`^(upperarm|elbow|forearm|twist|cuff)_${side}$`);
  for (const i of new Set(skin.index)) {
    if (!ofArm.test(skin.bone(i))) continue;
    const p = [points[3 * i], points[3 * i + 1], points[3 * i + 2]];
    let near = Infinity, at = 0;
    for (const [way, from, start] of parts) {
      const t = Math.max(0, Math.min(1, dot(minus(p, from), way) / dot(way, way)));
      const off = len(minus(p, from.map((x, k) => x + way[k] * t)));
      if (off < near) [near, at] = [off, start + t];
    }
    for (const [zone, [lo, hi]] of Object.entries(zones)) if (at >= lo && at <= hi) { sums[zone][0] += near; sums[zone][1]++; }
  }
  return Object.fromEntries(Object.entries(sums).map(([zone, [sum, n]]) => [zone, n ? sum / n : 0]));
}

/**
 * The arms of somebody who holds a wheel, the worse of the two sides: `bend` of the elbow, degrees; `sideways`, how far the upper arm points away from the body
 * instead of forwards and down, degrees; `forearm`, how thick the sleeve is there against the upper arm; `elbowKept`, how thick the bent elbow is against the
 * same sleeve hanging straight, the side that differs more.
 */
export function armsAtWheel(skin) {
  const sides = ['L', 'R'].map((side) => {
    const [s, e, w] = ['upperarm', 'forearm', 'hand'].map((b) => skin.joints[`${b}_${side}`]);
    const upper = unit(minus(e, s)), fore = unit(minus(w, e));
    const now = sleeveGirth(skin, side), rest = sleeveGirth(skin, side, skin.rest, skin.restJoints);
    return {
      bend: (Math.acos(Math.max(-1, Math.min(1, dot(upper, fore)))) * 180) / Math.PI,
      sideways: (Math.asin(upper[0] * (side === 'L' ? 1 : -1)) * 180) / Math.PI,
      forearm: now.forearm / now.upper,
      elbowKept: now.elbow / (rest.elbow * skin.scale),
    };
  });
  const worst = (key) => Math.max(...sides.map((x) => x[key]));
  const kept = sides.map((x) => x.elbowKept).sort((a, b) => Math.abs(Math.log(b)) - Math.abs(Math.log(a)))[0];
  return { bend: worst('bend'), sideways: worst('sideways'), forearm: worst('forearm'), elbowKept: kept };
}
