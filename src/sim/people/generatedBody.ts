/**
 * Street people (C-141, P-30): bodies that were generated as models instead of built from rings (tools/assets/streetBodies/). Plain numbers,
 * no three.js; streetPerson.ts loads and shows them.
 *
 *   dress (outfits.ts) -> generatedFor(): is there a body that wears this? -> fitted(): on this person's own joints, in this person's
 *   colours -> the same bones, walk and gestures as everybody else
 *
 * The dress stays the truth: a generated body is a second way to draw it, never another person.
 */
import type { ModelId } from '../assetModels';
import { BONE, BONE_COUNT, BUILDS, jointsOf, type BuildId } from './builds';
import { CLOTH, type ClothId, type Dress } from './outfits';
import { simplifySteps } from '../render/meshSimplify';
import type { Steps } from '../render/slices';
import { clamp, lerp, rgb, type FigureMesh, type Rgb } from './shape';

/** What a corner of a generated body belongs to; its number is stored with the model. `asMade` keeps the model's colour. */
export const BODY_PARTS = ['asMade', 'skin', 'hair', 'hat', 'band', 'main', 'lower', 'shirt', 'tie', 'boots'] as const;
export type BodyPart = (typeof BODY_PARTS)[number];
/** The file keeps the number of the part as the fourth number of a colour, divided by this. */
export const PARTS_IN_ALPHA = 16;

export interface GeneratedBody {
  /** The model wears these; the other fields of a dress may be anything. */
  wears: Partial<Record<'style' | 'top' | 'hat' | 'apron', string | null>>;
  /** The build whose girth the model has. */
  build: BuildId;
  /** The cloth of each part, from the dress. */
  cloth: (d: Dress) => Partial<Record<BodyPart, ClothId>>;
}

/** A new generated body is a row here, a spec in tools/assets/specs/ and an entry in assetModels.ts. */
export const GENERATED_BODIES = {
  'street-gentleman-1914': {
    wears: { style: 'gentleman', top: 'sackCoat', hat: 'bowler' },
    build: 'man',
    cloth: (d) => ({ main: d.cloth, lower: d.lower, hat: d.hatCloth, tie: d.trim }),
  },
  'street-worker-1914': {
    wears: { style: 'worker', top: 'waistcoat', hat: 'flatCap', apron: null },
    build: 'man',
    cloth: (d) => ({ main: d.cloth, lower: d.lower, hat: d.hatCloth, shirt: d.trim }),
  },
  'street-townswoman-1914': {
    wears: { style: 'lady', top: 'costume', apron: null },
    build: 'woman',
    cloth: (d) => ({ main: d.cloth, lower: d.cloth, band: d.trim }),
  },
} as const satisfies Partial<Record<ModelId, GeneratedBody>>;
export type GeneratedBodyId = keyof typeof GENERATED_BODIES;

export function generatedFor(d: Dress): GeneratedBodyId | null {
  const ids = Object.keys(GENERATED_BODIES) as GeneratedBodyId[];
  return ids.find((id) => Object.entries(GENERATED_BODIES[id].wears).every(([k, v]) => d[k as keyof Dress] === v)) ?? null;
}

/**
 * The man who sits (tools/assets/seatedBodies/, C-206): one body, a head on its neck. Unlike the street bodies he is asked for by a row of
 * RIDERS (riding.ts) and not found by his dress. His hands were made closed.
 */
export const SEATED_MODEL = 'seated-man-1914' satisfies ModelId;
export const SEATED_BODY: GeneratedBody = {
  wears: {},
  build: 'man',
  // A suit: which of it is jacket and which trousers the file does not say below the waist.
  cloth: (d) => ({ main: d.cloth, lower: d.cloth, hat: d.hatCloth }),
};
export interface SeatedLook {
  head: 'gentleman' | 'worker';
  /** The hat the head was made with (a bowler, a cap), or the one of his dress from figure.ts. */
  hat: 'asMade' | 'dress';
}
/** How a hat of figure.ts sits on his heads, which were not built there. */
export const SEATED_HAT = {
  size: 1.17, up: -0.08, ahead: 0,
  /** The head's own hair goes above this, m over the head joint; the hair here goes on from it. */
  hairline: 0.045,
  hair: [
    { y: 0.02, z: -0.01, side: 0.086, front: 0.05, back: 0.1 },
    { y: 0.06, z: -0.01, side: 0.088, front: 0.07, back: 0.104 },
    { y: 0.1, z: -0.01, side: 0.07, front: 0.06, back: 0.08 },
  ],
} as const;
/** Middle of a bow tie on him, m, standing at rest. */
export const SEATED_THROAT = [0, 1.411, 0.078] as const;

/** One body from several with the same bones: the seated man and his head. */
export function joinedModel(models: readonly BodyModel[]): BodyModel {
  const all = <T extends Float32Array | Uint16Array | Uint8Array>(of: (m: BodyModel) => T): T => {
    const lists = models.map(of);
    const out = new (lists[0].constructor as new (n: number) => T)(lists.reduce((n, l) => n + l.length, 0));
    let at = 0;
    for (const l of lists) { out.set(l, at); at += l.length; }
    return out;
  };
  let first = 0;
  const indices: number[] = [];
  for (const m of models) { for (const i of m.indices) indices.push(i + first); first += m.parts.length; }
  return {
    positions: all((m) => m.positions), normals: all((m) => m.normals), colors: all((m) => m.colors), parts: all((m) => m.parts),
    skinIndices: all((m) => m.skinIndices), skinWeights: all((m) => m.skinWeights), indices: Uint32Array.from(indices), rest: models[0].rest,
  };
}
/** The model without the triangles of some parts, and without what reaches higher than `above`, m over the head joint, in rags once the hat is off. */
export function without(m: BodyModel, parts: readonly BodyPart[], above = Infinity): BodyModel {
  const gone = parts.map((p) => BODY_PARTS.indexOf(p));
  const top = m.rest[BONE.head * 3 + 1] + above;
  const high = (v: number) => m.positions[v * 3 + 1] > top;
  const kept: number[] = [];
  for (let t = 0; t < m.indices.length; t += 3) {
    const c = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
    if (!c.every((v) => gone.includes(m.parts[v])) && !c.some(high)) kept.push(...c);
  }
  return { ...m, indices: Uint32Array.from(kept) };
}

/** A model as its file has it: corners, bones and the part of each corner. */
export interface BodyModel extends Omit<FigureMesh, 'indices'> {
  parts: Uint8Array;
  indices: Uint32Array;
  /** Where the model's bones are, x y z each. */
  rest: ArrayLike<number>;
}

/** The ends of the piece that hangs on each bone, for its length: from the bone to this one. */
const TO_BONE: Partial<Record<number, number>> = {
  [BONE.pelvis]: BONE.chest, [BONE.chest]: BONE.head,
  ...Object.fromEntries([0, 1].flatMap((s) => [
    [BONE.arm[s], BONE.elbow[s]], [BONE.elbow[s], BONE.hand[s]], [BONE.leg[s], BONE.knee[s]], [BONE.knee[s], BONE.ankle[s]],
  ])),
};

/** The model on the joints of another build: each piece is stretched along its bone and widened, and the joints blend as they do in a walk. */
function onJoints(m: BodyModel, own: BuildId, build: BuildId): Float32Array {
  const to = jointsOf(BUILDS[build]).rest;
  const from = m.rest;
  const [a, b] = [BUILDS[own], BUILDS[build]];
  const scale = new Float32Array(BONE_COUNT * 3).fill(1);
  const y = (r: ArrayLike<number>, bone: number) => r[bone * 3 + 1];
  for (let bone = 0; bone < BONE_COUNT; bone++) {
    const end = TO_BONE[bone];
    const limb = b.limb / a.limb;
    let [wide, tall, deep] = [limb, limb, limb];
    if (bone === BONE.head) wide = tall = deep = b.head / a.head;
    if (bone === BONE.chest) [wide, deep] = [b.shoulder / a.shoulder, (b.depth + b.belly * 0.3) / (a.depth + a.belly * 0.3)];
    if (bone === BONE.body || bone === BONE.pelvis) [wide, deep] = [b.hip / a.hip, (b.depth + b.belly * 0.3) / (a.depth + a.belly * 0.3)];
    if (end !== undefined) tall = (y(to, end) - y(to, bone)) / (y(from, end) - y(from, bone));
    // A boot reaches from the ankle to the ground.
    if (bone === BONE.ankle[0] || bone === BONE.ankle[1]) tall = y(to, bone) / y(from, bone);
    scale.set([wide, tall, deep], bone * 3);
  }
  const n = m.positions.length / 3;
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) {
      const w = m.skinWeights[i * 4 + k];
      const bone = m.skinIndices[i * 4 + k];
      if (w > 0) for (let c = 0; c < 3; c++) {
        positions[i * 3 + c] += w * (to[bone * 3 + c] + scale[bone * 3 + c] * (m.positions[i * 3 + c] - from[bone * 3 + c]));
      }
    }
  }
  return positions;
}

/** Lighter and darker places of a cloth keep their share of its new colour, within these limits, so a black skirt's noise does not show on a grey one. */
const SHADE: readonly [number, number] = [0.55, 1.5];

function inColours(m: Pick<BodyModel, 'colors' | 'parts'>, want: Partial<Record<BodyPart, Rgb>>): Float32Array {
  const out = Float32Array.from(m.colors);
  BODY_PARTS.forEach((part, id) => {
    const colour = want[part];
    if (!colour) return;
    const own: number[] = [];
    m.parts.forEach((p, i) => p === id && own.push(i));
    const ratios = (of: (i: number) => number) => {
      const mean = own.reduce((sum, i) => sum + of(i), 0) / own.length;
      return own.map((i) => clamp(of(i) / mean, ...SHADE));
    };
    // Skin has lips and cheeks of their own colour; a cloth only has lighter and darker places.
    const bright = part === 'skin' ? null : ratios((i) => m.colors[i * 3] + m.colors[i * 3 + 1] + m.colors[i * 3 + 2]);
    for (let c = 0; c < 3; c++) {
      let shade = bright ?? ratios((i) => m.colors[i * 3 + c]);
      // What the limits cut off must not make the whole cloth lighter or darker than the dress says.
      for (let round = 0; round < 4; round++) {
        const even = shade.reduce((sum, v) => sum + v, 0) / own.length;
        shade = shade.map((v) => Math.min(1 / colour[c], v / even));
      }
      own.forEach((i, k) => (out[i * 3 + c] = colour[c] * shade[k]));
    }
  });
  return out;
}

/** How far the fingers are bent, radians: at rest, and round the handle of what the hand carries. */
const FINGERS = { atRest: 0.5, closed: 2.4 };
/** Knuckles and fingertips below the wrist, as shares of the height. */
const KNUCKLES = 0.046;
const FINGER = 0.05;

/** Bends the fingers of a hanging hand towards the thigh, as an arc that begins at the knuckles. The file has them straight. */
function bendFingers(positions: Float32Array, m: BodyModel, build: BuildId, side: 0 | 1, bend: number): void {
  const { height } = BUILDS[build];
  const { rest } = jointsOf(BUILDS[build]);
  const bone = BONE.hand[side];
  const inward = side === 0 ? 1 : -1;
  const [handX, knuckleY, length] = [rest[bone * 3], rest[bone * 3 + 1] - KNUCKLES * height, FINGER * height];
  for (let i = 0; i < positions.length / 3; i++) {
    const down = knuckleY - positions[i * 3 + 1];
    if (down <= 0) continue;
    let hand = 0;
    for (let k = 0; k < 4; k++) if (m.skinIndices[i * 4 + k] === bone) hand += m.skinWeights[i * 4 + k];
    if (hand < 0.5) continue;
    const turned = bend * Math.min(1, down / length);
    const [sin, cos] = [Math.sin(turned), Math.cos(turned)];
    const past = Math.max(0, down - length);
    const across = positions[i * 3] - handX;
    positions[i * 3] = handX + inward * ((1 - cos) * (length / bend) + past * sin) + across * cos;
    positions[i * 3 + 1] = knuckleY - sin * (length / bend) - past * cos + inward * across * sin;
  }
}

/** The model as this person: their joints, girth and colours. Corners keep their numbers, so every list of triangles still fits. */
export function fitted(m: BodyModel, id: GeneratedBodyId | typeof SEATED_MODEL, d: Dress): Omit<FigureMesh, 'indices'> {
  const row: GeneratedBody = id === SEATED_MODEL ? SEATED_BODY : GENERATED_BODIES[id];
  const cloth = Object.entries(row.cloth(d)).map(([part, c]) => [part, rgb(CLOTH[c])]);
  const colors = inColours(m, { skin: rgb(d.skin), hair: rgb(d.hair), ...Object.fromEntries(cloth) });
  const positions = onJoints(m, row.build, d.build);
  const carries = d.prop === 'none' ? null : d.prop === 'cane' ? 1 : 0;
  if (id !== SEATED_MODEL) for (const side of [0, 1] as const) bendFingers(positions, m, d.build, side, side === carries ? FINGERS.closed : FINGERS.atRest);
  return { positions, normals: normalsOf(positions, m.indices), colors, skinIndices: m.skinIndices, skinWeights: m.skinWeights };
}

/** Reckoned this much larger, the head (a fourteenth of the body) keeps about half of the triangles, and with them the face. */
const HEAD_ZOOM = 2.6;
/** A full step of colour counts as this much movement of the surface, m: collars, brows and moustaches keep their edges. */
const COLOUR_METRES = 0.11;

/**
 * What the cloths count as while triangles are joined: middle tones, all apart. A model in black hides folds and hems that show as soon
 * as somebody wears it in tan.
 */
const RECKONED_AS: Partial<Record<BodyPart, Rgb>> = {
  hat: rgb(0x6b5f50), band: rgb(0xc9bda4), main: rgb(0xa08a64), lower: rgb(0x6f7d8c), shirt: rgb(0xe2dccd), tie: rgb(0x7a2a2e), boots: rgb(0x2a221d),
};

/** Fewer triangles on the same corners, one list for each error allowed (m, rising), in small steps (render/slices.ts). */
export function* lighterSteps(m: Pick<BodyModel, 'positions' | 'colors' | 'parts' | 'indices'>, headY: number, errorsM: readonly number[]): Steps<Uint32Array[]> {
  const positions = m.positions.slice();
  const [from, over] = [headY - 0.035, 0.05];
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1] - from;
    if (y <= 0) continue;
    const zoom = lerp(1, HEAD_ZOOM, clamp(y / over, 0, 1));
    positions[i] *= zoom;
    positions[i + 1] = from + y * zoom;
    positions[i + 2] *= zoom;
  }
  return yield* simplifySteps({ positions, index: m.indices, colours: inColours(m, RECKONED_AS).map(Math.sqrt), colourMetres: COLOUR_METRES }, errorsM);
}

/** Which corner of a lighter version stands for each corner of the model: the nearest one of the same part that faces the same way (a skirt has an inside). */
export interface Lighter {
  indices: Uint16Array;
  /** Numbers of the corners that stay. */
  kept: Uint16Array;
  /** For each corner of the model, a place in `kept`. */
  standsFor: Uint16Array;
}

export function* lighterOf(m: Pick<BodyModel, 'positions' | 'normals' | 'parts'>, indices: Uint32Array): Steps<Lighter> {
  const place = new Map<number, number>();
  for (const v of indices) if (!place.has(v)) place.set(v, place.size);
  const kept = Uint16Array.from(place.keys());
  const n = m.parts.length;
  const standsFor = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    if (i % 50 === 0) yield;
    let best = Infinity;
    kept.forEach((v, k) => {
      const far = (m.positions[i * 3] - m.positions[v * 3]) ** 2 + (m.positions[i * 3 + 1] - m.positions[v * 3 + 1]) ** 2 + (m.positions[i * 3 + 2] - m.positions[v * 3 + 2]) ** 2
        + (m.parts[i] === m.parts[v] ? 0 : 1)
        + 0.02 * (1 - m.normals[i * 3] * m.normals[v * 3] - m.normals[i * 3 + 1] * m.normals[v * 3 + 1] - m.normals[i * 3 + 2] * m.normals[v * 3 + 2]);
      if (far < best) { best = far; standsFor[i] = k; }
    });
  }
  return { indices: Uint16Array.from(indices, (v) => place.get(v)!), kept, standsFor };
}

/** Smooth normals, each triangle counted by its area. */
export function normalsOf(p: ArrayLike<number>, index: ArrayLike<number>): Float32Array {
  const n = new Float32Array(p.length);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const [ux, uy, uz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
    const [vx, vy, vz] = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    for (const i of [a, b, c]) {
      n[i] += uy * vz - uz * vy;
      n[i + 1] += uz * vx - ux * vz;
      n[i + 2] += ux * vy - uy * vx;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    for (let k = 0; k < 3; k++) n[i + k] /= l;
  }
  return n;
}

/**
 * A figure with fewer corners. Each takes the mean colour of the place it stands for, and its light from the triangles that are left: a
 * corner that lay in a fold or on a hem would darken the whole skirt.
 */
export function lightened(f: Omit<FigureMesh, 'indices'>, l: Lighter): FigureMesh {
  const n = l.kept.length;
  const pick = <T extends Float32Array | Uint16Array>(from: T, size: number): T => {
    const out = new (from.constructor as new (length: number) => T)(n * size);
    l.kept.forEach((v, k) => { for (let c = 0; c < size; c++) out[k * size + c] = from[v * size + c]; });
    return out;
  };
  const mean = (from: Float32Array): Float32Array => {
    const out = new Float32Array(n * 3);
    l.standsFor.forEach((k, i) => { for (let c = 0; c < 3; c++) out[k * 3 + c] += from[i * 3 + c]; });
    return out;
  };
  const many = new Uint16Array(n);
  l.standsFor.forEach((k) => many[k]++);
  const positions = pick(f.positions, 3);
  return {
    positions, normals: normalsOf(positions, l.indices), colors: mean(f.colors).map((v, i) => v / many[Math.floor(i / 3)]),
    skinIndices: pick(f.skinIndices, 4), skinWeights: pick(f.skinWeights, 4), indices: l.indices,
  };
}
