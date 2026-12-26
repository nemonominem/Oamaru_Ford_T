/**
 * Street bodies (C-141, P-30): a generated figure (tools/assets/sources/<id>/source.glb, about 20,000 triangles, arms held out) made into a
 * light body on the 16 bones of the street people. Plain numbers, no Blender, no three.js; build.mjs reads and writes the files.
 *
 *   source -> weld -> scale and stand on the ground -> measure the joints -> say what each corner belongs to (skin, cloth, hat ...)
 *          -> tie to the bones -> let the arms hang -> join triangles -> StreetBody
 *
 * The last step is the game's own (lighterSteps in generatedBody.ts), so near and far shapes come from one rule.
 */
import { BONE, BONE_COUNT, type Joints } from '../../../src/sim/people/builds';
import { BODY_PARTS, lighterSteps, normalsOf, type BodyPart } from '../../../src/sim/people/generatedBody';
import { clamp, lerp, rgb, smooth } from '../../../src/sim/people/shape';
import { finish } from '../../../src/sim/render/slices';

export interface Raw { positions: Float32Array; colors: Float32Array; indices: Uint32Array }

/** `streetBody` of a spec. Heights are shares of the whole height, hat included. */
export interface Plan {
  /** With the hat on, m. */
  height: number;
  skirt: boolean;
  /** The main cloth is a waistcoat: at a raised arm it stays on the chest. */
  sleeveless?: boolean;
  /** Where a coat ends that is the colour of the trousers: just above this height, whatever lies inside the coat's outline is trousers. */
  hem?: number;
  triangles: number;
  /** What the figure wears: a corner belongs to the part whose colour is nearest among those of its height. */
  parts: readonly { part: BodyPart; colours: readonly string[]; from: number; to: number; on?: readonly ('head' | 'hands' | 'trunk')[] }[];
}

export interface StreetBody {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  /** Number in BODY_PARTS, one a corner. */
  parts: Uint8Array;
  skinIndices: Uint16Array;
  skinWeights: Float32Array;
  indices: Uint32Array;
  /** Where the 16 bones are, x y z each. */
  rest: Float32Array;
}

export const ON_HEAD: readonly BodyPart[] = ['skin', 'hair', 'hat', 'band', 'asMade'];

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const long = (a: V) => Math.hypot(a[0], a[1], a[2]);
const at = (p: ArrayLike<number>, i: number): V => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];

export function weld(r: Raw): Raw {
  const known = new Map<string, number>();
  const of = new Uint32Array(r.positions.length / 3);
  const P: number[] = [], C: number[] = [], n: number[] = [];
  for (let i = 0; i < of.length; i++) {
    const key = at(r.positions, i).map((v) => Math.round(v * 1e5)).join();
    let q = known.get(key);
    if (q === undefined) {
      known.set(key, (q = n.length));
      n.push(0);
      P.push(...at(r.positions, i));
      C.push(0, 0, 0);
    }
    of[i] = q;
    n[q]++;
    for (let c = 0; c < 3; c++) C[q * 3 + c] += r.colors[i * 3 + c];
  }
  n.forEach((m, q) => { for (let c = 0; c < 3; c++) C[q * 3 + c] /= m; });
  const index: number[] = [];
  for (let t = 0; t < r.indices.length; t += 3) {
    const [a, b, c] = [of[r.indices[t]], of[r.indices[t + 1]], of[r.indices[t + 2]]];
    if (a !== b && b !== c && a !== c) index.push(a, b, c);
  }
  return { positions: new Float32Array(P), colors: new Float32Array(C), indices: new Uint32Array(index) };
}

/** Feet on y = 0 about the origin, and as tall as the plan says. */
export function stand(r: Raw, height: number): void {
  const p = r.positions;
  let lo = Infinity, hi = -Infinity;
  for (let i = 1; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
  const s = height / (hi - lo);
  const box = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) {
    if (p[i + 1] > lo + 0.03 * (hi - lo)) continue;
    box[0] = Math.min(box[0], p[i]); box[1] = Math.max(box[1], p[i]);
    box[2] = Math.min(box[2], p[i + 2]); box[3] = Math.max(box[3], p[i + 2]);
  }
  const x = (box[0] + box[1]) / 2;
  // The ankle stands a quarter of the boot in front of the heel.
  const z = lerp(box[2], box[3], 0.27);
  for (let i = 0; i < p.length; i += 3) { p[i] = (p[i] - x) * s; p[i + 1] = (p[i + 1] - lo) * s; p[i + 2] = (p[i + 2] - z) * s; }
}

export interface Arm { shoulder: V; elbow: V; wrist: V }
export interface Measured { rest: Float32Array; arms: [Arm, Arm]; j: Pick<Joints, 'ankleY' | 'kneeY' | 'hipY' | 'hipX' | 'waistY' | 'shoulderY' | 'shoulderX' | 'headY'> }

/** Shoulders from the widest level under the chin, arms from the fingertips; the rest are the shares of a standing person. */
export function measure(r: Raw, h: number): Measured {
  const p = r.positions;
  let top = 0.8 * h;
  for (let y = 0.86 * h; y > 0.7 * h; y -= 0.002 * h) {
    let a = 0, b = 0;
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - y) < 0.006 * h) { a = Math.max(a, -p[i]); b = Math.max(b, p[i]); }
    if (Math.min(a, b) > 0.1 * h) { top = y; break; }
  }
  const shoulderY = top - 0.022 * h;
  const shoulderX = 0.1 * h;
  /** Middle, front to back, of the body or arm at a height and side. */
  const midZ = (x: number, y: number, near: number, or: number) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < p.length; i += 3) if (Math.hypot(p[i] - x, p[i + 1] - y) < near) { lo = Math.min(lo, p[i + 2]); hi = Math.max(hi, p[i + 2]); }
    return lo < hi ? (lo + hi) / 2 : or;
  };
  const arms = ([-1, 1] as const).map((side): Arm => {
    let tip: V = [0, 0, 0];
    for (let i = 0; i < p.length; i += 3) if (p[i + 1] > 0.3 * h && p[i + 1] < shoulderY && side * p[i] > side * tip[0]) tip = [p[i], p[i + 1], p[i + 2]];
    const sh: V = [side * shoulderX, shoulderY, midZ(side * shoulderX, shoulderY, 0.02 * h, 0)];
    const l = long(sub(tip, sh));
    const wrist = tip.map((v, k) => v + ((sh[k] - v) / l) * 0.102 * h) as V;
    wrist[2] = midZ(wrist[0], wrist[1], 0.015 * h, wrist[2]);
    const elbow = sh.map((v, k) => lerp(v, wrist[k], 0.53)) as V;
    // The arm is not quite straight: the elbow lies in the middle of the arm there.
    elbow[2] = midZ(elbow[0], elbow[1], 0.02 * h, elbow[2]);
    return { shoulder: sh, elbow, wrist };
  }) as [Arm, Arm];
  const both = (from: 'shoulder' | 'elbow', to: 'elbow' | 'wrist') => (long(sub(arms[0][from], arms[0][to])) + long(sub(arms[1][from], arms[1][to]))) / 2;
  const upperArm = both('shoulder', 'elbow');
  const forearm = both('elbow', 'wrist');
  const hipY = 0.505 * h, ankleY = 0.045 * h, kneeY = 0.275 * h, hipX = 0.052 * h;
  const j = { ankleY, kneeY, hipY, hipX, waistY: hipY + 0.085 * h, shoulderY, shoulderX, headY: shoulderY + 0.075 * h };
  const rest = new Float32Array(BONE_COUNT * 3);
  const put = (bone: number, x: number, y: number, z: number) => rest.set([x, y, z], bone * 3);
  const spine = midZ(0, j.waistY, 0.03 * h, 0);
  put(BONE.body, 0, hipY, 0); put(BONE.pelvis, 0, hipY + 0.03 * h, 0); put(BONE.chest, 0, j.waistY, 0);
  put(BONE.head, 0, j.headY, midZ(0, j.headY, 0.02 * h, spine));
  for (const s of [0, 1] as const) {
    const q = s === 0 ? -1 : 1;
    put(BONE.arm[s], q * shoulderX, shoulderY, arms[s].shoulder[2]);
    put(BONE.elbow[s], q * shoulderX, shoulderY - upperArm, arms[s].shoulder[2]);
    put(BONE.hand[s], q * shoulderX, shoulderY - upperArm - forearm, arms[s].shoulder[2]);
    put(BONE.leg[s], q * hipX, hipY, 0); put(BONE.knee[s], q * hipX, kneeY, 0); put(BONE.ankle[s], q * hipX, ankleY, 0);
  }
  return { rest, arms, j };
}

/** How far along the arm (`t`), how far past the shoulder joint, how far from the arm's axis (plus = towards the body), as lengths. */
function onArm(q: V, a: Arm, side: 0 | 1): { t: number; past: number; inward: number; round: number; length: number; elbow: number } {
  const line = sub(a.wrist, a.shoulder);
  const length = long(line);
  const d = line.map((v) => v / length) as V;
  const rel = sub(q, a.shoulder);
  // Halfway between along the arm and straight out: the cap of the shoulder lies outside the joint, not below it.
  const out = side === 0 ? -1 : 1;
  const half = [d[0] + out * 1.2, d[1]];
  const t = dot(rel, d);
  const inward = (rel[0] * d[1] - rel[1] * d[0]) * (side === 0 ? -1 : 1);
  const elbow = dot(sub(a.elbow, a.shoulder), d);
  // By the shoulder the chest and the shoulder blade also lie before and behind the sleeve, not only beside it. Lower down only the sleeve is there.
  const before = (rel[2] - (t / elbow) * (a.elbow[2] - a.shoulder[2])) * (1 - smooth(0.4 * elbow, 0.7 * elbow, t));
  return { t, round: Math.hypot(Math.max(0, inward), before), past: (rel[0] * half[0] + rel[1] * half[1]) / Math.hypot(...half), inward, length, elbow };
}

export function neighbours(index: Uint32Array, count: number): number[][] {
  const near: Set<number>[] = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { near[index[t + k]].add(index[t + ((k + 1) % 3)]); near[index[t + ((k + 1) % 3)]].add(index[t + k]); }
  return near.map((s) => [...s]);
}

/** The part each corner belongs to. Two rounds of asking the neighbours take out single specks. */
export function partsOf(r: Raw, m: Measured, plan: Plan): Uint8Array {
  const h = plan.height;
  const count = r.positions.length / 3;
  const rows = plan.parts.flatMap((row) => row.colours.map((c) => ({ ...row, id: BODY_PARTS.indexOf(row.part), c: rgb(parseInt(c.slice(1), 16)).map(Math.sqrt) })));
  const out = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const q = at(r.positions, i);
    const y = q[1] / h;
    const side = q[0] < 0 ? 0 : 1;
    const { t, length } = onArm(q, m.arms[side], side);
    const where = q[1] > m.j.headY - 0.02 * h ? 'head' : t > length * 0.5 && Math.abs(q[0]) > 0.13 * h ? 'hands' : 'trunk';
    let best = Infinity;
    for (const row of rows) {
      if (y < row.from || y > row.to || (row.on && !row.on.includes(where))) continue;
      const far = Math.hypot(...[0, 1, 2].map((k) => Math.sqrt(r.colors[i * 3 + k]) - row.c[k]));
      if (far < best) { best = far; out[i] = row.id; }
    }
  }
  if (plan.hem !== undefined) {
    const band: number[] = [];
    for (let i = 0; i < count; i++) if (BODY_PARTS[out[i]] === 'main' && r.positions[i * 3 + 1] < (plan.hem + 0.022) * h) band.push(i);
    const place = (i: number) => ({ i, turn: Math.atan2(r.positions[i * 3], r.positions[i * 3 + 2]), out: Math.hypot(r.positions[i * 3], r.positions[i * 3 + 2]) });
    const all = band.map(place).filter((p) => onArm(at(r.positions, p.i), m.arms[r.positions[p.i * 3] < 0 ? 0 : 1], r.positions[p.i * 3] < 0 ? 0 : 1).inward > 0.05 * h);
    for (const p of all) {
      const outline = Math.max(...all.filter((q) => Math.abs(Math.atan2(Math.sin(q.turn - p.turn), Math.cos(q.turn - p.turn))) < 0.12).map((q) => q.out));
      if (p.out < outline - 0.007 * h) out[p.i] = BODY_PARTS.indexOf('lower');
    }
  }
  const near = neighbours(r.indices, count);
  for (let round = 0; round < 2; round++) {
    const was = out.slice();
    for (let i = 0; i < count; i++) {
      const votes = new Map<number, number>();
      for (const v of near[i]) votes.set(was[v], (votes.get(was[v]) ?? 0) + 1);
      for (const [id, n] of votes) if (n > near[i].length * 0.7) out[i] = id;
    }
  }
  return out;
}

/** Bone weights by rule, on the figure with its arms out: [bone, share] pairs. */
function weigh(q: V, m: Measured, h: number, skirted: boolean, face: boolean, armholes = 1): Map<number, number> {
  const { j } = m;
  const list = new Map<number, number>();
  const add = (b: number, w: number) => { if (w > 1e-4) list.set(b, (list.get(b) ?? 0) + w); };
  const side = q[0] < 0 ? 0 : 1;
  const { t, past, round, length, elbow } = onArm(q, m.arms[side], side);
  // Past the shoulder it is arm, but for the side of the chest under the armpit, further in than a sleeve is wide. Lower down the body is further off.
  const sleeve = 0.042 * h + 0.2 * Math.max(0, t - 0.07 * h);
  const arm = armholes * (q[1] > j.shoulderY + 0.05 * h ? 0 : smooth(-0.012 * h, 0.03 * h, past) * (1 - smooth(sleeve * 0.92, sleeve * 1.25, round)));
  if (arm > 0) {
    const low = smooth(elbow - 0.03 * h, elbow + 0.03 * h, t);
    const hand = smooth(length - 0.012 * h, length + 0.006 * h, t);
    add(BONE.arm[side], arm * (1 - low)); add(BONE.elbow[side], arm * low * (1 - hand)); add(BONE.hand[side], arm * low * hand);
  }
  const rest = 1 - arm;
  if (rest <= 1e-4) return list;
  const y = q[1];
  const chest = smooth(j.waistY - 0.04 * h, j.waistY + 0.07 * h, y);
  if (y > j.waistY) {
    // The chin hangs in front of the neck, below the joint, and turns with the head; collars stay with the coat.
    const neck = m.rest[BONE.head * 3 + 2];
    const up = y + 0.95 * Math.max(0, q[2] - neck - 0.004 * h);
    const head = face ? smooth(j.headY - 0.034 * h, j.headY - 0.004 * h, up) : 0;
    add(BONE.head, rest * head); add(BONE.chest, rest * (1 - head) * chest); add(BONE.pelvis, rest * (1 - head) * (1 - chest));
    return list;
  }
  if (skirted) {
    // As the skirts of figure.ts: it hangs from the waist, and each leg draws its own side along.
    const right = smooth(-j.hipX * 1.5, j.hipX * 1.5, q[0]);
    const pull = 0.78 * smooth(j.waistY, j.kneeY * 0.7, y);
    const low = 0.7 * smooth(j.kneeY * 1.1, j.ankleY, y);
    add(BONE.pelvis, rest * (1 - pull) * (1 - chest)); add(BONE.chest, rest * (1 - pull) * chest);
    for (const s of [0, 1] as const) { const w = s ? right : 1 - right; add(BONE.leg[s], rest * Math.max(0, pull - low) * w); add(BONE.knee[s], rest * Math.min(low, pull) * w); }
    return list;
  }
  const right = smooth(-0.012 * h, 0.012 * h, q[0]);
  const leg = smooth(j.hipY + 0.02 * h, j.hipY - 0.1 * h, y);
  const shin = smooth(j.kneeY + 0.03 * h, j.kneeY - 0.03 * h, y);
  const boot = smooth(j.ankleY + 0.03 * h, j.ankleY + 0.008 * h, y);
  add(BONE.pelvis, rest * (1 - leg) * (1 - chest)); add(BONE.chest, rest * (1 - leg) * chest);
  for (const s of [0, 1] as const) {
    const w = (s ? right : 1 - right) * leg * rest;
    add(BONE.leg[s], w * (1 - shin)); add(BONE.knee[s], w * shin * (1 - boot)); add(BONE.ankle[s], w * shin * boot);
  }
  return list;
}

/** How often each corner by an armhole takes the mean of its neighbours: spreads the seam between arm and body over a few centimetres of cloth. */
const SOFT_ROUNDS = 12;

/** The rule cuts the cloth at a line. A corner whose neighbours hang on arm and body in other shares moves towards them, so a raised arm draws the cloth along. */
function softArmholes(weights: Map<number, number>[], near: number[][]): void {
  const upper = [BONE.arm[0], BONE.arm[1]];
  const armOf = (list: Map<number, number>) => upper.reduce((sum, b) => sum + (list.get(b) ?? 0), 0);
  for (let round = 0; round < SOFT_ROUNDS; round++) {
    const was = weights.slice();
    weights.forEach((list, i) => {
      // Only where upper arm and trunk meet: not at the elbow, the neck or the waist.
      const own = armOf(list);
      if (!near[i].length || list.has(BONE.elbow[0]) || list.has(BONE.elbow[1]) || list.has(BONE.head)) return;
      if (!near[i].some((v) => Math.abs(armOf(was[v]) - own) > 0.02)) return;
      const sum = new Map<number, number>();
      for (const [b, w] of list) sum.set(b, w / 2);
      for (const v of near[i]) for (const [b, w] of was[v]) sum.set(b, (sum.get(b) ?? 0) + w / 2 / near[i].length);
      weights[i] = sum;
    });
  }
}

/** From held out to hanging: each part of an arm turns as one piece, the joints blend. The game bends the fingers. */
function hangArms(r: Raw, m: Measured, weights: Map<number, number>[]): void {
  /** The shortest turn that takes the line `from`-`to` straight down. */
  const down = (from: V, to: V) => {
    const l = long(sub(to, from));
    const [x, y, z] = sub(to, from).map((v) => v / l);
    const v: V = [z, 0, -x]; // line x (0, -1, 0)
    const c = -y, k = 1 / (1 + c);
    return (q: V): V => {
      const across: V = [v[1] * q[2] - v[2] * q[1], v[2] * q[0] - v[0] * q[2], v[0] * q[1] - v[1] * q[0]];
      const along = dot(v, q) * k;
      return [c * q[0] + across[0] + along * v[0], c * q[1] + across[1] + along * v[1], c * q[2] + across[2] + along * v[2]];
    };
  };
  const parts = new Map<number, { turn: (q: V) => V; from: V; to: V }>();
  for (const s of [0, 1] as const) {
    const a = m.arms[s];
    const low = down(a.elbow, a.wrist);
    parts.set(BONE.arm[s], { turn: down(a.shoulder, a.elbow), from: a.shoulder, to: at(m.rest, BONE.arm[s]) });
    parts.set(BONE.elbow[s], { turn: low, from: a.elbow, to: at(m.rest, BONE.elbow[s]) });
    parts.set(BONE.hand[s], { turn: low, from: a.wrist, to: at(m.rest, BONE.hand[s]) });
  }
  weights.forEach((list, i) => {
    const p = at(r.positions, i);
    const P: V = [0, 0, 0];
    for (const [bone, w] of list) {
      const part = parts.get(bone);
      const q = part ? part.turn(sub(p, part.from)) : p;
      for (let k = 0; k < 3; k++) P[k] += w * (q[k] + (part ? part.to[k] : 0));
    }
    r.positions.set(P, i * 3);
  });
}

/** The finest version within the plan's triangles: one run with a ladder of allowed errors, every rung going on from the one before. */
function reduce(r: Raw & { parts: Uint8Array }, plan: Plan, headY: number): Uint32Array {
  const ladder = Array.from({ length: 60 }, (_, i) => 0.0008 * 1.1 ** i);
  const rungs = finish(lighterSteps(r, headY, ladder));
  const fits = rungs.find((index) => index.length / 3 <= plan.triangles);
  if (!fits) throw new Error(`more than ${plan.triangles} triangles at every error allowed`);
  return fits;
}

export function makeBody(source: Raw, plan: Plan): StreetBody {
  const h = plan.height;
  const r = weld(source);
  stand(r, h);
  const m = measure(r, h);
  const parts = partsOf(r, m, plan);
  const [lower, main] = [BODY_PARTS.indexOf('lower'), BODY_PARTS.indexOf('main')];
  const weights = Array.from(parts, (part, i) => weigh(at(r.positions, i), m, h, plan.skirt && (part === lower || r.positions[i * 3 + 1] > 0.2 * h), ON_HEAD.includes(BODY_PARTS[part]), plan.sleeveless && part === main ? 0.2 : 1));
  softArmholes(weights, neighbours(r.indices, weights.length));
  hangArms(r, m, weights);
  const index = reduce({ ...r, parts }, plan, m.j.headY);
  // Only the corners that are left.
  const place = new Map<number, number>();
  for (const v of index) if (!place.has(v)) place.set(v, place.size);
  const n = place.size;
  const body = {
    positions: new Float32Array(n * 3), colors: new Float32Array(n * 3), parts: new Uint8Array(n),
    skinIndices: new Uint16Array(n * 4), skinWeights: new Float32Array(n * 4), indices: index.map((v) => place.get(v)!), rest: m.rest,
  };
  for (const [from, to] of place) {
    body.positions.set(at(r.positions, from), to * 3);
    body.colors.set(at(r.colors, from), to * 3);
    body.parts[to] = parts[from];
    const top = [...weights[from]].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0);
    top.forEach(([b, w], k) => { body.skinIndices[to * 4 + k] = b; body.skinWeights[to * 4 + k] = w / sum; });
  }
  let lo = Infinity;
  for (let i = 1; i < body.positions.length; i += 3) lo = Math.min(lo, body.positions[i]);
  for (let i = 1; i < body.positions.length; i += 3) body.positions[i] -= lo;
  // Light from the triangles that are left, as for the versions further off (lightened()).
  return { ...body, normals: normalsOf(body.positions, body.indices) };
}
