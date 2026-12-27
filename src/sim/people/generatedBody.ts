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
import type { HatFit } from './figure';
import { CLOTH, type ClothId, type Dress, type FaceId, type HatId } from './outfits';
import { simplifySteps } from '../render/meshSimplify';
import type { Steps } from '../render/slices';
import { clamp, lerp, rgb, type FigureMesh, type Rgb } from './shape';

/** What a corner of a generated body belongs to; its number is stored with the model. `asMade` keeps the model's colour. */
export const BODY_PARTS = ['asMade', 'skin', 'hair', 'hat', 'band', 'main', 'lower', 'shirt', 'tie', 'boots'] as const;
export type BodyPart = (typeof BODY_PARTS)[number];
/** The file keeps the number of the part as the fourth number of a colour, divided by this. */
export const PARTS_IN_ALPHA = 16;

/** How the hats of figure.ts sit on the heads of the street models, and the hair that closes the crown the model's own hat hid. */
const GENTLEMAN_HAT: HatFit = {
  size: 1.24, up: -0.07, ahead: -0.043, tilt: 0.13,
  skull: { from: 0.03, to: 0.11, z: -0.047, side: 0.083, front: 0.118 },
  hair: [
    { y: 0.02, z: -0.047, side: 0.078, front: 0.01, back: 0.075 },
    { y: 0.05, z: -0.047, side: 0.088, front: 0.02, back: 0.105 },
    { y: 0.08, z: -0.047, side: 0.086, front: 0.045, back: 0.098 },
    { y: 0.105, z: -0.047, side: 0.083, front: 0.09, back: 0.094 },
    { y: 0.15, z: -0.047, side: 0.065, front: 0.07, back: 0.07 },
  ],
};
const WORKER_HAT: HatFit = {
  size: 1.22, up: -0.056, ahead: -0.03, tilt: 0.12,
  skull: { from: 0.04, to: 0.12, z: -0.033, side: 0.08, front: 0.1 },
  hair: [
    { y: 0.03, z: -0.033, side: 0.07, front: 0.01, back: 0.08 },
    { y: 0.06, z: -0.033, side: 0.084, front: 0.03, back: 0.105 },
    { y: 0.1, z: -0.033, side: 0.092, front: 0.08, back: 0.113 },
    { y: 0.13, z: -0.033, side: 0.086, front: 0.09, back: 0.1 },
    { y: 0.16, z: -0.033, side: 0.065, front: 0.07, back: 0.07 },
  ],
};
const TOWNSWOMAN_HAT: HatFit = {
  size: 1.24, up: -0.052, ahead: 0.03, tilt: 0.08,
  skull: { from: 0.03, to: 0.1, z: 0.027, side: 0.076, front: 0.09 },
  hair: [
    { y: -0.005, z: -0.02, side: 0.05, front: 0, back: 0.045 },
    { y: 0.02, z: -0.012, side: 0.088, front: 0, back: 0.077 },
    { y: 0.05, z: 0, side: 0.107, front: 0.01, back: 0.099 },
    { y: 0.095, z: 0.027, side: 0.102, front: 0.088, back: 0.118 },
    { y: 0.125, z: 0.027, side: 0.085, front: 0.08, back: 0.098 },
    { y: 0.17, z: 0.027, side: 0.065, front: 0.065, back: 0.07 },
  ],
};

/** Every generated street figure is worn in layers: its body below the collar, its head, a hat, and the cloth of each part. */
export interface GeneratedBody {
  /** The model wears these; the other fields of a dress may be anything. */
  wears: Partial<Record<'top' | 'legs' | 'apron', string | null>>;
  /** The build whose girth the model has. */
  build: BuildId;
  /** The cloth of each part, from the dress. */
  cloth: (d: Dress) => Partial<Record<BodyPart, ClothId>>;
}
export interface GeneratedHead {
  sex: 'man' | 'woman';
  /** The faces of outfits.ts that this one is like. It is lent to the others of its sex while no model has theirs. */
  like: readonly FaceId[];
  build: BuildId;
  /** The hat it was made with; for any other the hat of the dress is built (figure.ts) and sits as `fit` says. */
  madeWith: HatId;
  fit: HatFit;
  /** Kept of the head under a built hat: up to here, m over the head joint. The hair of `fit` goes on from there. */
  hairline: number;
  cloth: (d: Dress) => Partial<Record<BodyPart, ClothId>>;
}

/** A new generated figure is a row here, one in GENERATED_HEADS, a spec in tools/assets/specs/ and an entry in assetModels.ts. */
export const GENERATED_BODIES = {
  'street-gentleman-1914': {
    wears: { top: 'sackCoat', legs: 'trousers', apron: null },
    build: 'man',
    cloth: (d) => ({ main: d.cloth, lower: d.lower, tie: tieOf(d) }),
  },
  'street-worker-1914': {
    wears: { top: 'waistcoat', legs: 'trousers', apron: null },
    build: 'man',
    cloth: (d) => ({ main: d.cloth, lower: d.lower, shirt: d.trim }),
  },
  'street-townswoman-1914': {
    wears: { top: 'costume', legs: 'skirt', apron: null },
    build: 'woman',
    cloth: (d) => ({ main: d.cloth, lower: d.cloth }),
  },
} as const satisfies Partial<Record<ModelId, GeneratedBody>>;
export type GeneratedBodyId = keyof typeof GENERATED_BODIES;

/** Workers and farmers have the cloth of their shirt as trim; under a coat their neckcloth is dark. */
const tieOf = (d: Dress): ClothId => (d.trim.startsWith('tie') ? d.trim : 'umber');

export const GENERATED_HEADS = {
  'street-gentleman-1914': {
    sex: 'man', like: ['moustache', 'walrus', 'beard'], build: 'man', madeWith: 'bowler', fit: GENTLEMAN_HAT, hairline: 0.092,
    cloth: (d) => ({ hat: d.hatCloth }),
  },
  'street-worker-1914': {
    sex: 'man', like: ['moustache', 'shaven'], build: 'man', madeWith: 'flatCap', fit: WORKER_HAT, hairline: 0.108,
    cloth: (d) => ({ hat: d.hatCloth }),
  },
  'street-townswoman-1914': {
    sex: 'woman', like: ['woman'], build: 'woman', madeWith: 'wideFelt', fit: TOWNSWOMAN_HAT, hairline: 0.092,
    cloth: (d) => ({ band: d.trim }),
  },
} as const satisfies Partial<Record<ModelId, GeneratedHead>>;
export type GeneratedHeadId = keyof typeof GENERATED_HEADS;

/** Which model gives the body and which the head. */
export interface Layers {
  body: GeneratedBodyId;
  head: GeneratedHeadId;
}
/** The heads already worn in a street group: nobody meets their double. */
export type Company = Set<GeneratedHeadId>;

/** The layers of a dress, or null for whoever stays built: no body has this cut, or every head that fits is taken. `turn` spreads the heads. */
export function generatedFor(d: Dress, turn = 0, company: Company = new Set()): Layers | null {
  const bodies = Object.keys(GENERATED_BODIES) as GeneratedBodyId[];
  const body = bodies.find((id) => Object.entries(GENERATED_BODIES[id].wears).every(([k, v]) => d[k as keyof Dress] === v));
  if (!body || d.face === 'child') return null;
  const sex = d.face === 'woman' ? 'woman' : 'man';
  const heads = (Object.keys(GENERATED_HEADS) as GeneratedHeadId[]).filter((id) => GENERATED_HEADS[id].sex === sex);
  const turned = heads.map((_, i) => heads[(i + turn) % heads.length]);
  const likes = (id: GeneratedHeadId) => (GENERATED_HEADS[id].like as readonly FaceId[]).includes(d.face);
  const head = [...turned.filter(likes), ...turned.filter((id) => !likes(id))].find((id) => !company.has(id));
  if (!head) return null;
  company.add(head);
  return { body, head };
}

/** What belongs to the head: skin, hair and hat that hang on the head's bone by more than half. The cut lies in the collar. */
const HEAD_PARTS = (['skin', 'hair', 'hat', 'band', 'asMade'] as const).map((p) => BODY_PARTS.indexOf(p));
export function headAndBody(m: BodyModel): { head: BodyModel; body: BodyModel } {
  const onHead = m.parts.map((p, i) => {
    let w = 0;
    for (let k = 0; k < 4; k++) if (m.skinIndices[i * 4 + k] === BONE.head) w += m.skinWeights[i * 4 + k];
    return w > 0.5 && HEAD_PARTS.includes(p) ? 1 : 0;
  });
  const isHead = (c: readonly number[]) => c.every((v) => onHead[v]);
  return { head: only(m, isHead), body: only(m, (c) => !isHead(c)) };
}

/** For each corner, how many of the wanted triangles hang together with it. */
function pieceSizes(m: BodyModel, wanted: (corners: readonly number[]) => boolean): (v: number) => number {
  const joinedTo = Array.from(m.parts, (_, i) => i);
  const root = (v: number): number => {
    while (joinedTo[v] !== v) v = joinedTo[v] = joinedTo[joinedTo[v]];
    return v;
  };
  const firsts: number[] = [];
  for (let t = 0; t < m.indices.length; t += 3) {
    const c = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
    if (!wanted(c)) continue;
    firsts.push(c[0]);
    joinedTo[root(c[1])] = root(c[0]);
    joinedTo[root(c[2])] = root(c[0]);
  }
  const size = new Map<number, number>();
  for (const v of firsts) size.set(root(v), (size.get(root(v)) ?? 0) + 1);
  return (v) => size.get(root(v)) ?? 0;
}
/** Triangles. Fewer that hang on nothing are a strand that the hat had held; fewer of the hat's colour are not hat but an eye. */
const PIECE = 12;
/** A head without the hat it was made with: every triangle that touches it goes, or its edge stays as black rags. */
export function bareheaded(m: BodyModel, { hairline, fit }: Pick<GeneratedHead, 'hairline' | 'fit'>): BodyModel {
  const inHat = (v: number) => m.parts[v] === BODY_PARTS.indexOf('hat') || m.parts[v] === BODY_PARTS.indexOf('band');
  const hatPiece = pieceSizes(m, (c) => c.every(inHat));
  const top = m.rest[BONE.head * 3 + 1] + hairline;
  const bare = only(m, (c) => c.every((v) => hatPiece(v) < PIECE && m.positions[v * 3 + 1] <= top));
  const piece = pieceSizes(bare, () => true);
  const head = only(bare, ([v]) => piece(v) >= PIECE);
  // The hat had pushed the hair out behind into a ledge: it goes back to the hair that is built on.
  const rings = fit.hair ?? [];
  const [, y0, z0] = [0, 1, 2].map((c) => m.rest[BONE.head * 3 + c]);
  for (let v = 0; v < head.parts.length; v++) {
    const over = rings.findIndex((r) => r.y > head.positions[v * 3 + 1] - y0);
    if (over < 1) continue;
    const [a, b] = [rings[over - 1], rings[over]];
    const up = (head.positions[v * 3 + 1] - y0 - a.y) / (b.y - a.y);
    const [middle, side, back] = [z0 + lerp(a.z, b.z, up), lerp(a.side, b.side, up), lerp(a.back, b.back, up)];
    const [x, z] = [head.positions[v * 3], head.positions[v * 3 + 2] - middle];
    const out = Math.hypot(x / side, z / back);
    if (z >= 0 || out <= 1) continue;
    head.positions[v * 3] = x / out;
    head.positions[v * 3 + 2] = middle + z / out;
  }
  return head;
}

/** Some of the triangles, with the corners they need and no others. */
export function only(m: BodyModel, keep: (corners: readonly number[]) => boolean): BodyModel {
  const place = new Map<number, number>();
  const indices: number[] = [];
  for (let t = 0; t < m.indices.length; t += 3) {
    const c = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
    if (keep(c)) for (const v of c) indices.push(place.get(v) ?? (place.set(v, place.size), place.size - 1));
  }
  const kept = [...place.keys()];
  const pick = <T extends Float32Array | Uint16Array | Uint8Array>(from: T, size: number): T => {
    const out = new (from.constructor as new (n: number) => T)(kept.length * size);
    kept.forEach((v, k) => { for (let c = 0; c < size; c++) out[k * size + c] = from[v * size + c]; });
    return out;
  };
  return {
    positions: pick(m.positions, 3), normals: pick(m.normals, 3), colors: pick(m.colors, 3), parts: pick(m.parts, 1),
    skinIndices: pick(m.skinIndices, 4), skinWeights: pick(m.skinWeights, 4), indices: Uint32Array.from(indices), rest: m.rest,
  };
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

/** A layer as this person: their joints, girth and colours. Corners keep their numbers, so every list of triangles still fits. */
export function fitted(m: BodyModel, row: Pick<GeneratedBody, 'build' | 'cloth'>, d: Dress): Omit<FigureMesh, 'indices'> {
  const cloth = Object.entries(row.cloth(d)).map(([part, c]) => [part, rgb(CLOTH[c])]);
  const colors = inColours(m, { skin: rgb(d.skin), hair: rgb(d.hair), ...Object.fromEntries(cloth) });
  const positions = onJoints(m, row.build, d.build);
  const carries = d.prop === 'none' ? null : d.prop === 'cane' ? 1 : 0;
  if (row !== SEATED_BODY) for (const side of [0, 1] as const) bendFingers(positions, m, d.build, side, side === carries ? FINGERS.closed : FINGERS.atRest);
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
