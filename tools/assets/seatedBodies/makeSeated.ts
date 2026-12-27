/**
 * A man who sits, on the 16 bones of the street people (src/sim/people/builds.ts): one body and several heads. Plain numbers, no Blender, no
 * three.js; takeFigure.mjs and build.mjs read and write the files.
 *
 *   a driver as he sits, hands closed (takeFigure.mjs) -> weld -> his joints on the 16 bones -> as long as a street man's -> undo that pose -> seated body
 *   a street man's source.glb -> weld, stand, measure, name the parts (streetBodies/makeBody.ts) -> keep what is head -> on the body's neck
 *
 * Undoing the pose is the point: every corner is put where the 16 bones bring it back to exactly the shape it was taken in. Hips, knees and
 * elbows that were modelled bent stay whole in every seat, though the street people have no bones for them.
 */
import { BONE, BONE_COUNT, BONE_PARENT, BUILDS, jointsOf } from '../../../src/sim/people/builds';
import { BODY_PARTS, lighterSteps, normalsOf, type BodyPart } from '../../../src/sim/people/generatedBody';
import { into, outOf, plus, reach, turned, within, type Frame, type V3 } from '../../../src/sim/people/limbs';
import { FIST_M } from '../../../src/sim/people/seatedLimbs';
import { finish } from '../../../src/sim/render/slices';
import { measure, neighbours, ON_HEAD, partsOf, stand, weld, type Plan, type Raw, type StreetBody } from '../streetBodies/makeBody';

export interface Taken {
  positions: Float32Array;
  index: Uint32Array;
  colors: Float32Array;
  /** Bones of the figure's own rig that hold each corner, with their shares. */
  bones: (readonly [string, number])[][];
  joints: Record<string, V3>;
  frames: Record<string, Frame>;
}
/** `seatedBody` of a spec. */
export interface SeatedPlan {
  triangles: number;
  /** Above the seat a corner darker than `cloth` (mean of its colour, linear) is the jacket's; one whose darkest colour is above `shirt` is shirt; between them is skin. */
  cloth: number;
  shirt: number;
  /** The throat is cut this far under the head joint, m, inside the jaw of every head. */
  throat: number;
  heads: Record<string, HeadPlan>;
}
export interface HeadPlan {
  /** Spec of the street body whose head this is. */
  from: string;
  /** Size against the street body's own. */
  scale: number;
  /** Where the body's head joint lies in the street figure, shares of its height: up and ahead. */
  joint: readonly [number, number];
  /** Chin and throat are kept down to `neck`, behind the joint only to `nape`, where the collar begins; shares of its height. */
  neck: number;
  nape: number;
  /** Behind, the hair ends so far above the head joint, m (as built). */
  hairEnds: number;
  triangles: number;
}

/** A white shirt and its collar, linear. */
const LINEN: V3 = [0.72, 0.69, 0.62];

const partId = (p: BodyPart) => BODY_PARTS.indexOf(p);
const at = (p: ArrayLike<number>, i: number): V3 => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];

/** Which of the 16 bones take over from a bone of the driver's rig. Half-way bones are shared by the two they lie between. */
function takesOver(name: string): (readonly [number, number])[] {
  const s = name.endsWith('_L') ? 1 : 0;
  const bone = name.replace(/_[LR]$/, '');
  switch (bone) {
    case 'root': case 'hips': return [[BONE.pelvis, 1]];
    case 'spine': return [[BONE.pelvis, 0.5], [BONE.chest, 0.5]];
    case 'chest': return [[BONE.chest, 1]];
    case 'neck': return [[BONE.chest, 0.5], [BONE.head, 0.5]];
    case 'head': return [[BONE.head, 1]];
    case 'upperarm': return [[BONE.arm[s], 1]];
    case 'elbow': return [[BONE.arm[s], 0.5], [BONE.elbow[s], 0.5]];
    case 'forearm': case 'twist': return [[BONE.elbow[s], 1]];
    case 'cuff': return [[BONE.elbow[s], 0.5], [BONE.hand[s], 0.5]];
    case 'seat': return [[BONE.pelvis, 0.5], [BONE.leg[s], 0.5]];
    case 'thigh': return [[BONE.leg[s], 1]];
    case 'knee': return [[BONE.leg[s], 0.5], [BONE.knee[s], 0.5]];
    case 'shin': return [[BONE.knee[s], 1]];
    case 'foot': return [[BONE.ankle[s], 1]];
    default: return [[BONE.hand[s], 1]]; // fingers and grip
  }
}

interface Pose16 {
  /** Where each joint is in the figure as it was taken, how the bone is turned, and how much longer it is on a street man. */
  joint: V3[];
  frame: Frame[];
  longer: number[];
  /** The joints of a street man (build `man`) in the same pose, and at rest. */
  mans: V3[];
  rest: Float32Array;
}
function pose16(f: Taken): Pose16 {
  const man = BUILDS.man;
  const own = jointsOf(man);
  const joint: V3[] = Array(BONE_COUNT);
  const frame: Frame[] = Array(BONE_COUNT);
  const J = f.joints;
  const hips = mid(J.thigh_L, J.thigh_R);
  const shoulders = mid(J.upperarm_L, J.upperarm_R);
  const [pelvis, chest] = [f.frames.hips, f.frames.chest];
  const far = (a: V3, b: V3) => Math.hypot(...plus(a, b, -1));
  // His trunk against a street man's: the joints between lie at the same shares of it.
  const trunk = far(shoulders, hips) / (own.shoulderY - own.hipY);
  [joint[BONE.body], frame[BONE.body]] = [hips, turned(0, 0, 0)];
  [joint[BONE.pelvis], frame[BONE.pelvis]] = [plus(hips, outOf(pelvis, [0, 0.03 * man.height * trunk, 0])), pelvis];
  [joint[BONE.chest], frame[BONE.chest]] = [plus(shoulders, outOf(chest, [0, (own.waistY - own.shoulderY) * trunk, 0])), chest];
  [joint[BONE.head], frame[BONE.head]] = [J.head, f.frames.head];
  for (const s of [0, 1] as const) {
    const side = s === 0 ? 'R' : 'L';
    const [hip, knee, ankle] = [J[`thigh_${side}`], J[`shin_${side}`], J[`foot_${side}`]];
    const [shoulder, elbow, grip] = [J[`upperarm_${side}`], J[`forearm_${side}`], J[`grip_${side}`]];
    const leg = reach(plus(ankle, hip, -1), far(knee, hip), far(ankle, knee), plus(knee, hip, -1), -1);
    [joint[BONE.leg[s]], frame[BONE.leg[s]]] = [hip, leg.upper];
    [joint[BONE.knee[s]], frame[BONE.knee[s]]] = [knee, within(leg.upper, turned(leg.bend, 0, 0))];
    [joint[BONE.ankle[s]], frame[BONE.ankle[s]]] = [ankle, f.frames[`foot_${side}`]];
    // A street person's forearm ends in the middle of the fist (putHand), so the line to the grip is his forearm, however the wrist is bent.
    const arm = reach(plus(grip, shoulder, -1), far(elbow, shoulder), far(grip, elbow), plus(elbow, shoulder, -1), 1);
    const lower = within(arm.upper, turned(-arm.bend, 0, 0));
    [joint[BONE.arm[s]], frame[BONE.arm[s]]] = [shoulder, arm.upper];
    [joint[BONE.elbow[s]], frame[BONE.elbow[s]]] = [elbow, lower];
    [joint[BONE.hand[s]], frame[BONE.hand[s]]] = [plus(grip, outOf(lower, [0, FIST_M, 0])), lower];
  }
  const { rest } = own;
  const mans: V3[] = [joint[BONE.body]];
  for (let b = 1; b < BONE_COUNT; b++) {
    const p = BONE_PARENT[b];
    mans.push(plus(mans[p], outOf(frame[p], plus(at(rest, b), at(rest, p), -1))));
  }
  const longer = Array<number>(BONE_COUNT).fill(1);
  const ends = [[BONE.chest, BONE.head], [BONE.pelvis, BONE.chest], ...[0, 1].flatMap((s) => [[BONE.arm[s], BONE.elbow[s]], [BONE.elbow[s], BONE.hand[s]], [BONE.leg[s], BONE.knee[s]], [BONE.knee[s], BONE.ankle[s]]])];
  for (const [b, end] of ends) longer[b] = far(mans[end], mans[b]) / far(joint[end], joint[b]);
  return { joint, frame, longer, mans, rest };
}

/** Solves m x = v; `m` as three columns. */
function solve([a, b, c]: Frame, v: V3): V3 {
  const cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const dot = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const det = dot(a, cross(b, c));
  if (Math.abs(det) < 0.05) throw new Error(`the bones that hold a corner fold it flat (${det.toFixed(3)})`);
  return [dot(v, cross(b, c)) / det, dot(a, cross(v, c)) / det, dot(a, cross(b, v)) / det];
}

function largest(list: Map<number, number>): (readonly [number, number])[] {
  const top = [...list].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((s, [, w]) => s + w, 0);
  return top.map(([b, w]) => [b, w / sum] as const);
}

/** How often each corner takes half of its shares from its neighbours. */
const SOFT_ROUNDS = 40;
/**
 * The shares spread out over the cloth, so that a pose other than the one he was taken in folds it smoothly. It costs nothing in the pose
 * he was taken in: that one is undone with these very shares. The fist stays one piece.
 */
function softened(shares: Map<number, number>[], index: Uint32Array): Map<number, number>[] {
  const near = neighbours(index, shares.length);
  const fist = shares.map((l) => (l.get(BONE.hand[0]) ?? 0) + (l.get(BONE.hand[1]) ?? 0) > 0.9);
  let now = shares;
  for (let round = 0; round < SOFT_ROUNDS; round++) {
    const was = now;
    now = was.map((list, i) => {
      if (fist[i] || !near[i].length) return list;
      const sum = new Map([...list].map(([b, w]) => [b, w / 2]));
      for (const v of near[i]) for (const [b, w] of was[v]) sum.set(b, (sum.get(b) ?? 0) + w / 2 / near[i].length);
      return sum;
    });
  }
  return now;
}

/** The jacket's shoulder pads end in a point that stands up when he folds his arms: within this of the joint they are rounded off. */
const PAD = { radius: 0.1, rounds: 10 } as const;
function roundShoulder(raw: Raw, joint: V3): void {
  const p = raw.positions;
  const near = neighbours(raw.indices, p.length / 3);
  const pad: number[] = [];
  for (let i = 0; i < near.length; i++) {
    const [x, y, z] = plus(at(p, i), joint, -1);
    if (y > 0 && near[i].length && Math.hypot(x, y, z) < PAD.radius) pad.push(i);
  }
  for (let round = 0; round < PAD.rounds; round++) {
    const moved = pad.map((i) => times(near[i].reduce<V3>((sum, v) => plus(sum, at(p, v)), [0, 0, 0]), 1 / near[i].length));
    pad.forEach((i, k) => {
      const own = at(p, i);
      const share = 0.5 * (1 - Math.hypot(...plus(own, joint, -1)) / PAD.radius);
      p.set(plus(times(own, 1 - share), moved[k], share), i * 3);
    });
  }
}

/**
 * The back of his jacket. In the car a seat back hid it, so it was left with a ledge at the waist and gaps under the arms; on a motor cycle it
 * is what everybody sees. A new back is laid over the old one: rings about the line from hips to shoulders, each place as far out as the old
 * cloth's furthest corner near it, evened out, its edges tucked under what stays. Heights are shares of that line, angles degrees from
 * straight behind.
 */
const BACK = { from: -0.3, to: 0.88, joins: 0.6, rows: 20, half: 112, columns: 18, near: { up: 0.05, side: 14 }, evened: 5, lift: 0.004, tuck: 0.002, lap: 3, sideLap: 2 } as const;
const TRUNK = ['hips', 'root', 'spine', 'chest', 'seat'];
interface NewBack {
  raw: Raw;
  holds: Taken['bones'];
  /** All triangles, the covered ones too: over these the bones' shares spread. */
  whole: Uint32Array;
  /** For each new corner, after the old ones: the old corner nearest to it and how far it goes along with that one, 0 to 1. */
  follows: (readonly [corner: number, share: number])[];
}
function newBack(raw: Raw, holds: (readonly (readonly [string, number])[])[], hips: V3, shoulders: V3, cloth: number): NewBack {
  const p = raw.positions;
  const line = plus(shoulders, hips, -1);
  const long = Math.hypot(...line);
  const up = times(line, 1 / long);
  const ahead: V3 = [0, -up[2], up[1]];
  /** Share of the line, angle from behind (left is plus), metres out. */
  const seen = (v: V3): V3 => {
    const d = plus(v, hips, -1);
    const [h, z] = [d[1] * up[1] + d[2] * up[2], d[1] * ahead[1] + d[2] * ahead[2]];
    return [h / long, Math.atan2(d[0], -z) * (180 / Math.PI), Math.hypot(d[0], z)];
  };
  const n = p.length / 3;
  const places = Array.from({ length: n }, (_, i) => seen(at(p, i)));
  const onTrunk = holds.map((held) => TRUNK.includes([...held].sort((a, b) => b[1] - a[1])[0][0].replace(/_[LR]$/, '')));
  const { rows, columns, near } = BACK;
  let out: number[] = [];
  const from: number[] = [];
  const grid = Array.from({ length: rows * columns }, (_, k) => [BACK.from + ((BACK.to - BACK.from) * Math.floor(k / columns)) / (rows - 1), -BACK.half + (2 * BACK.half * (k % columns)) / (columns - 1)] as const);
  const cloths: number[][] = [];
  for (let t = 0; t < raw.indices.length; t += 3) {
    const c = [raw.indices[t], raw.indices[t + 1], raw.indices[t + 2]];
    if (c.every((v) => onTrunk[v])) cloths.push(c);
  }
  /** How far out along `ray` the old cloth goes, 0 where it has a gap. */
  const furthest = (start: V3, ray: V3) => cloths.reduce((far, [a, b, c]) => {
    const [A, u, v] = [at(p, a), plus(at(p, b), at(p, a), -1), plus(at(p, c), at(p, a), -1)];
    const w = plus(start, A, -1);
    const det = (x: V3, y: V3, z: V3) => x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) + x[2] * (y[0] * z[1] - y[1] * z[0]);
    const d = det(u, v, times(ray, -1));
    if (Math.abs(d) < 1e-12) return far;
    const [s, r, l] = [det(w, v, times(ray, -1)) / d, det(u, w, times(ray, -1)) / d, det(u, v, w) / d];
    return s >= 0 && r >= 0 && s + r <= 1 && l > far ? l : far;
  }, 0);
  /** 0 on the back, 1 at its upper edge, where the new cloth runs into the old one. */
  const joins = grid.map(([h]) => Math.max(0, Math.min(1, (h - BACK.joins) / (BACK.to - BACK.joins))));
  const place = ([h, a]: readonly [number, number], r: number): V3 => {
    const t = a * (Math.PI / 180);
    return plus(plus(plus(hips, up, h * long), [1, 0, 0], r * Math.sin(t)), ahead, -r * Math.cos(t));
  };
  for (const g of grid) {
    const [h, a] = g;
    let [best, far] = [-1, Infinity];
    for (let i = 0; i < n; i++) {
      const off = Math.hypot((places[i][0] - h) / near.up, (places[i][1] - a) / near.side);
      if (onTrunk[i] && off < far) [best, far] = [i, off];
    }
    from.push(best);
    const start = place(g, 0);
    out.push(furthest(start, plus(place(g, 1), start, -1)) || places[best][2]);
  }
  const old = out;
  for (let round = 0; round < BACK.evened; round++) {
    const was = out;
    out = was.map((r, k) => {
      const [y, x] = [Math.floor(k / columns), k % columns];
      const beside = [y > 0 ? k - columns : k, y < rows - 1 ? k + columns : k, x > 0 ? k - 1 : k, x < columns - 1 ? k + 1 : k];
      // The furthest cloth near by counts, not the hollow under a ledge.
      const even = r / 2 + beside.reduce((s, v) => s + was[v], 0) / 8;
      return Math.max(even, (even + old[k]) / 2) * (1 - joins[k]) + old[k] * joins[k];
    });
  }
  const isDark = (c: V3) => (c[0] + c[1] + c[2]) / 3 < cloth;
  const dark = Array.from({ length: n }, (_, i) => at(raw.colors, i)).filter((c, i) => onTrunk[i] && isDark(c));
  // One colour for the whole back: the picture's folds end where the new cloth begins.
  const tone = times(dark.reduce((s, c) => plus(s, c), [0, 0, 0] as V3), 1 / dark.length);
  const P = grid.flatMap((g, k) => {
    const [y, x] = [Math.floor(k / columns), k % columns];
    // Its last rows at the top lie under the old cloth, which ends on them in uneven teeth.
    const deep = Math.max(0, y - (rows - 1 - BACK.lap), BACK.sideLap - x, x - (columns - 1 - BACK.sideLap));
    return [...place(g, out[k] + (deep ? -BACK.tuck * deep : BACK.lift * (1 - joins[k])))];
  });
  /** Under the new cloth: a triangle of the trunk whose middle lies within its edges. */
  const under = (c: readonly number[]) => {
    if (!c.every((v) => onTrunk[v])) return false;
    const [h, a, r] = seen(times(c.reduce((s, v) => plus(s, at(p, v)), [0, 0, 0] as V3), 1 / 3));
    const [y, x] = [((h - BACK.from) / (BACK.to - BACK.from)) * (rows - 1), ((a + BACK.half) / (2 * BACK.half)) * (columns - 1)];
    return y > 0 && y < rows - BACK.lap && x > BACK.sideLap && x < columns - 1 - BACK.sideLap && r < out[Math.round(y) * columns + Math.round(x)] + 0.06;
  };
  const kept: number[] = [];
  for (let t = 0; t < raw.indices.length; t += 3) {
    const c = [raw.indices[t], raw.indices[t + 1], raw.indices[t + 2]];
    if (!under(c)) kept.push(...c);
  }
  for (let i = 0; i < n; i++) if (onTrunk[i] && Math.abs(places[i][1]) < BACK.half && places[i][0] > BACK.joins && isDark(at(raw.colors, i))) raw.colors.set(tone, i * 3);
  const laid: number[] = [];
  for (let y = 0; y < rows - 1; y++) for (let x = 0; x < columns - 1; x++) {
    const a = n + y * columns + x;
    laid.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1);
  }
  return {
    raw: { positions: Float32Array.from([...p, ...P]), colors: Float32Array.from([...raw.colors, ...grid.flatMap(() => tone)]), indices: Uint32Array.from([...kept, ...laid]) },
    whole: Uint32Array.from([...raw.indices, ...laid]), follows: from.map((v, k) => [v, joins[k]] as const),
    holds: [...holds, ...from.map((i) => holds[i])] as Taken['bones'],
  };
}

interface Loose { raw: Raw; parts: Uint8Array; weights: (readonly [number, number])[][] }

/** Only the triangles asked for, at most `triangles` of them, on only the corners that are left. */
function finished({ raw, parts, weights }: Loose, keep: (t: V3) => boolean, triangles: number, headY: number, rest: Float32Array): StreetBody {
  const kept: number[] = [];
  for (let t = 0; t < raw.indices.length; t += 3) {
    const c = [raw.indices[t], raw.indices[t + 1], raw.indices[t + 2]] as const;
    if (keep(c)) kept.push(...c);
  }
  const ladder = Array.from({ length: 60 }, (_, i) => 0.0006 * 1.1 ** i);
  const rungs = finish(lighterSteps({ ...raw, parts, indices: Uint32Array.from(kept) }, headY, ladder));
  const index = rungs.find((r) => r.length / 3 <= triangles);
  if (!index) throw new Error(`more than ${triangles} triangles at every error allowed`);
  const place = new Map<number, number>();
  for (const v of index) if (!place.has(v)) place.set(v, place.size);
  const n = place.size;
  const body = {
    positions: new Float32Array(n * 3), colors: new Float32Array(n * 3), parts: new Uint8Array(n), skinIndices: new Uint16Array(n * 4), skinWeights: new Float32Array(n * 4),
    indices: Uint32Array.from(index, (v) => place.get(v)!), rest,
  };
  for (const [from, to] of place) {
    body.positions.set(at(raw.positions, from), to * 3);
    body.colors.set(at(raw.colors, from), to * 3);
    body.parts[to] = parts[from];
    weights[from].forEach(([b, w], k) => { body.skinIndices[to * 4 + k] = b; body.skinWeights[to * 4 + k] = w; });
  }
  return { ...body, normals: normalsOf(body.positions, body.indices) };
}

/** The driver's body without his head, in the rest pose of the 16 bones. */
export function seatedBody(f: Taken, plan: SeatedPlan): StreetBody {
  // Corners in one place become one; the bones of the first of them hold it.
  const first = new Map<string, number>();
  const key = (p: V3) => p.map((v) => Math.round(v * 1e5)).join();
  for (let i = 0; i < f.bones.length; i++) { const q = key(at(f.positions, i)); if (!first.has(q)) first.set(q, i); }
  const welded = weld({ positions: f.positions, colors: f.colors, indices: f.index });
  const { joint, frame, longer, mans, rest } = pose16(f);
  const { raw, holds, whole, follows } = newBack(
    welded, Array.from({ length: welded.positions.length / 3 }, (_, i) => f.bones[first.get(key(at(welded.positions, i)))!]),
    mid(f.joints.thigh_L, f.joints.thigh_R), mid(f.joints.upperarm_L, f.joints.upperarm_R), plan.cloth
  );
  const n = raw.positions.length / 3;
  const parts = new Uint8Array(n);
  const onHead = new Uint8Array(n);
  for (const s of [0, 1] as const) roundShoulder(raw, joint[BONE.arm[s]]);
  const spread = softened(holds.map((held) => {
    const list = new Map<number, number>();
    for (const [name, w] of held) for (const [b, share] of takesOver(name)) list.set(b, (list.get(b) ?? 0) + w * share);
    return list;
  }), whole);
  follows.forEach(([v, share], k) => {
    const own = spread[n - follows.length + k];
    const both = new Map([...own].map(([b, w]) => [b, w * (1 - share)]));
    for (const [b, w] of spread[v]) both.set(b, (both.get(b) ?? 0) + w * share);
    spread[n - follows.length + k] = both;
  });
  const weights = spread.map(largest);
  for (let i = 0; i < n; i++) {
    const p = at(raw.positions, i);
    const held = holds[i];
    const own = weights[i];
    // The part: by the bone that holds it, then by its colour.
    const by = [...held].sort((a, b) => b[1] - a[1])[0][0].replace(/_[LR]$/, '');
    const [r, g, b] = at(raw.colors, i);
    const part: BodyPart = by === 'foot' ? 'boots'
      : ['hips', 'root', 'seat', 'thigh', 'knee', 'shin'].includes(by) ? 'lower'
      : (r + g + b) / 3 < plan.cloth ? 'main'
      : Math.min(r, g, b) > plan.shirt ? 'shirt'
      // On the chest the brown between shirt and jacket is where the two colours run into each other.
      : by === 'chest' && r < 1.9 * g ? 'main' : 'skin';
    parts[i] = partId(part);
    // Above the collar: everything of the head, and the throat above the neck's middle.
    const [, up, ahead] = into(frame[BONE.head], plus(p, joint[BONE.head], -1));
    // Beard and shade on the throat are as dark as the jacket; its collar lies behind them.
    onHead[i] = by === 'head' || ((part === 'skin' || ahead > -0.03) && up > -plan.throat && own.some(([b]) => b === BONE.head)) ? 1 : 0;
    // What shows of his own neck below that is under the shirt now: it is buttoned up to the collar (withNeck).
    if (part === 'skin' && ['chest', 'neck', 'head'].includes(by)) { parts[i] = partId('shirt'); raw.colors.set(LINEN, i * 3); }
    // The same place on a street man in this pose: along each bone it is as much further as the bone is longer.
    let there: V3 = [0, 0, 0];
    for (const [b, w] of own) {
      const [x, y, z] = into(frame[b], plus(p, joint[b], -1));
      there = plus(there, plus(mans[b], outOf(frame[b], [x, y * longer[b], z])), w);
    }
    // Undo the pose.
    const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    let v = there;
    for (const [bone, w] of own) {
      for (let c = 0; c < 3; c++) for (let d = 0; d < 3; d++) m[c][d] += w * frame[bone][c][d];
      v = plus(v, plus(mans[bone], outOf(frame[bone], at(rest, bone)), -1), -w);
    }
    raw.positions.set(solve(m as unknown as Frame, v), i * 3);
  }
  return finished({ raw, parts, weights }, (c) => !c.some((v) => onHead[v]), plan.triangles, 99, rest);
}

/**
 * What neither the head nor the body has whole between jaw and jacket: the neck, and round it the stiff collar of 1914. Rings of an ellipse, m
 * from the head joint and half widths; `rises` is how much higher a ring is at the nape than at the throat, `head` how much it goes with the head.
 */
const NECK: Record<string, { part: BodyPart; rings: readonly { y: number; z: number; x: number; deep: number; rises: number; head: number }[] }> = {
  neck: {
    part: 'skin',
    rings: [
      // Up inside the nape: the head's own skin ends there in teeth, and the sky showed between them and the collar when he looked down.
      { y: -0.055, z: -0.003, x: 0.05, deep: 0.055, rises: 0.05, head: 1 },
      { y: -0.1, z: -0.004, x: 0.048, deep: 0.054, rises: 0.03, head: 0.7 },
      { y: -0.12, z: 0.01, x: 0.044, deep: 0.04, rises: 0, head: 0.6 },
    ],
  },
  collar: {
    part: 'shirt',
    rings: [
      { y: -0.108, z: -0.008, x: 0.056, deep: 0.06, rises: 0.045, head: 0.12 },
      { y: -0.104, z: -0.008, x: 0.06, deep: 0.065, rises: 0.045, head: 0.12 },
      { y: -0.168, z: 0.006, x: 0.06, deep: 0.061, rises: 0.045, head: 0.1 },
    ],
  },
};
const NECK_CORNERS = 14;
function withNeck(b: StreetBody): StreetBody {
  const joint = at(b.rest, BONE.head);
  // The colour of the skin low on this head.
  const tone: V3[] = [];
  b.parts.forEach((p, i) => { if (p === partId('skin') && b.positions[i * 3 + 1] < joint[1] - 0.04) tone.push(at(b.colors, i)); });
  const skin = times(tone.reduce((sum, c) => plus(sum, c), [0, 0, 0] as V3), 1 / tone.length);
  const P = [...b.positions], colors = [...b.colors], parts = [...b.parts], bones = [...b.skinIndices], shares = [...b.skinWeights], index = [...b.indices];
  for (const { part, rings } of Object.values(NECK)) {
    const first = P.length / 3;
    rings.forEach((ring, r) => {
      for (let k = 0; k < NECK_CORNERS; k++) {
        const a = (k / NECK_CORNERS) * 2 * Math.PI;
        P.push(...plus(joint, [ring.x * Math.sin(a), ring.y + ring.rises * (1 - Math.cos(a)) / 2, ring.z + ring.deep * Math.cos(a)]));
        colors.push(...(part === 'skin' ? skin : LINEN));
        parts.push(partId(part));
        bones.push(BONE.head, BONE.chest, 0, 0);
        shares.push(ring.head, 1 - ring.head, 0, 0);
        if (r === 0) continue;
        const [up, low, next] = [first + (r - 1) * NECK_CORNERS, first + r * NECK_CORNERS, (k + 1) % NECK_CORNERS];
        index.push(up + k, low + k, low + next, up + k, low + next, up + next);
      }
    });
  }
  const positions = Float32Array.from(P);
  const indices = Uint32Array.from(index);
  return {
    ...b, positions, indices, normals: normalsOf(positions, indices), colors: Float32Array.from(colors), parts: Uint8Array.from(parts),
    skinIndices: Uint16Array.from(bones), skinWeights: Float32Array.from(shares),
  };
}

/** The head of a street man, hat and all, on the neck of the seated body. */
/** The model's hair runs down the neck in points, which stand out as dark specks above the collar: below `ends` it is skin like that next to it. */
function shaveNape(raw: Raw, parts: Uint8Array, ends: number): void {
  const [hair, skin] = [partId('hair'), partId('skin')];
  const y = (i: number) => raw.positions[i * 3 + 1];
  const behind = (i: number) => raw.positions[i * 3 + 2] < 0.02;
  const bare = Array.from(parts.keys()).filter((i) => parts[i] === skin && behind(i) && y(i) < ends + 0.03 && y(i) > ends - 0.05);
  const tone = [0, 1, 2].map((c) => bare.map((i) => raw.colors[i * 3 + c]).sort((a, b) => a - b)[Math.floor(bare.length * 0.6)]);
  for (let i = 0; i < parts.length; i++) {
    if (!behind(i) || y(i) >= ends || (parts[i] !== hair && parts[i] !== skin)) continue;
    // The skin beside the hair took some of its colour too.
    if (parts[i] === hair || raw.colors[i * 3] < tone[0] * 0.75) raw.colors.set(tone, i * 3);
    parts[i] = skin;
  }
}

/** The neck goes down inside the collar: behind, the cut edge of the head is drawn in to `x`, `deep` (half widths, m) between `from` and `to` below the joint. */
const TUCK = { from: -0.022, to: -0.054, x: 0.05, deep: 0.053, z: -0.008 };
function tuckNape(raw: Raw, joint: V3): void {
  const share = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)));
  for (let i = 0; i < raw.positions.length / 3; i++) {
    const [x, y, z] = plus(at(raw.positions, i), joint, -1);
    const out = Math.hypot(x / TUCK.x, (z - TUCK.z) / TUCK.deep);
    const k = share(y, TUCK.from, TUCK.to) * share(z, 0.03, -0.005);
    if (k <= 0 || out <= 1) continue;
    const s = 1 + (1 / out - 1) * k;
    raw.positions.set(plus(joint, [x * s, y, TUCK.z + (z - TUCK.z) * s]), i * 3);
  }
}

export function headOf(source: Raw, street: Plan, plan: HeadPlan, rest: Float32Array): StreetBody {
  const raw = weld(source);
  stand(raw, street.height);
  const parts = partsOf(raw, measure(raw, street.height), street);
  const h = street.height;
  const kept = Array.from(parts, (p, i) => ON_HEAD.includes(BODY_PARTS[p]) && raw.positions[i * 3 + 1] > (raw.positions[i * 3 + 2] < plan.joint[1] * h ? plan.nape : plan.neck) * h && Math.abs(raw.positions[i * 3]) < 0.1 * h);
  const joint = at(rest, BONE.head);
  for (let i = 0; i < parts.length; i++) {
    const [x, y, z] = at(raw.positions, i);
    raw.positions.set(plus(joint, times([x, y - plan.joint[0] * h, z - plan.joint[1] * h], plan.scale)), i * 3);
  }
  shaveNape(raw, parts, joint[1] + plan.hairEnds);
  tuckNape(raw, joint);
  const weights = Array.from(parts, () => [[BONE.head, 1] as const]);
  return withNeck(finished({ raw, parts, weights }, (c) => c.every((v) => kept[v]), plan.triangles, joint[1], rest));
}
