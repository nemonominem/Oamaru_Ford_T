/**
 * The cart harness (U-062): one description in numbers, HARNESS, fitted to the generated horse and turned into one skinned mesh on the
 * horse's own bones. Plain arrays, no three.js; src/sim/harnessedHorse.ts makes the mesh.
 *
 * Rules:
 *  - A part is described by where it lies, never by coordinates of its skin: it is laid on the horse by casting rays out of the body,
 *    so it sits on this horse and would sit on another.
 *  - A part takes its bone weights from the skin under it, unless `on` names the one bone that carries it (a collar does not bend).
 *    So it moves with the body and nothing is animated here.
 *  - What joins horse and cart (draught chains, back chain, breeching chains, reins) runs from the skin to the points in
 *    HARNESS_JOINTS, which hang on three extra bones that stand still in the cart: 'cart' (the shafts) and
 *    'hand_L', 'hand_R' (the reins).
 *
 * The set is the single-horse gear of a two-wheeled cart: collar and hames pull on the shafts through short draught chains, a chain over
 * the ridge of the cart saddle carries the shafts, and the breeching holds the cart back. Period: general British and colonial practice
 * c. 1914; no photograph of an Oamaru dray's harness has been traced part by part.
 *
 * Frames (metres, horse standing at rest): 'body' is up, forward; 'head' is out of the face, down the face. Side is +X, the horse's left.
 */
import { CART_JOINT } from './cartKinds';
import type { Vec3 } from './horseGait';

export type P2 = readonly [number, number];
type FrameName = 'body' | 'head';

const LEATHER = 0x2b1a10;
const BLACK = 0x17120f;
const PAD = 0x4a3a26;
const BRASS = 0xb98f38;
const IRON = 0x5d5a55;
const REIN = 0x3a2416;
/** Iron hames under dark red paint. */
const HAME = 0x5e2a20;

interface Ring {
  kind: 'ring';
  frame: FrameName;
  /** A plane through the body: its middle, and the direction in it that counts as 0 degrees. The other direction is the side. */
  centre: P2;
  zero: P2;
  /** Degrees from `zero`, positive to the horse's left. Omit for the whole way round. */
  arc?: P2;
  width: number;
  thick: number;
  /** Gap between the skin and the strap. */
  lift?: number;
  /** Stuffing on top of `thick`, at even steps along the width from the hind edge to the front one, falling to nothing at the ends of the arc. */
  stuffed?: readonly number[];
  /** Share of the arc that is covered, at even steps from the hind edge to the front one: rounds its corners off. */
  outline?: readonly number[];
  /** Metres and degrees between its corners, where 0.12 and 15 would let a hollow or a rib of the horse come through. */
  mesh?: P2;
  colour: number;
  on?: string;
}
interface Strap {
  kind: 'strap';
  frame: FrameName;
  /** On the side of the body, both sides: [up, forward] or [out of the face, down the face]. */
  along: readonly P2[];
  width: number;
  thick: number;
  lift?: number;
  colour: number;
  on?: string;
}
interface Collar {
  kind: 'collar';
  centre: P2;
  zero: P2;
  /** Degrees from the top: body thickness out from the neck, and depth along it. */
  profile: readonly (readonly [deg: number, out: number, deep: number])[];
  colour: number;
  lining: number;
  /** Bars in the groove of the collar, from and to these degrees, with a brass knob on top. */
  hames: { arc: P2; thick: number; colour: number; hornM: number; knob: number };
  on: string;
}
interface Plate {
  kind: 'plate';
  frame: FrameName;
  at: P2;
  size: P2;
  /** Clear of the skin at its hind and front edge. */
  stand: P2;
  colour: number;
  on: string;
}
interface Disc {
  kind: 'ringlet';
  frame: FrameName;
  at: P2;
  radius: number;
  thick: number;
  lift: number;
  colour: number;
  on: string;
}
type Point =
  | { side: P2; lift?: number; on?: string }
  | { top: number; out: number; lift?: number; on?: string }
  | { head: P2; lift?: number }
  /** On the hames, degrees from the top. */
  | { hames: number }
  | { joint: keyof typeof HARNESS_JOINTS };
interface Line {
  kind: 'line';
  through: readonly Point[];
  radius: number;
  /** Drop at the middle of each span. */
  sag: readonly number[];
  /** Drawn as links. */
  chain?: boolean;
  colour: number;
}
/** Runs over the back from one side's joint to the other's. */
interface OverLine {
  kind: 'over';
  joint: keyof typeof HARNESS_JOINTS;
  centre: P2;
  halfArc: number;
  lift: number;
  radius: number;
  colour: number;
}
/** A round bar or wire bent through these points, on both sides; given for the horse's left. */
interface Wire {
  kind: 'wire';
  through: readonly Vec3[];
  closed?: boolean;
  radius: number;
  colour: number;
  on: string;
}
/** One figure painted on the part before it in the table, the right way round on both sides. */
interface Figure {
  kind: 'figure';
  /** Middle [up, forward] and size [high, wide]. */
  at: P2;
  size: P2;
  /** Each a line of the brush, in shares of the size from the figure's lower left: [right, up]. */
  strokes: readonly (readonly P2[])[];
  brush: number;
  colour: number;
}
export type Part = Ring | Strap | Collar | Plate | Disc | Line | OverLine | Wire | Figure;

/**
 * Where horse and cart meet, on the horse's left, in the horse's frame (right side mirrored). The shafts come from CART_JOINT
 * (cartKinds.ts); the hooks are on their outer faces. `reins` is where the carter holds them, or where an empty cart ties them:
 * the hand bones are put there.
 */
/** Where the leather meets the iron of a stirrup, on the horse's left. */
export const STIRRUP_EYE: Vec3 = [0.405, 1.195, 0.25];
/** A place on the shaft, from the horse's origin; `up` from its middle line, `out` from it. */
const onShaft = (z: number, up: number, out: number): Vec3 =>
  [CART_JOINT.shaftX + out, CART_JOINT.shaftY + CART_JOINT.shaftRise * (CART_JOINT.horseZ + z - CART_JOINT.shaftZ) + up, z];
export const HARNESS_JOINTS = {
  draught: { bone: 'cart', at: onShaft(0.02, 0.015, 0.033) },
  shaftProp: { bone: 'cart', at: onShaft(0.17, 0.03, 0.015) },
  breeching: { bone: 'cart', at: onShaft(-0.14, 0.015, 0.033) },
  reins: { bone: 'hand', at: [0, 0, 0] },
  /** Top of a stirrup iron (ridingTack.ts). */
  stirrup: { bone: 'chest', at: STIRRUP_EYE },
} as const satisfies Record<string, { bone: 'cart' | 'hand' | 'chest'; at: Vec3 }>;

/** The bones a harness adds to the horse's own. 'cart' stays at the horse's origin; the hands are placed by the cart. */
export const HARNESS_BONES = ['cart', 'hand_L', 'hand_R'] as const;

/** The horse's face: middle of the poll, side, out of the face, down the face (measured on horse-draught-1914, whose head is turned 21 degrees). */
export const HEAD_FRAME = {
  at: [0.102, 1.87, 1.303] as Vec3,
  side: [0.936, 0, -0.352] as Vec3,
  out: [0.303, 0.51, 0.805] as Vec3,
  down: [0.18, -0.86, 0.477] as Vec3,
  turned: 0.36,
};

/** Headpiece and cheeks, brow and nose straps, bit rings: the same on a cart horse and a ridden one. */
export const BRIDLE: readonly Part[] = [
  { kind: 'ring', frame: 'head', centre: [-0.1, 0.12], zero: [0, -1], arc: [-90, 90], width: 0.03, thick: 0.008, lift: 0.004, colour: BLACK, on: 'head' },
  { kind: 'strap', frame: 'head', along: [[-0.1, 0.12], [-0.075, 0.24], [-0.07, 0.36], [-0.07, 0.46], [-0.075, 0.545]], width: 0.026, thick: 0.008, lift: 0.004, colour: BLACK, on: 'head' },
  { kind: 'ring', frame: 'head', centre: [-0.07, 0.115], zero: [1, 0], arc: [-92, 92], width: 0.028, thick: 0.008, lift: 0.004, colour: BLACK, on: 'head' },
  { kind: 'ring', frame: 'head', centre: [-0.03, 0.42], zero: [1, 0], width: 0.03, thick: 0.008, lift: 0.004, colour: BLACK, on: 'head' },
  { kind: 'ringlet', frame: 'head', at: [-0.08, 0.555], radius: 0.034, thick: 0.007, lift: 0.014, colour: BRASS, on: 'head' },
];

export const HARNESS: readonly Part[] = [
  // Collar and hames, on the slope of the shoulder.
  {
    kind: 'collar', centre: [1.36, 0.68], zero: [0.885, -0.465], on: 'chest', colour: BLACK, lining: PAD,
    profile: [[0, 0.05, 0.05], [30, 0.06, 0.06], [80, 0.075, 0.075], [130, 0.08, 0.08], [180, 0.065, 0.07]],
    hames: { arc: [7, 160], thick: 0.015, colour: HAME, hornM: 0.12, knob: BRASS },
  },
  // Cart saddle: pad, and the two boards that keep the back chain in its groove; belly band.
  { kind: 'ring', frame: 'body', centre: [1.2, 0.17], zero: [1, 0], arc: [-52, 52], width: 0.27, thick: 0.045, lift: 0.004, colour: LEATHER, on: 'chest' },
  { kind: 'ring', frame: 'body', centre: [1.2, 0.235], zero: [1, 0], arc: [-27, 27], width: 0.035, thick: 0.05, lift: 0.045, colour: BLACK, on: 'chest' },
  { kind: 'ring', frame: 'body', centre: [1.2, 0.105], zero: [1, 0], arc: [-27, 27], width: 0.035, thick: 0.05, lift: 0.045, colour: BLACK, on: 'chest' },
  { kind: 'ring', frame: 'body', centre: [1.2, 0.17], zero: [1, 0], width: 0.07, thick: 0.012, lift: 0.004, colour: LEATHER, on: 'chest' },
  // Strap along the back from the saddle to the breeching.
  { kind: 'ring', frame: 'body', centre: [1.2, -0.17], zero: [1, 0], arc: [-4, 4], width: 0.62, thick: 0.01, lift: 0.006, colour: LEATHER },
  // Breeching: seat round the haunches, two straps over the croup to hold it up.
  { kind: 'ring', frame: 'body', centre: [1.1, -0.5], zero: [0.05, -1], arc: [-104, 104], width: 0.095, thick: 0.018, lift: 0.014, colour: LEATHER },
  { kind: 'ring', frame: 'body', centre: [1.12, -0.44], zero: [1, 0.02], arc: [-92, 92], width: 0.042, thick: 0.01, lift: 0.008, colour: LEATHER },
  { kind: 'ring', frame: 'body', centre: [1.1, -0.62], zero: [0.98, 0.2], arc: [-90, 90], width: 0.042, thick: 0.01, lift: 0.008, colour: LEATHER },
  // Chains: hames to shaft, shaft over the saddle to shaft, breeching to shaft.
  { kind: 'line', through: [{ hames: 108 }, { joint: 'draught' }], radius: 0.013, sag: [0.012], chain: true, colour: IRON },
  { kind: 'over', joint: 'shaftProp', centre: [1.2, 0.17], halfArc: 58, lift: 0.052, radius: 0.013, colour: IRON },
  { kind: 'line', through: [{ side: [1.09, -0.43], lift: 0.036 }, { joint: 'breeching' }], radius: 0.012, sag: [0.02], chain: true, colour: IRON },
  ...BRIDLE,
  // Blinkers.
  { kind: 'plate', frame: 'head', at: [-0.012, 0.21], size: [0.12, 0.12], stand: [0.002, 0.018], colour: BLACK, on: 'head' },
  // Reins: bit, ring on the hames, over the saddle, to the driver.
  {
    kind: 'line', radius: 0.012, colour: REIN, sag: [0.05, 0.02, 0.09],
    through: [{ head: [-0.095, 0.57], lift: 0.02 }, { hames: 52 }, { top: 0.17, out: 0.13, lift: 0.075, on: 'chest' }, { joint: 'reins' }],
  },
];

export interface BodyMesh {
  position: ArrayLike<number>;
  index: ArrayLike<number>;
  /** Four bone numbers and weights a vertex. */
  joints: ArrayLike<number>;
  weights: ArrayLike<number>;
  boneNames: readonly string[];
}
export interface HarnessMesh {
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  joints: Uint16Array;
  weights: Float32Array;
  index: Uint16Array;
  /** The horse's bones, then HARNESS_BONES. */
  boneNames: string[];
}

type Weights = [number, number][];
interface Spot {
  p: Vec3;
  w: Weights;
}

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1);
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mixWeights = (parts: [Weights, number][]): Weights => {
  const sum = new Map<number, number>();
  for (const [w, k] of parts) for (const [b, v] of w) if (v * k > 0) sum.set(b, (sum.get(b) ?? 0) + v * k);
  const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = top.reduce((s, [, v]) => s + v, 0) || 1;
  return top.map(([b, v]) => [b, v / total]);
};
const linear = (hex: number): Vec3 =>
  [16, 8, 0].map((s) => {
    const c = ((hex >> s) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as unknown as Vec3;

const FRAMES: Record<FrameName, { at: Vec3; side: Vec3; e1: Vec3; e2: Vec3 }> = {
  body: { at: [0, 0, 0], side: [1, 0, 0], e1: [0, 1, 0], e2: [0, 0, 1] },
  head: { at: HEAD_FRAME.at, side: HEAD_FRAME.side, e1: HEAD_FRAME.out, e2: HEAD_FRAME.down },
};

/** Where a ray leaves these triangles for the last time within `reach`, and the weights there. Nine numbers a triangle: a corner and two edges. */
function lastHit(
  faces: ArrayLike<number>, cornersOf: (f: number) => [number, number, number], weightsOf: (v: number) => Weights, from: Vec3, dir: Vec3, reach: number
): (Spot & { t: number }) | null {
  let best = -1;
  let at: [number, number, number] | null = null;
  let where: [number, number, number] | null = null;
  const [dx, dy, dz] = dir;
  for (let f = 0; f < faces.length; f += 9) {
    const [ax, ay, az] = [faces[f + 3], faces[f + 4], faces[f + 5]];
    const [bx, by, bz] = [faces[f + 6], faces[f + 7], faces[f + 8]];
    const hx = dy * bz - dz * by;
    const hy = dz * bx - dx * bz;
    const hz = dx * by - dy * bx;
    const det = ax * hx + ay * hy + az * hz;
    if (Math.abs(det) < 1e-9) continue;
    const sx = from[0] - faces[f];
    const sy = from[1] - faces[f + 1];
    const sz = from[2] - faces[f + 2];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const qx = sy * az - sz * ay;
    const qy = sz * ax - sx * az;
    const qz = sx * ay - sy * ax;
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const d = (bx * qx + by * qy + bz * qz) / det;
    if (d <= best || d > reach || d < 0) continue;
    best = d;
    at = cornersOf(f);
    where = [1 - u - v, u, v];
  }
  if (!at || !where) return null;
  return { t: best, p: add(from, dir, best), w: mixWeights(at.map((v, i) => [weightsOf(v), where![i]])) };
}

/** Lays `parts` on this horse: a cart harness, or the riding tack of ridingTack.ts. */
export function fitHarness(body: BodyMesh, parts: readonly Part[] = HARNESS): HarnessMesh {
  const boneNames = [...body.boneNames, ...HARNESS_BONES];
  const bone = (n: string) => {
    const i = boneNames.indexOf(n);
    if (i < 0) throw new Error(`harness: no bone ${n}`);
    return i;
  };
  // What a strap can lie on: not the tail, which hangs over the breeching, and not the legs below the body.
  const tris: number[] = [];
  const kept = (v: number) => {
    for (let k = 0; k < 4; k++) if (body.weights[v * 4 + k] > 0.3 && body.boneNames[body.joints[v * 4 + k]].startsWith('tail')) return false;
    return body.position[v * 3 + 1] > 0.72;
  };
  for (let t = 0; t < body.index.length; t += 3) {
    const [a, b, c] = [body.index[t], body.index[t + 1], body.index[t + 2]];
    if (kept(a) && kept(b) && kept(c)) tris.push(a, b, c);
  }
  // Per triangle: first corner and the two edges from it. The harness casts some thousand rays at these.
  const faces = new Float64Array(tris.length * 3);
  for (let t = 0; t < tris.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = body.position[tris[t] * 3 + k];
      faces[t * 3 + k] = a;
      faces[t * 3 + 3 + k] = body.position[tris[t + 1] * 3 + k] - a;
      faces[t * 3 + 6 + k] = body.position[tris[t + 2] * 3 + k] - a;
    }
  }
  const vertWeights = (v: number): Weights => [0, 1, 2, 3].map((k) => [body.joints[v * 4 + k], body.weights[v * 4 + k]]);

  /** Where a ray from inside the body leaves its skin for the last time within `reach`. */
  const skinAt = (from: Vec3, dir: Vec3, reach = 0.62) => lastHit(faces, (f) => [tris[f / 3], tris[f / 3 + 1], tris[f / 3 + 2]], vertWeights, from, dir, reach);

  const position: number[] = [];
  const color: number[] = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const index: number[] = [];
  const push = (s: Spot, c: Vec3): number => {
    position.push(...s.p);
    color.push(...c);
    for (let k = 0; k < 4; k++) {
      joints.push(s.w[k]?.[0] ?? 0);
      weights.push(s.w[k]?.[1] ?? 0);
    }
    return position.length / 3 - 1;
  };
  /** The same for the gear laid so far, from triangle `since` on. */
  const gearAt = (since: number) => {
    const own = index.slice(since);
    const at = (v: number, k: number) => position[v * 3 + k];
    const cast = new Float64Array(own.length * 3);
    for (let t = 0; t < own.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const a = at(own[t], k);
        cast[t * 3 + k] = a;
        cast[t * 3 + 3 + k] = at(own[t + 1], k) - a;
        cast[t * 3 + 6 + k] = at(own[t + 2], k) - a;
      }
    }
    const weightsOf = (v: number): Weights => [0, 1, 2, 3].map((k) => [joints[v * 4 + k], weights[v * 4 + k]]);
    return (from: Vec3, dir: Vec3) => lastHit(cast, (f) => [own[f / 3], own[f / 3 + 1], own[f / 3 + 2]], weightsOf, from, dir, 0.7);
  };
  /** Joins rows of points, each row a closed loop (seen from the row's end, anticlockwise is outside). */
  const loft = (rows: Spot[][], colour: number | ((row: number, i: number) => number), closed = false) => {
    const n = rows[0].length;
    const of = typeof colour === 'number' ? () => colour : colour;
    const first = rows.map((r, k) => r.map((s, i) => push(s, linear(of(k, i))))[0]);
    const last = closed ? rows.length : rows.length - 1;
    for (let r = 0; r < last; r++) {
      const [a, b] = [first[r], first[(r + 1) % rows.length]];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        index.push(a + i, b + i, a + j, a + j, b + i, b + j);
      }
    }
    if (!closed) {
      for (let i = 1; i < n - 1; i++) {
        index.push(first[0], first[0] + i, first[0] + i + 1);
        const z = first[rows.length - 1];
        index.push(z, z + i + 1, z + i);
      }
    }
  };
  const smooth = (v: number[], closed: boolean, times = 2): number[] => {
    let a = v;
    for (let k = 0; k < times; k++) {
      a = a.map((x, i) => {
        const l = i > 0 ? a[i - 1] : closed ? a[a.length - 1] : x;
        const r = i < a.length - 1 ? a[i + 1] : closed ? a[0] : x;
        return (l + 2 * x + r) / 4;
      });
    }
    return a;
  };
  const at2 = (f: FrameName, p: P2): Vec3 => add(add(FRAMES[f].at, FRAMES[f].e1, p[0]), FRAMES[f].e2, p[1]);
  const dir2 = (f: FrameName, p: P2): Vec3 => unit(add([FRAMES[f].e1[0] * p[0], FRAMES[f].e1[1] * p[0], FRAMES[f].e1[2] * p[0]], FRAMES[f].e2, p[1]));
  const carried = (s: Spot, on?: string): Weights => (on ? [[bone(on), 1]] : s.w);

  const ring = (r: Ring) => {
    const u = dir2(r.frame, r.zero);
    const side = FRAMES[r.frame].side;
    const across = unit(cross(side, u));
    const span = r.arc ? r.arc[1] - r.arc[0] : 360;
    const [bandM, stepDeg] = r.mesh ?? [0.12, 15];
    const n = Math.max(2, Math.round(span / stepDeg)) + 1;
    const closed = !r.arc;
    const angles = Array.from({ length: closed ? n - 1 : n }, (_, i) => (((r.arc?.[0] ?? 0) + (span * i) / (n - 1)) * Math.PI) / 180);
    // A wide pad follows the body along its width too.
    const bands = r.stuffed ? r.stuffed.length - 1 : Math.max(1, Math.round(r.width / bandM));
    const cols = Array.from({ length: bands + 1 }, (_, i) => -r.width / 2 + (r.width * i) / bands);
    const c = at2(r.frame, r.centre);
    // The arc of each column, drawn in towards the top of the back.
    const near = Math.max(angles[0], Math.min(0, angles[angles.length - 1]));
    const covered = (k: number) => {
      if (!r.outline) return 1;
      const at = (k / bands) * (r.outline.length - 1);
      const i = Math.min(r.outline.length - 2, Math.floor(at));
      return r.outline[i] + (r.outline[i + 1] - r.outline[i]) * (at - i);
    };
    const dirs = cols.map((_, k) =>
      angles.map((g) => {
        const a = near + (g - near) * covered(k);
        return add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], side, Math.sin(a));
      })
    );
    const spots = cols.map((o, k) => dirs[k].map((d) => skinAt(add(c, across, o), d)));
    const reach = spots.map((row) => {
      const known = row.map((s) => s?.t ?? NaN);
      const filled = known.map((v, i) => {
        if (!Number.isNaN(v)) return v;
        for (let k = 1; k < known.length; k++) {
          for (const j of [i - k, i + k]) if (!Number.isNaN(known[j] ?? NaN)) return known[j];
        }
        return 0.3;
      });
      const even = smooth(filled, closed);
      // Never inside the skin.
      return even.map((v, i) => Math.max(v, filled[i]));
    });
    const lift = r.lift ?? 0.003;
    const rows = angles.map((_, i) => {
      const w = (k: number) => carried(spots[k][i] ?? spots[k].find((s) => s) ?? { p: c, w: [[bone('chest'), 1]] }, r.on);
      const lay = (k: number, h: number): Spot => ({ p: add(add(c, across, cols[k]), dirs[k][i], reach[k][i] + h), w: w(k) });
      const under = cols.map((_, k) => lay(k, k === 0 || k === cols.length - 1 ? lift - 0.012 : lift - 0.006));
      const full = r.stuffed ? Math.sin((Math.PI * i) / (angles.length - 1)) ** 0.7 : 0;
      const over = cols.map((_, k) => lay(k, lift + r.thick + (r.stuffed?.[k] ?? 0) * full)).reverse();
      return [...under, ...over];
    });
    loft(rows, r.colour, closed);
  };

  const strap = (s: Strap) => {
    const f = FRAMES[s.frame];
    for (const sg of [1, -1]) {
      const dir: Vec3 = [f.side[0] * sg, f.side[1] * sg, f.side[2] * sg];
      const rows: Spot[][] = [];
      s.along.forEach((p, i) => {
        const a = s.along[Math.max(0, i - 1)];
        const b = s.along[Math.min(s.along.length - 1, i + 1)];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n: P2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
        const edge = [-1, 1].map((e) => skinAt(at2(s.frame, [p[0] + n[0] * e * s.width * 0.5 * sg, p[1] + n[1] * e * s.width * 0.5 * sg]), dir));
        if (!edge[0] || !edge[1]) return;
        const t = Math.max(edge[0].t, edge[1].t);
        const lift = s.lift ?? 0.003;
        const lay = (k: 0 | 1, h: number): Spot => ({ p: add(edge[k]!.p, dir, t - edge[k]!.t + h), w: carried(edge[k]!, s.on) });
        rows.push([lay(0, lift - 0.01), lay(1, lift - 0.01), lay(1, lift + s.thick), lay(0, lift + s.thick)]);
      });
      if (rows.length > 1) loft(rows, s.colour);
    }
  };

  /** A round bar or chain through `spots`. */
  const tube = (spots: Spot[], radius: number, colour: number, chain: boolean, sides = 5) => {
    const dark = colour;
    const light = chain ? 0x8b8780 : colour;
    const rows = spots.map((s, i) => {
      const t = unit(sub(spots[Math.min(spots.length - 1, i + 1)].p, spots[Math.max(0, i - 1)].p));
      const a = unit(cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t));
      const b = cross(t, a);
      // Links: every other one turned a quarter, seen as a flat oval first one way then the other.
      const flat = chain ? (i % 2 ? [1.35, 0.55] : [0.55, 1.35]) : [1, 1];
      return Array.from({ length: sides }, (_, k): Spot => {
        const g = (2 * Math.PI * k) / sides;
        return { p: add(add(s.p, a, Math.cos(g) * radius * flat[0]), b, Math.sin(g) * radius * flat[1]), w: s.w };
      });
    });
    loft(rows, chain ? (r) => (r % 2 ? dark : light) : colour);
  };
  const span = (a: Spot, b: Spot, sag: number, steps: number): Spot[] =>
    Array.from({ length: steps }, (_, i) => {
      const t = i / steps;
      return { p: add(lerp(a.p, b.p, t), [0, -4 * sag * t * (1 - t), 0]), w: mixWeights([[a.w, 1 - t], [b.w, t]]) };
    });
  const jointSpot = (j: keyof typeof HARNESS_JOINTS, sg: number): Spot => {
    const { at, bone: b } = HARNESS_JOINTS[j];
    return { p: [at[0] * sg, at[1], at[2]], w: [[bone(b === 'hand' ? (sg > 0 ? 'hand_L' : 'hand_R') : b), 1]] };
  };
  /** Set by the collar, which HARNESS lists first. */
  let onHames: ((deg: number, sg: number) => Spot) | null = null;
  const pointAt = (p: Point, sg: number): Spot => {
    if ('joint' in p) return jointSpot(p.joint, sg);
    if ('hames' in p) return onHames!(p.hames, sg);
    let frame: FrameName = 'body';
    let from: Vec3;
    let dir: Vec3;
    if ('top' in p) {
      from = [p.out * sg, 1.2, p.top];
      dir = [0, 1, 0];
    } else {
      frame = 'head' in p ? 'head' : 'body';
      const s = FRAMES[frame].side;
      from = at2(frame, 'head' in p ? p.head : p.side);
      dir = [s[0] * sg, s[1] * sg, s[2] * sg];
    }
    const hit = skinAt(from, dir) ?? { p: add(from, dir, 0.1), w: [[bone(frame === 'head' ? 'head' : 'chest'), 1]] as Weights };
    const on = frame === 'head' ? 'head' : (p as { on?: string }).on;
    return { p: add(hit.p, dir, p.lift ?? 0), w: carried(hit as Spot, on) };
  };

  const collar = (c: Collar) => {
    const u = dir2('body', c.zero);
    const across = unit(cross([1, 0, 0], u));
    const mid = at2('body', c.centre);
    const n = 28;
    const w: Weights = [[bone(c.on), 1]];
    const dirAt = (a: number): Vec3 => add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], [1, 0, 0], Math.sin(a));
    const angles = Array.from({ length: n }, (_, i) => (2 * Math.PI * i) / n);
    const reachAt = (a: number) => Math.max(...[-0.035, 0.035].map((o) => skinAt(add(mid, across, o), dirAt(a))?.t ?? 0.25));
    const raw = angles.map(reachAt);
    // Left and right alike, whatever the generated mesh does.
    const even = smooth(raw.map((v, i) => Math.max(v, raw[(n - i) % n])), true, 3);
    const profile = (a: number): P2 => {
      const deg = Math.abs((Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI);
      const k = Math.max(1, c.profile.findIndex((p) => p[0] >= deg));
      const [p, q] = [c.profile[k - 1], c.profile[k]];
      const t = (deg - p[0]) / (q[0] - p[0]);
      return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    };
    const sides = 9;
    const reachNear = (a: number) => {
      const f = ((((a / (2 * Math.PI)) % 1) + 1) % 1) * n;
      const i = Math.floor(f) % n;
      return even[i] + (even[(i + 1) % n] - even[i]) * (f - Math.floor(f));
    };
    loft(
      angles.map((a, i) => {
        const [out, deep] = profile(a);
        return Array.from({ length: sides }, (_, k): Spot => {
          const g = (-2 * Math.PI * k) / sides;
          // Fuller behind, where it bears on the shoulder.
          const o = Math.cos(g) * deep;
          const r = even[i] + out * 0.42 + Math.sin(g) * out * 0.58 * (o < 0 ? 1.12 : 0.9);
          return { p: add(add(mid, across, o), dirAt(a), r), w };
        });
      }),
      (_, k) => (Math.cos((-2 * Math.PI * k) / sides) < -0.75 ? c.lining : c.colour),
      true
    );
    // Hames: in the groove on the front face, up past the top into a horn with a knob.
    const steps = 13;
    onHames = (deg, sg) => {
      const a = (sg * deg * Math.PI) / 180;
      const [out, deep] = profile(a);
      return { p: add(add(mid, across, deep * 0.72), dirAt(a), reachNear(a) + out * 0.82), w };
    };
    for (const sg of [1, -1]) {
      const bar = Array.from({ length: steps }, (_, i) => onHames!(c.hames.arc[0] + ((c.hames.arc[1] - c.hames.arc[0]) * i) / (steps - 1), sg));
      const up = add([0, 1, 0], [sg, 0, 0], 0.28);
      const horn = { p: add(bar[0].p, unit(up), c.hames.hornM), w };
      tube([horn, ...bar], c.hames.thick, c.hames.colour, false);
      const k = c.hames.thick * 1.5;
      const ball = [-1, -0.6, 0, 0.6, 1].map((h): Spot[] =>
        Array.from({ length: 6 }, (_, q): Spot => {
          const g = (2 * Math.PI * q) / 6;
          const r = k * Math.sqrt(Math.max(0.02, 1 - h * h));
          return { p: add(horn.p, [Math.cos(g) * r, h * k, -Math.sin(g) * r]), w };
        })
      );
      loft(ball, c.hames.knob);
    }
  };

  let before = 0;
  for (const part of parts) {
    const start = index.length;
    switch (part.kind) {
      case 'ring':
        ring(part);
        break;
      case 'strap':
        strap(part);
        break;
      case 'collar':
        collar(part);
        break;
      case 'plate': {
        const f = FRAMES[part.frame];
        for (const sg of [1, -1]) {
          const dir: Vec3 = [f.side[0] * sg, f.side[1] * sg, f.side[2] * sg];
          const skin = Math.max(...[-0.5, 0, 0.5].map((k) => skinAt(at2(part.frame, [part.at[0], part.at[1] + k * part.size[1]]), dir)?.t ?? 0.09));
          const w: Weights = [[bone(part.on), 1]];
          // A rounded leather plate, a little cupped, standing off further in front of the eye than behind it.
          const outline: P2[] = [[-1, -0.88], [-0.88, -1], [0.7, -1], [1, -0.7], [1, 0.7], [0.7, 1], [-0.88, 1], [-1, 0.88]];
          const face = (off: number) =>
            outline.map(([a, b]): Spot => {
              const stand = part.stand[0] + (part.stand[1] - part.stand[0]) * ((a + 1) / 2) - 0.008 * b * b;
              return { p: add(at2(part.frame, [part.at[0] + a * part.size[0] * 0.5, part.at[1] + b * part.size[1] * 0.5]), dir, skin + stand + off), w };
            });
          const [a, b] = [face(0), face(0.009)];
          loft(sg > 0 ? [b, a] : [a, b], part.colour);
        }
        break;
      }
      case 'ringlet': {
        const f = FRAMES[part.frame];
        for (const sg of [1, -1]) {
          const dir: Vec3 = [f.side[0] * sg, f.side[1] * sg, f.side[2] * sg];
          const from = at2(part.frame, part.at);
          const hub = add(from, dir, (skinAt(from, dir)?.t ?? 0.06) + part.lift);
          const w: Weights = [[bone(part.on), 1]];
          const n = 12;
          loft(
            Array.from({ length: n }, (_, i) => {
              const g = (2 * Math.PI * i) / n;
              const out = add([f.e1[0] * Math.cos(g), f.e1[1] * Math.cos(g), f.e1[2] * Math.cos(g)], f.e2, Math.sin(g));
              return [0, 1, 2, 3].map((k): Spot => {
                const q = (Math.PI * k) / 2;
                return { p: add(add(hub, out, part.radius + Math.cos(q) * part.thick), f.side, Math.sin(q) * part.thick), w };
              });
            }),
            part.colour,
            true
          );
        }
        break;
      }
      case 'line': {
        for (const sg of [1, -1]) {
          const pts = part.through.map((p) => pointAt(p, sg));
          const out: Spot[] = [];
          for (let i = 0; i < pts.length - 1; i++) {
            const long = Math.hypot(...sub(pts[i + 1].p, pts[i].p));
            const steps = part.chain ? Math.max(3, Math.round(long / 0.045)) : 6;
            out.push(...span(pts[i], pts[i + 1], part.sag[i] ?? 0, steps));
          }
          out.push(pts[pts.length - 1]);
          tube(out, part.radius, part.colour, !!part.chain, 4);
        }
        break;
      }
      case 'wire': {
        const w: Weights = [[bone(part.on), 1]];
        for (const sg of [1, -1]) {
          const pts = part.through.map(([x, y, z]): Spot => ({ p: [x * sg, y, z], w }));
          tube(part.closed ? [...pts, pts[0], pts[1]] : pts, part.radius, part.colour, false);
        }
        break;
      }
      case 'figure': {
        const clothAt = gearAt(before);
        for (const sg of [1, -1]) {
          const dir: Vec3 = [sg, 0, 0];
          // Seen from the horse's left, right is behind; from its right, ahead.
          const at = ([right, up]: P2): P2 => [part.at[0] + (up - 0.5) * part.size[0], part.at[1] - sg * (right - 0.5) * part.size[1]];
          for (const stroke of part.strokes) {
            const line = stroke.map(at);
            for (let i = 0; i < line.length - 1; i++) {
              const [a, b] = [line[i], line[i + 1]];
              const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
              const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
              const half = part.brush / 2;
              const steps = Math.max(2, Math.ceil(l / 0.03));
              const rows: Spot[][] = [];
              for (let k = 0; k <= steps; k++) {
                // The brush is as long past the corner as it is wide, so that two lines meet in a full corner.
                const t = -half + ((l + part.brush) * k) / steps;
                const edge = [-1, 1].map((e) => clothAt(at2('body', [a[0] + d[0] * t - d[1] * half * e * sg, a[1] + d[1] * t + d[0] * half * e * sg]), dir));
                if (edge[0] && edge[1]) rows.push([lay(edge[0], -0.002), lay(edge[1], -0.002), lay(edge[1], 0.003), lay(edge[0], 0.003)]);
              }
              if (rows.length > 1) loft(rows, part.colour);
            }
          }
          function lay(s: Spot, h: number): Spot {
            return { p: add(s.p, dir, h), w: s.w };
          }
        }
        break;
      }
      case 'over': {
        const c = at2('body', part.centre);
        const n = Math.round((part.halfArc * 2) / 9);
        const w: Weights = [[bone('chest'), 1]];
        const angles = Array.from({ length: n + 1 }, (_, i) => ((-part.halfArc + (2 * part.halfArc * i) / n) * Math.PI) / 180);
        const over = smooth(angles.map((a) => skinAt(c, [Math.sin(a), Math.cos(a), 0])?.t ?? 0.33), false);
        const top = angles.map((a, i): Spot => ({ p: add(c, [Math.sin(a), Math.cos(a), 0], over[i] + part.lift), w }));
        const [r, l] = [jointSpot(part.joint, -1), jointSpot(part.joint, 1)];
        const hang = 7;
        tube([...span(r, top[0], 0, hang), ...top, ...span(l, top[top.length - 1], 0, hang).reverse()], part.radius, part.colour, true, 4);
        break;
      }
    }
    before = start;
  }

  // Smooth normals, as leather and chain have no sharp edges worth their extra corners.
  const normal = new Float32Array(position.length);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const at = (i: number): Vec3 => [position[i], position[i + 1], position[i + 2]];
    const n = cross(sub(at(b), at(a)), sub(at(c), at(a)));
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) normal[i + k] += n[k];
  }
  for (let i = 0; i < normal.length; i += 3) {
    const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
    for (let k = 0; k < 3; k++) normal[i + k] /= l;
  }
  return {
    position: new Float32Array(position),
    normal,
    color: new Float32Array(color),
    joints: new Uint16Array(joints),
    weights: new Float32Array(weights),
    index: new Uint16Array(index),
    boneNames,
  };
}
