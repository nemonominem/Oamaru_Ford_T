// The fronts of Harbour Street and Tyne Street as measured on photographs (C-196): plain data, no three.js.
// All places are shares of the width of the front: u from its left end as one stands before it, v up from the ground. A front keeps
// its proportions whatever its width in the game. The record of each measure, with the pictures it was read from, is
// tools/measure/<record>.json; a part and its mark there have the same name, and tests/frontMeasures.test.mjs holds them together.
// What stands out was read from below and is set right for the camera's place (`proud` in the record, tools/measure/settle.py).
// How far a thing stands out (`out`, m) cannot be read on a flat picture: those are guesses by the shadows.
import type { OpeningKind } from './openings';

/** Left, foot, right, top. */
export type Box = readonly [u0: number, v0: number, u1: number, v1: number];

export interface OpeningPart {
  is: 'opening';
  kind: OpeningKind;
  box: Box;
  /** Height of the head's arch: half the width for a half round, less for a flat arch, none for a level head. */
  rise?: number;
  storey?: number;
}
/** What is carved, drawn in render/storeLetters.ts. */
export type Motif = 'capital' | 'cartouche' | 'fan' | 'drops' | 'leaf' | 'pits' | 'worm';
export type ProfileName = keyof typeof import('./render/mouldings').PROFILES;
export type OrnamentShape = keyof typeof import('./render/ornaments').ORNAMENTS;
export type StonePart =
  /** A moulding with a real outline (render/mouldings.ts), level from u0 to u1. `breaks`: from, to, how much further out it stands there, m. `turned`:
   *  at its ends it goes round the corner to the wall, its overhang past the box, else it is cut off at the neighbour. */
  | { is: 'moulding'; box: Box; profile: ProfileName; out: number; breaks?: readonly (readonly [u0: number, u1: number, more: number])[]; turned?: true; /** How far the pier it goes round stands out, m: `out` counts from the wall all the same. */ on?: number; shadow?: true }
  /** The same round an arch: `box` is its outer edge from the spring up, `ring` its width. */
  | { is: 'arch moulding'; box: Box; profile: ProfileName; ring: number; out: number; base?: number }
  /** Separate wedge stones round an arch whose middle lies at the foot of the box: at each joint its angle over the level, inner and outer radius. Left and right alike. */
  | { is: 'wedges'; box: Box; joints: readonly (readonly [deg: number, inner: number, outer: number])[]; out: number; face: 'worm' | 'plain'; margin: number }
  /** The key stone: `foot` is its width at the bottom as a share of the box's, `base` where its back lies. */
  | { is: 'key'; box: Box; foot: number; out: number; face: 'worm' | 'plain'; margin?: number }
  /** One squared stone with a smooth margin round its face, or a plain slab. */
  | { is: 'stone'; box: Box; out: number; face: 'worm' | 'plain'; margin: number }
  /** A sunk or raised panel in a plain face: only its moulded frame is drawn. */
  | { is: 'frame'; box: Box; rim: number; from: number; out: number }
  /** The wall's face brought forward, but for the arches cut out of it: middle, spring and radius of each. */
  | { is: 'forward wall'; box: Box; out: number; arches: readonly (readonly [u: number, v: number, r: number])[] }
  /** A gas lantern on an iron bracket (streetLamp.ts, WALL_LANTERN): `box` is the glass and its roof, seen from the front. */
  | { is: 'lantern'; box: Box; from: number }
  /** A thing modelled once (render/ornaments.ts) and stretched to the box. `from`: where its back lies, m before the wall; `deep`: how far it stands out from there; `turn`: degrees against the clock. */
  | { is: 'ornament'; shape: OrnamentShape; box: Box; from?: number; deep?: number; turn?: number }
  /** A moulding along the front, or from u0 to u1; `cornice` steps out in two lifts and may rest on `blocks`. */
  | { is: 'course' | 'cornice'; box: Box; out: number; blocks?: number }
  /** `flat` with foot and cap, `blocks` cut by channels, `rough` with a picked face. */
  | { is: 'pier'; box: Box; style: 'flat' | 'blocks'; out: number; /** Height of a carved leaf capital; without it the cap is plain. */ capital?: number }
  /** Rough-faced stones round an opening: `box` is their outer edge, `inner` the opening's; `jambs` a side, and three over the arch. */
  | { is: 'rough stones'; box: Box; inner: Box; jambs: readonly (readonly [v0: number, v1: number])[]; out: number }
  /** Carving in low relief: a picture on the stone, like the raised letters. */
  | { is: 'carving'; box: Box; motif: Motif; out?: number }
  /** A plain block or slab: below the wall's top it stands on the wall's face, above it on the wall. */
  | { is: 'block'; box: Box; out?: number }
  /** Foot, turned balusters and coping, both as high as M.baluster says unless they are measured. */
  | { is: 'balustrade'; box: Box; n: number; foot?: number; coping?: number; /** Radius of a belly, share of a baluster's height; left out: 0.18. */ belly?: number }
  /** The moulded ring over an opening; `box` is its outer edge from the spring up. */
  | { is: 'arch'; box: Box; ring: number; out: number; rose?: true; key?: true }
  /** A round pediment: straight to `spring`, then an arc to the top, with a rim. */
  | { is: 'round'; box: Box; spring: number; rim: number; out?: number }
  /** A moulding that runs level, over an arch as wide as twice `half`, and level again; `shoulder` is its underside where it is level. `body`: on a
   *  wall of that outline, else a frame on the wall, with sides down to the foot. */
  | { is: 'hood'; box: Box; shoulder: number; half: number; rim: number; out: number; body?: true }
  | { is: 'triangle'; box: Box; rim: number; out: number }
  /** A parapet's own outline, from left to right, closed along its foot. */
  | { is: 'outline'; points: readonly (readonly [u: number, v: number])[]; foot: number }
  /** `ball` is a low dome on a coping, `globe` a round stone on a short neck. */
  | { is: 'urn' | 'ball' | 'globe'; box: Box }
  | { is: 'leaf'; box: Box; out?: number }
  /** Falls away from the middle of the front. */
  | { is: 'scroll'; box: Box; side: 1 | -1 }
  /** Raised in the stone or painted on it. `bow`: how much higher the middle stands than the ends, as a share of the box. */
  | { is: 'letters'; box: Box; text: string; style: 'raised' | 'painted'; bow?: number; out?: number };
export type FrontPart = OpeningPart | StonePart;

export interface MeasuredFront {
  record: string;
  /** Height of each floor, then the top of the wall, where the cornice begins. */
  levels: readonly number[];
  /** Courses with sunk joints, cut through by the openings. `ends`: how wide the heavy blocks at both ends are. */
  bands?: { to: number; ends?: number };
  parts: Readonly<Record<string, FrontPart>>;
  /** How deep doors and windows lie behind the wall's face, a share like all places, and the holes cut for them: `arch` is the round head's
   *  edge left, right and top over the level part. Without it the openings lie in the wall's face. */
  reveal?: number;
  voids?: Readonly<Record<string, { box: Box; arch?: readonly [u0: number, u1: number, top: number] }>>;
  /** The measure is of one bay; a wide front has several side by side. */
  bay?: true;
  /** Parts of a front that no picture shows as it was in 1914. */
  assumed?: string;
}

const opening = (kind: OpeningKind, storey: number, u0: number, v0: number, u1: number, v1: number, rise?: number): OpeningPart => ({ is: 'opening', kind, box: [u0, v0, u1, v1], rise, storey });
/** Openings of one size, by their middles, all with half-round heads (`round`) or level ones. */
function openings(name: string, kind: OpeningKind, storey: number, middles: readonly number[], width: number, v0: number, v1: number, round = false): Record<string, OpeningPart> {
  return Object.fromEntries(middles.map((m, i) => [`${name} ${i + 1}`, opening(kind, storey, m - width / 2, v0, m + width / 2, v1, round ? width / 2 : undefined)]));
}
const piers = (style: 'flat' | 'blocks', out: number, v0: number, v1: number, from: readonly (readonly [number, number])[], name = 'pier', capital?: number): Record<string, StonePart> =>
  Object.fromEntries(from.map(([u0, u1], i) => [`${name} ${i + 1}`, { is: 'pier', style, out, box: [u0, v0, u1, v1], capital }]));
const carvings = (name: string, motif: Motif, middles: readonly number[], width: number, v0: number, v1: number, out: number): Record<string, StonePart> =>
  Object.fromEntries(middles.map((m, i) => [`${name} ${i + 1}`, { is: 'carving', motif, box: [m - width / 2, v0, m + width / 2, v1], out }]));
const balustrades = (from: readonly (readonly [u0: number, u1: number, n: number])[], v0: number, v1: number, foot?: number, coping?: number, belly?: number): Record<string, StonePart> =>
  Object.fromEntries(from.map(([u0, u1, n], i) => [`balustrade ${i + 1}`, { is: 'balustrade', box: [u0, v0, u1, v1], n, foot, coping, belly }]));
const course = (v0: number, v1: number, out: number, u0 = 0, u1 = 1): StonePart => ({ is: 'course', box: [u0, v0, u1, v1], out });
const cornice = (v0: number, v1: number, out: number, blocks?: number): StonePart => ({ is: 'cornice', box: [0, v0, 1, v1], out, blocks });
const block = (u0: number, v0: number, u1: number, v1: number, out?: number): StonePart => ({ is: 'block', box: [u0, v0, u1, v1], out });
const letters = (style: 'raised' | 'painted', text: string, box: Box, more: { bow?: number; out?: number } = {}): StonePart => ({ is: 'letters', style, text, box, ...more });
/** One thing at several places: middles along the front, width, foot and top. */
const each = (name: string, is: 'urn' | 'leaf' | 'ball' | 'globe', middles: readonly number[], width: number, v0: number, v1: number): Record<string, StonePart> =>
  Object.fromEntries(middles.map((m, i) => [`${name} ${i + 1}`, { is, box: [m - width / 2, v0, m + width / 2, v1] }]));
const arches = (name: string, middles: readonly number[], width: number, v0: number, v1: number, ring: number, out: number, more: { rose?: true; key?: true } = {}): Record<string, StonePart> =>
  Object.fromEntries(middles.map((m, i) => [`${name} ${i + 1}`, { is: 'arch', box: [m - width / 2, v0, m + width / 2, v1], ring, out, ...more }]));

/** The two gables of greystone are twins but for a hand's breadth. */
const gable = (record: string, w1: Box, w2: Box, door: Box, doorRise: number, stones: Box, eaves: number, name: string, assumed?: string): MeasuredFront => ({
  record, levels: [0, eaves], assumed,
  parts: {
    'window 1': { is: 'opening', kind: 'tall sash', box: w1, storey: 0 }, 'window 2': { is: 'opening', kind: 'tall sash', box: w2, storey: 0 },
    door: { is: 'opening', kind: 'arched cart door', box: door, rise: doorRise, storey: 0 },
    'arch stones': { is: 'arch', box: stones, ring: stones[3] - door[3], out: 0.05 },
    'letters arch': letters('painted', name, [stones[0] + 0.02, stones[1] + 0.002, stones[2] - 0.02, stones[3]], { bow: 0.66, out: 0.1 }),
  },
});

/** The carved top of one end of the National Mortgage store, gone today, read off the photograph of about 1882 (REF-037): three blocks and a leaf. */
const tablet = (side: string, u: number): Record<string, StonePart> => ({
  [`${side} top`]: block(u, 0.554, u + 0.2, 0.575, 0.04), [`${side} outer block`]: block(u, 0.575, u + 0.035, 0.605, 0.06), [`${side} inner block`]: block(u + 0.165, 0.575, u + 0.2, 0.605, 0.06),
  [`${side} tablet`]: block(u + 0.045, 0.575, u + 0.155, 0.62, 0.1), [`${side} tablet cap`]: block(u + 0.035, 0.62, u + 0.165, 0.632, 0.2), [`${side} tablet head`]: block(u + 0.06, 0.632, u + 0.14, 0.645, 0.1),
  [`${side} leaf`]: { is: 'leaf', box: [u + 0.065, 0.645, u + 0.135, 0.702] },
});
const LOAN = (text: string): MeasuredFront => ({
  record: 'loan-mercantile', levels: [0, 0.32, 0.69, 0.907], bay: true, bands: { to: 0.335 },
  assumed: "the painted names: of the old lettering only 'WOOL' can still be read on the wall",
  parts: {
    'window 1': opening('round sash', 0, 0.183, 0.075, 0.263, 0.235, 0.04), 'window 2': opening('round sash', 0, 0.737, 0.075, 0.817, 0.235, 0.04),
    'cart door': opening('arched cart door', 0, 0.415, 0, 0.585, 0.28, 0.085),
    'left window first floor': opening('round sash', 1, 0.167, 0.405, 0.263, 0.547, 0.048), 'right window first floor': opening('round sash', 1, 0.737, 0.405, 0.833, 0.547, 0.048),
    'loading door first floor': opening('arched loading door', 1, 0.442, 0.335, 0.56, 0.548, 0.059),
    'left window second floor': opening('round sash', 2, 0.167, 0.695, 0.263, 0.835, 0.048), 'right window second floor': opening('round sash', 2, 0.737, 0.695, 0.833, 0.835, 0.048),
    'loading door second floor': opening('arched loading door', 2, 0.442, 0.695, 0.56, 0.855, 0.059),
    'cornice 1 left': course(0.382, 0.397, 0.2, 0, 0.415), 'cornice 1 right': course(0.382, 0.397, 0.2, 0.585, 1), 'cornice 2': cornice(0.628, 0.664, 0.3), cornice: cornice(0.907, 0.924, 0.55, 14), 'blocking course': block(0, 0.924, 1, 0.987, 0.45),
    ...piers('flat', 0.14, 0, 0.907, [[0, 0.025], [0.975, 1]]),
    ...arches('hood first floor', [0.215, 0.785], 0.12, 0.498, 0.562, 0.018, 0.16, { key: true }), ...arches('hood second floor', [0.215, 0.785], 0.12, 0.787, 0.85, 0.018, 0.16, { key: true }),
    'rough stones first floor': { is: 'rough stones', box: [0.41, 0.405, 0.597, 0.58], inner: [0.442, 0.335, 0.56, 0.548], jambs: [[0.41, 0.432], [0.45, 0.47], [0.492, 0.52]], out: 0.12 },
    'rough stones second floor': { is: 'rough stones', box: [0.41, 0.7, 0.597, 0.887], inner: [0.442, 0.695, 0.56, 0.855], jambs: [[0.71, 0.732], [0.752, 0.775], [0.798, 0.823]], out: 0.12 },
    'console 1': block(0.408, 0.345, 0.432, 0.4, 0.22), 'console 2': block(0.57, 0.345, 0.594, 0.4, 0.22),
    letters: letters('painted', text, [0.08, 0.588, 0.92, 0.628]),
  },
});

/** The Harbour Board Office, measured close up on six pictures (tools/measure/harbour-board.json). Its three bays are alike. */
const HARBOUR_BOARD: MeasuredFront = (() => {
  const bays = [0.2225, 0.5, 0.7775];
  const per = (parts: (c: number, i: number) => Record<string, FrontPart>): Record<string, FrontPart> => Object.assign({}, ...bays.map((c, i) => parts(c, i + 1)));
  const round = (c: number, half: number, v0: number, v1: number): Box => [c - half, v0, c + half, v1];
  const worm = (box: Box): StonePart => ({ is: 'stone', box, out: 0.16, face: 'worm', margin: 0.0055 });
  /** Seven courses of stones in each pier, a moulded block over them. */
  const pier = (n: number, u0: number, u1: number): Record<string, FrontPart> => ({
    ...Object.fromEntries(Array.from({ length: 7 }, (_, k) => [`pier ${n} stone ${k + 1}`, worm([u0, 0.044 + k * 0.048, u1, 0.088 + k * 0.048])])),
    [`pier ${n} foot`]: { is: 'moulding', profile: 'plinth', box: [u0, 0, u1, 0.042], out: 0.21, on: 0.16, turned: true },
    [`pier ${n} core`]: block(u0 + 0.002, 0.04, u1 - 0.002, 0.434, 0.12),
    [`pier ${n} neck`]: { is: 'moulding', profile: 'neck', box: [u0, 0.379, u1, 0.39], out: 0.19, on: 0.155, turned: true },
    [`pier ${n} head`]: block(u0, 0.39, u1, 0.434, 0.16),
  });
  const upperPier = (n: number, u0: number, u1: number, wide: number): Record<string, FrontPart> => ({
    [`upper pier ${n}`]: { is: 'stone', box: [u0, 0.752, u1, 1.0995], out: 0.11, face: 'plain', margin: 0 },
    [`upper pier ${n} foot`]: { is: 'moulding', profile: 'base', box: [u0, 0.715, u1, 0.767], out: 0.18, on: 0.11, turned: true },
    [`upper pier ${n} neck`]: { is: 'moulding', profile: 'neck', box: [u0, 1.087, u1, 1.094], out: 0.145, on: 0.11, turned: true },
    [`capital ${n}`]: { is: 'ornament', shape: 'capital', box: [(u0 + u1) / 2 - wide / 2, 1.0965, (u0 + u1) / 2 + wide / 2, 1.158], deep: 0.32 },
  });
  const [mid1, mid2] = [0.36125, 0.63875];
  const over: readonly (readonly [number, number, number])[] = [[0, 0.093, 0.1], [mid1 - 0.034, mid1 + 0.034, 0.1], [mid2 - 0.034, mid2 + 0.034, 0.1], [0.907, 1, 0.1]];
  const wider = (by: number) => over.map(([a, b, more]) => [Math.max(0, a - by), Math.min(1, b + by), more] as const);
  const bracket = (n: string, c: number, from: number): Record<string, FrontPart> => ({ [`bracket ${n}`]: { is: 'ornament', shape: 'console', box: [c - 0.0145, 1.18, c + 0.0145, 1.238], from, deep: 0.3 } });
  return {
    record: 'harbour-board', levels: [0, 0.715, 1.221], reveal: 0.033,
    assumed: 'the painted name on the panel, which is bare today; no year on the right-hand pedestal, which today bears that of the repair; the lantern (one hung in the same street about 1882)',
    voids: {
      ...Object.fromEntries(bays.map((c, i) => [`doorway ${i + 1}`, { box: [c - 0.1165, 0, c + 0.1165, 0.434] as Box, arch: [c - 0.0805, c + 0.0805, 0.539] as const }])),
      ...Object.fromEntries(bays.map((c, i) => [`upper recess ${i + 1}`, { box: [c - 0.079, 0.722, c + 0.079, 1.0215] as Box, arch: [c - 0.079, c + 0.079, 1.1005] as const }])),
    },
    parts: {
      'door 1': opening('arched doorway', 0, bays[0] - 0.0675, 0, bays[0] + 0.0675, 0.531, 0.0675), 'window 1': opening('plate sash', 0, 0.4325, 0.17, 0.5675, 0.531, 0.0675), 'door 2': opening('arched doorway', 0, bays[2] - 0.0675, 0, bays[2] + 0.0675, 0.531, 0.0675),
      ...openings('upper window', 'plate sash', 1, bays, 0.138, 0.727, 1.09, true),
      ...pier(1, 0.004, 0.104), ...pier(2, mid1 - 0.0235, mid1 + 0.0235), ...pier(3, mid2 - 0.0235, mid2 + 0.0235), ...pier(4, 0.896, 0.996),
      ...per((c, i) => Object.fromEntries([-1, 1].flatMap((s) => {
        const [u, n] = [c + s * 0.0935, i * 2 - (s < 0 ? 1 : 0)];
        return [
          [`column ${n}`, { is: 'ornament', shape: 'column', box: [u - 0.0185, 0.136, u + 0.0185, 0.379], from: -0.16, deep: 0.26 }],
          [`column ${n} block`, block(u - 0.0245, 0, u + 0.0205, 0.136, 0.1)],
          [`column ${n} beam`, block(u - 0.021, 0.379, u + 0.021, 0.434, 0.07)],
        ] as [string, FrontPart][];
      }))),
      'window breast': block(0.4195, 0, 0.5805, 0.165, -0.06),
      ...Object.fromEntries(([[0, 0.142, 0, 0.108], [0.303, 0.4195, 0.333, 0.3895], [0.5805, 0.697, 0.6105, 0.667], [0.858, 1, 0.892, 1]] as const).map(([a, b, c, d], k): [string, FrontPart] => [`impost ${k + 1}`, { is: 'moulding', profile: 'impost', box: [a, 0.433, b, 0.4545], out: 0.17, on: 0.07, breaks: [[c, d, 0.1]], turned: true, shadow: true }])),
      ...per((c, i) => ({ [`transom ${i}`]: block(c - 0.0805, 0.444, c + 0.0805, 0.453, -0.16) })),
      ...Object.assign({}, ...[bays[0], bays[2]].map((c, k) => ({ [`door ${k + 1} panel`]: block(c - 0.0675, 0.381, c + 0.0675, 0.444, -0.2) }))),
      'forward wall': { is: 'forward wall', box: [0.004, 0.4545, 0.996, 0.628], out: 0.13, arches: bays.map((c) => [c, 0.4545, 0.1225] as const) },
      ...per((c, i) => ({
        [`arch stones ${i}`]: { is: 'wedges', box: round(c, 0.15, 0.4545, 0.628), joints: [[20, 0.123, 0.149], [36, 0.123, 0.1505], [53, 0.123, 0.1555], [70, 0.123, 0.162], [87, 0.123, 0.172]], out: 0.16, face: 'worm', margin: 0.005 },
        [`key ${i}`]: { is: 'key', box: round(c, 0.0235, 0.566, 0.628), foot: 0.7, out: 0.24, face: 'worm', margin: 0.005 },
        [`crest ${i}`]: { is: 'ornament', shape: 'crest', box: round(c, 0.0185, 0.6445, 0.667), from: 0.13, deep: 0.1 },
        [`upper arch ${i}`]: { is: 'arch moulding', profile: 'archivolt', box: round(c, 0.111, 1.0215, 1.1325), ring: 0.032, out: 0.13 },
        [`upper key ${i}`]: { is: 'key', box: round(c, 0.0245, 1.0925, 1.148), foot: 0.6, out: 0.2, face: 'plain' },
        [`upper key ${i} cap`]: { is: 'moulding', profile: 'cap', box: round(c, 0.0245, 1.146, 1.156), out: 0.26, on: 0.2, turned: true },
        ...Object.fromEntries([-1, 1].flatMap((s) => {
          const [a, b] = s < 0 ? [c - 0.111, c - 0.079] : [c + 0.079, c + 0.111];
          return [[`strip ${i}${s < 0 ? 'a' : 'b'}`, block(a, 0.715, b, 1.0, 0.05)], [`strip ${i}${s < 0 ? 'a' : 'b'} cap`, { is: 'moulding', profile: 'cap', box: [a, 0.9985, b, 1.0215], out: 0.12, on: 0.05, turned: true }]] as [string, FrontPart][];
        })),
      })),
      ...Object.fromEntries([0.4585, 0.5005, 0.543, 0.5855].flatMap((v, k) => [[`end blocks 1 stone ${k + 1}`, worm([0.004, v, k ? 0.0795 : 0.1, v + 0.037])], [`end blocks 2 stone ${k + 1}`, worm([k ? 0.9205 : 0.9, v, 0.996, v + 0.037])]])),
      'springer 1': worm([mid1 - 0.0225, 0.4585, mid1 + 0.0225, 0.4945]), 'springer 2': worm([mid2 - 0.0225, 0.4585, mid2 + 0.0225, 0.4945]),
      architrave: { is: 'moulding', profile: 'architrave', box: [0, 0.6265, 1, 0.6435], out: 0.2, breaks: bays.map((c) => [c - 0.0235, c + 0.0235, 0.07] as const), turned: true },
      frieze: block(0.002, 0.6435, 0.998, 0.67, 0.12),
      'string course': { is: 'moulding', profile: 'cornice', box: [0, 0.669, 1, 0.713], out: 0.4, turned: true, shadow: true },
      ...upperPier(1, 0, 0.0825, 0.103), ...upperPier(2, mid1 - 0.023, mid1 + 0.023, 0.072), ...upperPier(3, mid2 - 0.023, mid2 + 0.023, 0.072), ...upperPier(4, 0.9175, 1, 0.103),
      'pier panel 1': { is: 'frame', box: [0.021, 0.784, 0.0615, 1.074], rim: 0.006, from: 0.11, out: 0.03 }, 'pier panel 2': { is: 'frame', box: [0.9385, 0.784, 0.979, 1.074], rim: 0.006, from: 0.11, out: 0.03 },
      'upper architrave': { is: 'moulding', profile: 'architrave', box: [0, 1.156, 1, 1.18], out: 0.1, breaks: over, turned: true },
      'upper frieze': { is: 'moulding', profile: 'plain', box: [0, 1.18, 1, 1.24], out: 0.03, breaks: over, turned: true },
      ...bracket('1', 0.0185, 0.13), ...bracket('2', 0.0745, 0.13), ...per((c, i) => Object.assign({}, ...[-0.0705, 0, 0.0705].map((off, k) => bracket(`${i}${'abc'[k]}`, c + off, 0.03)))),
      ...bracket('3', mid1, 0.13), ...bracket('4', mid2, 0.13), ...bracket('5', 0.9255, 0.13), ...bracket('6', 0.9815, 0.13),
      cornice: { is: 'moulding', profile: 'crown', box: [0, 1.232, 1, 1.276], out: 0.42, breaks: wider(0.012), turned: true, shadow: true },
      'balustrade foot 1': block(0.09, 1.276, 0.325, 1.32, 0.02), 'balustrade foot 2': block(0.675, 1.276, 0.91, 1.32, 0.02),
      ...Object.fromEntries([0.105, 0.69].flatMap((from, k) => Array.from({ length: 6 }, (_, i): [string, FrontPart] => { const u = from + (i + 0.5) * 0.0342; return [`baluster ${k + 1}.${i + 1}`, { is: 'ornament', shape: 'baluster', box: [u - 0.0135, 1.32, u + 0.0135, 1.4], from: -0.2, deep: 0.194 }]; }))),
      'balustrade 1': { is: 'moulding', profile: 'cap', box: [0.09, 1.4, 0.325, 1.425], out: 0.07 }, 'balustrade 2': { is: 'moulding', profile: 'cap', box: [0.675, 1.4, 0.91, 1.425], out: 0.07 },
      ...Object.assign({}, ...[0, 0.91].map((u, k) => ({
        [`end pedestal ${k + 1}`]: block(u, 1.276, u + 0.09, 1.44, 0.08), [`pedestal foot ${k + 1}`]: { is: 'moulding', profile: 'plinth', box: [u, 1.276, u + 0.09, 1.345], out: 0.13 },
        [`pedestal panel ${k + 1}`]: { is: 'frame', box: [u + 0.0175, 1.357, u + 0.0725, 1.408], rim: 0.004, from: 0.08, out: 0.02 },
        [`pedestal cap ${k + 1}`]: { is: 'moulding', profile: 'cap', box: [u, 1.425, u + 0.09, 1.442], out: 0.14, on: 0.08, turned: true },
        [`pedestal head ${k + 1}`]: { is: 'round', box: [u - 0.005, 1.44, u + 0.095, 1.494], spring: 1.445, rim: 0.012, out: 0.1 },
        [`pedestal rim ${k + 1}`]: { is: 'arch moulding', profile: 'rim', box: [u - 0.005, 1.445, u + 0.095, 1.494], ring: 0.016, out: 0.06, base: 0.1 },
        [`leaf ${k + 1}`]: { is: 'ornament', shape: 'finial', box: [u + 0.0125, 1.488, u + 0.0775, 1.553], from: 0, deep: 0.14 },
      }))),
      year: letters('raised', '18', [0.028, 1.383, 0.062, 1.405], { out: 0.095 }), 'year 2': letters('raised', '76', [0.028, 1.359, 0.062, 1.381], { out: 0.095 }),
      attic: block(0.33, 1.276, 0.67, 1.45, 0), 'attic foot': { is: 'moulding', profile: 'plinth', box: [0.325, 1.276, 0.675, 1.33], out: 0.1 },
      'attic pier 1': block(0.325, 1.33, 0.387, 1.424, 0.07), 'attic pier 2': block(0.613, 1.33, 0.675, 1.424, 0.07),
      'attic panel': { is: 'frame', box: [0.394, 1.327, 0.606, 1.412], rim: 0.006, from: 0, out: 0.05 },
      'attic cap': { is: 'moulding', profile: 'cap', box: [0.32, 1.416, 0.68, 1.434], out: 0.08, breaks: [[0.32, 0.392, 0.08], [0.608, 0.68, 0.08]], turned: true },
      pediment: { is: 'round', box: [0.325, 1.434, 0.675, 1.57], spring: 1.436, rim: 0.012, out: 0.04 },
      'pediment rim': { is: 'arch moulding', profile: 'rim', box: [0.325, 1.436, 0.675, 1.57], ring: 0.032, out: 0.2 },
      finial: { is: 'ornament', shape: 'finial', box: [0.46, 1.565, 0.54, 1.66], from: 0.02, deep: 0.18 },
      'crocket 1': { is: 'ornament', shape: 'crocket', box: [0.408, 1.543, 0.458, 1.573], from: 0.02, deep: 0.12, turn: 24 }, 'crocket 2': { is: 'ornament', shape: 'crocket', box: [0.542, 1.543, 0.592, 1.573], from: 0.02, deep: 0.12, turn: 156 },
      cartouche: { is: 'ornament', shape: 'cartouche', box: [0.375, 1.433, 0.625, 1.53], deep: 0.16 },
      lantern: { is: 'lantern', box: [0.8645, 0.617, 0.9535, 0.735], from: 0.13 },
      letters: letters('painted', 'HARBOUR BOARD', [0.41, 1.345, 0.59, 1.392], { out: 0.02 }),
    },
  };
})();

export const MEASURED: Readonly<Record<string, MeasuredFront>> = {
  'loan-mercantile-1': LOAN('N.Z. LOAN & MERCANTILE AGENCY'),
  'loan-mercantile-2': LOAN('WOOL AND GRAIN WAREHOUSES'),
  'farmers-coop': {
    record: 'farmers-coop', levels: [0, 0.288],
    parts: {
      ...openings('window', 'tall sash', 0, [0.105, 0.195, 0.285], 0.057, 0.067, 0.213),
      'window 4': opening('tall sash', 0, 0.6795, 0.067, 0.7365, 0.213), 'window 5': opening('tall sash', 0, 0.8635, 0.067, 0.9205, 0.213),
      door: opening('narrow doorway', 0, 0.7715, 0, 0.8285, 0.213), 'cart door': opening('doorway', 0, 0.395, 0, 0.59, 0.24),
      ...piers('blocks', 0.18, 0, 0.288, [[0, 0.06], [0.33, 0.395], [0.59, 0.655], [0.94, 1]]),
      cornice: cornice(0.288, 0.312, 0.4), parapet: block(0, 0.312, 1, 0.371), 'end block 1': block(0, 0.371, 0.06, 0.39, 0.06), 'end block 2': block(0.94, 0.371, 1, 0.39, 0.06),
      pediment: { is: 'round', box: [0.325, 0.312, 0.66, 0.527], spring: 0.4, rim: 0.02 },
      'letters arch': letters('raised', 'GRAIN & SEED MERCHANTS', [0.412, 0.345, 0.583, 0.42], { bow: 0.76, out: 0.05 }),
      'letters 2': letters('raised', 'STORE', [0.457, 0.352, 0.537, 0.367], { out: 0.05 }),
    },
  },
  'meek-1': {
    record: 'meek-1', levels: [0, 0.3], bands: { to: 0.3, ends: 0.04 },
    assumed: "the name on the pediment: 'Anderson & Co., Flour and Grain Merchants' in raised letters about 1882, J. & T. Meek's store by 1911",
    parts: {
      ...openings('window', 'arched window', 0, [0.095, 0.335, 0.648, 0.889], 0.066, 0.062, 0.215, true),
      ...openings('door', 'arched doorway', 0, [0.218, 0.766], 0.066, 0, 0.215, true),
      'cart door': opening('arched cart door', 0, 0.4245, 0, 0.5595, 0.25, 0.0675),
      cornice: cornice(0.3, 0.315, 0.42),
      ...balustrades([[0.03, 0.148, 7], [0.171, 0.2995, 7], [0.6875, 0.815, 7], [0.838, 0.97, 7]], 0.315, 0.382, 0.027, 0.011, 0.22),
      'middle block 1': block(0.148, 0.315, 0.171, 0.382, 0.02), 'middle block 2': block(0.815, 0.315, 0.838, 0.382, 0.02), 'end block 1': block(0, 0.315, 0.03, 0.385, 0.06), 'end block 2': block(0.97, 0.315, 1, 0.385, 0.06),
      pediment: { is: 'hood', box: [0.292, 0.315, 0.694, 0.456], shoulder: 0.393, half: 0.13, rim: 0.018, out: 0.3, body: true },
      'pediment pier 1': block(0.2995, 0.315, 0.3375, 0.393, 0.1), 'pediment pier 2': block(0.6495, 0.315, 0.6875, 0.393, 0.1),
      ...carvings('drops', 'drops', [0.3185, 0.6685], 0.028, 0.335, 0.385, 0.115),
      panel: { is: 'hood', box: [0.345, 0.341, 0.641, 0.42], shoulder: 0.367, half: 0.123, rim: 0.008, out: 0.07 },
      'urn foot 1': block(0.302, 0.411, 0.333, 0.427, 0.06), 'urn foot 2': block(0.653, 0.411, 0.684, 0.427, 0.06), ...each('urn', 'urn', [0.3175, 0.6685], 0.0255, 0.427, 0.47),
      ...each('end urn', 'urn', [0.0128, 0.9872], 0.0255, 0.384, 0.427), scroll: { is: 'scroll', box: [0.6875, 0.382, 0.735, 0.404], side: 1 }, 'scroll 2': { is: 'scroll', box: [0.251, 0.382, 0.2995, 0.404], side: -1 },
      'letters 1': letters('raised', 'J. & T. MEEK', [0.407, 0.374, 0.579, 0.41], { bow: 0.4, out: 0.05 }), 'letters 2': letters('raised', 'GRAIN MERCHANTS', [0.36, 0.346, 0.626, 0.366], { out: 0.05 }),
    },
  },
  'national-mortgage-store': {
    record: 'national-mortgage-store', levels: [0, 0.291, 0.542], bands: { to: 0.285 },
    assumed: 'the painted name; the wall is bare on every picture',
    parts: {
      door: opening('arched doorway', 0, 0.064, 0, 0.136, 0.215, 0.036), 'cart door': opening('arched cart door', 0, 0.383, 0, 0.585, 0.228, 0.043),
      'window 1': opening('arched window', 0, 0.226, 0.06, 0.298, 0.215, 0.036), 'window 2': opening('arched window', 0, 0.6865, 0.06, 0.7585, 0.215, 0.036), 'window 3': opening('arched window', 0, 0.8615, 0.06, 0.9335, 0.215, 0.036),
      ...openings('upper window', 'round sash', 1, [0.1, 0.255, 0.3705, 0.486, 0.6015, 0.717, 0.898], 0.062, 0.333, 0.495, true),
      ...arches('upper arch', [0.1, 0.255, 0.3705, 0.486, 0.6015, 0.717, 0.898], 0.098, 0.46, 0.512, 0.016, 0.12, { key: true }),
      ...piers('flat', 0.12, 0.3, 0.535, [[0.005, 0.035], [0.165, 0.195], [0.805, 0.835], [0.965, 0.995]], 'pier', 0.04),
      'string course': course(0.283, 0.295, 0.22), cornice: cornice(0.542, 0.554, 0.5, 26), parapet: block(0.2, 0.554, 0.8, 0.575, 0.04),
      ...tablet('left', 0), ...tablet('right', 0.8),
      letters: letters('painted', 'NATIONAL MORTGAGE & AGENCY CO.', [0.215, 0.297, 0.785, 0.32]),
    },
  },
  'darling-1': {
    record: 'darling-1', levels: [0, 0.292],
    parts: {
      ...openings('window', 'round sash', 0, [0.113, 0.277, 0.7155, 0.8795], 0.06, 0.066, 0.207, true), ...openings('door', 'arched doorway', 0, [0.195, 0.7975], 0.06, 0, 0.207, true),
      'cart door': opening('arched cart door', 0, 0.415, 0, 0.583, 0.255, 0.084), ...arches('arch', [0.113, 0.195, 0.277, 0.7155, 0.7975, 0.8795], 0.095, 0.172, 0.2235, 0.016, 0.12, { key: true }),
      'cart arch': { is: 'arch', box: [0.397, 0.171, 0.601, 0.273], ring: 0.018, out: 0.12, key: true },
      ...piers('blocks', 0.18, 0, 0.292, [[0, 0.053], [0.337, 0.392], [0.595, 0.65], [0.945, 1]]),
      cornice: cornice(0.292, 0.309, 0.42), 'balustrade 1': { is: 'balustrade', box: [0, 0.309, 0.337, 0.367], n: 10 }, 'balustrade 2': { is: 'balustrade', box: [0.65, 0.309, 1, 0.367], n: 10 },
      attic: block(0.337, 0.309, 0.65, 0.452), 'attic foot': block(0.337, 0.362, 0.65, 0.369, 0.12), 'attic cap': block(0.33, 0.445, 0.657, 0.455, 0.16),
      'attic pier': block(0.337, 0.369, 0.392, 0.477, 0.08), 'attic pier top': block(0.597, 0.369, 0.65, 0.477, 0.08),
      scroll: { is: 'scroll', box: [0.65, 0.367, 0.76, 0.408], side: 1 }, 'scroll 2': { is: 'scroll', box: [0.227, 0.367, 0.337, 0.408], side: -1 },
      'letters 1': letters('raised', 'J. & T. MEEK.', [0.4, 0.378, 0.59, 0.402]), 'letters 2': letters('raised', 'MILLERS & GRAIN MERCHANTS.', [0.395, 0.326, 0.592, 0.34]),
    },
  },
  'darling-3': gable('darling-3', [0.13, 0.127, 0.235, 0.34], [0.755, 0.127, 0.86, 0.34], [0.375, 0, 0.615, 0.447], 0.052, [0.33, 0.395, 0.665, 0.492], 0.415, 'DARLING & McDOWELL', 'the name on the arch stones, after the other gable'),
  'lane-emulsion': gable('lane-emulsion', [0.145, 0.15, 0.245, 0.358], [0.755, 0.15, 0.858, 0.358], [0.375, 0, 0.625, 0.46], 0.052, [0.335, 0.42, 0.66, 0.505], 0.42, "LANE'S EMULSION", 'that the name on the arch stones was there in 1914: Lane had the store from 1907'),
  'harbour-board': HARBOUR_BOARD,
  craig: {
    record: 'craig', levels: [0, 0.388], assumed: 'the painted name on the raised parapet',
    parts: {
      'window 1': opening('paired arch', 0, 0.128, 0.09, 0.172, 0.29, 0.022), 'window 2': opening('paired arch', 0, 0.208, 0.09, 0.252, 0.29, 0.022),
      'window 3': opening('paired arch', 0, 0.746, 0.09, 0.79, 0.29, 0.022), 'window 4': opening('paired arch', 0, 0.826, 0.09, 0.87, 0.29, 0.022),
      'cart door': opening('arched cart door', 0, 0.4025, 0, 0.5825, 0.325, 0.09),
      ...arches('arch', [0.19, 0.808], 0.205, 0.27, 0.365, 0.024, 0.16, { rose: true, key: true }), 'cart arch': { is: 'arch', box: [0.362, 0.245, 0.623, 0.37], ring: 0.034, out: 0.18, key: true },
      ...piers('blocks', 0.18, 0, 0.388, [[0.025, 0.075], [0.305, 0.36], [0.625, 0.685], [0.925, 0.975]]),
      'sill course 1': course(0.078, 0.09, 0.12, 0.1, 0.28), 'sill course 2': course(0.078, 0.09, 0.12, 0.715, 0.9), cornice: cornice(0.388, 0.4, 0.16),
      parapet: { is: 'outline', foot: 0.4, points: [[0, 0.442], [0.12, 0.442], [0.12, 0.468], [0.205, 0.468], [0.205, 0.507], [0.8, 0.507], [0.8, 0.468], [0.885, 0.468], [0.885, 0.442], [1, 0.442]] },
      letters: letters('painted', 'J. CRAIG & CO.', [0.34, 0.45, 0.665, 0.492]),
    },
  },
  townsend: {
    record: 'townsend', levels: [0, 0.3, 0.55], assumed: 'the painted name between the floors',
    parts: {
      'window 1': opening('tall sash', 0, 0.024, 0.068, 0.12, 0.205), 'window 2': opening('tall sash', 0, 0.338, 0.068, 0.418, 0.205), 'window 3': opening('tall sash', 0, 0.665, 0.068, 0.745, 0.205), 'window 4': opening('tall sash', 0, 0.855, 0.068, 0.935, 0.205),
      'cart door': opening('doorway', 0, 0.165, 0, 0.285, 0.205), door: opening('narrow doorway', 0, 0.535, 0, 0.605, 0.205),
      ...openings('upper window', 'tall sash', 1, [0.155, 0.374, 0.594, 0.812], 0.074, 0.335, 0.488),
      'string course': course(0.275, 0.3, 0.12), 'frieze line': course(0.513, 0.518, 0.05), cornice: cornice(0.55, 0.571, 0.32),
      parapet: { is: 'outline', foot: 0.571, points: [[0, 0.598], [0.045, 0.598], [0.075, 0.605], [0.1, 0.628], [0.125, 0.634], [0.145, 0.655], [0.84, 0.655], [0.865, 0.634], [0.89, 0.628], [0.915, 0.605], [0.945, 0.598], [1, 0.598]] },
      letters: letters('painted', 'F. H. TOWNSEND, COAL & PRODUCE', [0.2, 0.226, 0.8, 0.262]),
    },
  },
  familton: {
    record: 'familton', levels: [0, 0.357], assumed: 'the painted name on the frieze; that the middle arch was blank already',
    parts: {
      'window 1': opening('round sash', 0, 0.093, 0.09, 0.17, 0.28, 0.025), 'window 2': opening('round sash', 0, 0.228, 0.09, 0.305, 0.28, 0.025), 'cart door': opening('doorway', 0, 0.65, 0, 0.89, 0.305),
      ...arches('arch', [0.1315, 0.2665], 0.118, 0.255, 0.305, 0.018, 0.12), 'blank arch': { is: 'arch', box: [0.395, 0.255, 0.555, 0.305], ring: 0.016, out: 0.12 },
      'impost 1': course(0.23, 0.25, 0.14, 0.065, 0.093), 'impost 2': course(0.23, 0.25, 0.14, 0.17, 0.228), 'impost 3': course(0.23, 0.25, 0.14, 0.305, 0.345), 'impost 4': course(0.23, 0.25, 0.14, 0.395, 0.415), 'impost 5': course(0.23, 0.25, 0.14, 0.535, 0.565),
      ...piers('blocks', 0.18, 0, 0.357, [[0.025, 0.075], [0.345, 0.395], [0.565, 0.61], [0.89, 0.935]]),
      'sill course': course(0.078, 0.09, 0.14, 0.08, 0.34), cornice: cornice(0.357, 0.381, 0.26), parapet: block(0, 0.381, 1, 0.42), 'parapet block 1': block(0.025, 0.42, 0.075, 0.428, 0.05), 'parapet block 2': block(0.345, 0.42, 0.395, 0.428, 0.05), 'parapet block 3': block(0.565, 0.42, 0.61, 0.428, 0.05),
      'letters 1': letters('painted', "FAMILTON'S", [0.095, 0.318, 0.325, 0.35]), 'letters 2': letters('painted', 'AUCTION', [0.405, 0.318, 0.555, 0.35]), 'letters 3': letters('painted', 'ROOMS', [0.68, 0.318, 0.82, 0.35]),
    },
  },
  exchange: {
    record: 'exchange', levels: [0, 0.31, 0.539],
    parts: {
      ...openings('window', 'tall sash', 0, [0.126, 0.312, 0.684, 0.875], 0.07, 0.075, 0.232), door: opening('narrow doorway', 0, 0.46, 0, 0.535, 0.232), ...openings('upper window', 'tall sash', 1, [0.127, 0.313, 0.497, 0.685, 0.877], 0.07, 0.333, 0.462),
      ...piers('flat', 0.12, 0, 0.3, [[0, 0.033], [0.187, 0.22], [0.387, 0.42], [0.57, 0.603], [0.765, 0.798], [0.962, 0.995]]), ...piers('flat', 0.12, 0.325, 0.539, [[0, 0.033], [0.187, 0.22], [0.387, 0.42], [0.57, 0.603], [0.765, 0.798], [0.962, 0.995]], 'upper pier'),
      'string course': course(0.299, 0.321, 0.2), cornice: cornice(0.539, 0.551, 0.32), 'balustrade 1': { is: 'balustrade', box: [0, 0.551, 0.387, 0.638], n: 16 }, 'balustrade 2': { is: 'balustrade', box: [0.603, 0.551, 1, 0.638], n: 16 },
      ...Object.fromEntries([[0, 0.033], [0.187, 0.22], [0.765, 0.798], [0.962, 0.995]].map(([a, b], i) => [`parapet pier ${i + 1}`, block(a, 0.551, b, 0.655, 0.06)])),
      attic: block(0.387, 0.551, 0.603, 0.705), 'attic pier 1': block(0.387, 0.551, 0.42, 0.717, 0.08), 'attic pier 2': block(0.57, 0.551, 0.603, 0.717, 0.08),
      scroll: { is: 'scroll', box: [0.603, 0.638, 0.755, 0.68], side: 1 }, 'scroll 2': { is: 'scroll', box: [0.235, 0.638, 0.387, 0.68], side: -1 },
      'letters 1': letters('raised', 'EXCHANGE', [0.45, 0.612, 0.542, 0.65], { bow: 0.45 }), 'letters 2': letters('raised', 'CHAMBERS', [0.443, 0.589, 0.551, 0.607]),
    },
  },
  dalgety: {
    record: 'dalgety', levels: [0, 0.298],
    parts: {
      ...openings('window', 'tall sash', 0, [0.102, 0.239, 0.5445, 0.722, 0.908], 0.07, 0.07, 0.225), door: opening('narrow doorway', 0, 0.342, 0, 0.416, 0.225),
      ...piers('flat', 0.12, 0, 0.298, [[0.01, 0.043], [0.155, 0.187], [0.295, 0.325], [0.442, 0.474], [0.625, 0.655], [0.812, 0.842], [0.965, 0.997]]),
      cornice: cornice(0.298, 0.314, 0.26), parapet: block(0, 0.314, 1, 0.386), coping: block(0, 0.386, 1, 0.394, 0.1), pediment: { is: 'triangle', box: [0.285, 0.298, 0.48, 0.38], rim: 0.012, out: 0.34 },
      ...Object.fromEntries([[0.01, 0.043], [0.155, 0.187], [0.625, 0.655], [0.812, 0.842]].map(([a, b], i) => [`parapet pier ${i + 1}`, block(a, 0.314, b, 0.4, 0.07)])),
      ...each('ball', 'ball', [0.105, 0.24, 0.54, 0.725, 0.905], 0.028, 0.394, 0.402), 'carved top': { is: 'outline', foot: 0.39, points: [[0.3, 0.4], [0.33, 0.412], [0.355, 0.426], [0.365, 0.434], [0.4, 0.434], [0.41, 0.426], [0.43, 0.412], [0.46, 0.4]] },
      'letters 1': letters('raised', 'NATIONAL', [0.055, 0.337, 0.15, 0.357]), 'letters 2': letters('raised', 'MORTGAGE', [0.195, 0.337, 0.287, 0.357]), 'letters 3': letters('raised', 'AND AGENCY CO', [0.475, 0.337, 0.612, 0.357]),
      'letters 4': letters('raised', 'OF NEW ZEALAND', [0.66, 0.337, 0.805, 0.357]), 'letters 5': letters('raised', 'LIMITED', [0.87, 0.337, 0.945, 0.357]),
    },
  },
  'oamaru-mail': {
    record: 'oamaru-mail', levels: [0, 0.55, 0.929], assumed: "the newspaper's painted name; the second line under 'Union' cannot be read and is left out",
    parts: {
      ...openings('window', 'paired arch', 0, [0.145, 0.225, 0.775, 0.855], 0.044, 0.105, 0.315, true), door: opening('arched cart door', 0, 0.385, 0, 0.615, 0.372, 0.1),
      ...openings('upper window', 'paired arch', 1, [0.145, 0.225, 0.46, 0.54, 0.775, 0.855], 0.044, 0.59, 0.75, true),
      ...arches('arch', [0.185, 0.815], 0.214, 0.3, 0.41, 0.026, 0.16, { key: true }), 'cart arch': { is: 'arch', box: [0.36, 0.272, 0.64, 0.4], ring: 0.025, out: 0.18, key: true },
      ...arches('upper arch', [0.185, 0.5, 0.815], 0.214, 0.755, 0.86, 0.026, 0.14, { key: true }),
      ...piers('blocks', 0.18, 0, 0.455, [[0.012, 0.08], [0.298, 0.365], [0.635, 0.702], [0.92, 0.988]]), ...piers('flat', 0.14, 0.6, 0.92, [[0.012, 0.07], [0.3, 0.36], [0.64, 0.7], [0.93, 0.988]], 'upper pier', 0.09),
      ...carvings('upper fan', 'fan', [0.185, 0.5, 0.815], 0.15, 0.757, 0.83, 0.03), ...carvings('fan', 'fan', [0.185, 0.815], 0.15, 0.304, 0.38, 0.03),
      'string course': cornice(0.499, 0.534, 0.36), 'sill course': course(0.578, 0.59, 0.12), cornice: cornice(0.929, 0.972, 0.55, 20),
      'balustrade 1': { is: 'balustrade', box: [0, 0.972, 0.3, 1.075], n: 9 }, 'balustrade 2': { is: 'balustrade', box: [0.7, 0.972, 1, 1.075], n: 9 },
      pediment: { is: 'round', box: [0.355, 0.972, 0.645, 1.18], spring: 1.06, rim: 0.028 }, 'pediment pier 1': block(0.3, 0.972, 0.355, 1.13, 0.1), 'pediment pier 2': block(0.645, 0.972, 0.7, 1.13, 0.1),
      'end pedestal 1': block(0.012, 0.972, 0.07, 1.11, 0.08), 'end pedestal 2': block(0.93, 0.972, 0.988, 1.11, 0.08), ...each('globe', 'globe', [0.328, 0.672], 0.05, 1.13, 1.185), ...each('end globe', 'globe', [0.041, 0.959], 0.05, 1.11, 1.165),
      'letters 1': letters('raised', 'UNION', [0.445, 1.065, 0.555, 1.1], { bow: 0.4, out: 0.05 }), 'letters 2': letters('raised', 'J. SMITH.', [0.44, 0.905, 0.56, 0.93]), 'letters 3': letters('painted', 'OAMARU MAIL', [0.375, 0.462, 0.625, 0.496]),
    },
  },
  'union-company': {
    record: 'union-company', levels: [0, 0.575, 1.095],
    parts: {
      'window 1': opening('round sash', 0, 0.113, 0.13, 0.235, 0.415, 0.061), door: opening('arched doorway', 0, 0.76, 0, 0.882, 0.415, 0.061),
      'light 1': opening('tall sash', 0, 0.341, 0.13, 0.396, 0.417), 'light 2': opening('tall sash', 0, 0.43, 0.13, 0.555, 0.417), 'light 3': opening('tall sash', 0, 0.593, 0.13, 0.648, 0.417),
      'upper window 1': opening('tall sash', 1, 0.11, 0.685, 0.237, 0.97), 'upper light 1': opening('tall sash', 1, 0.343, 0.685, 0.396, 0.97), 'upper light 2': opening('round sash', 1, 0.43, 0.685, 0.557, 0.98, 0.0635), 'upper light 3': opening('tall sash', 1, 0.593, 0.685, 0.647, 0.97), 'upper window 2': opening('tall sash', 1, 0.757, 0.685, 0.884, 0.97),
      ...piers('flat', 0.16, 0, 0.455, [[0.015, 0.075], [0.255, 0.315], [0.68, 0.74], [0.92, 0.98]]), ...piers('flat', 0.16, 0.575, 1.05, [[0.015, 0.075], [0.255, 0.315], [0.68, 0.74], [0.92, 0.98]], 'upper pier', 0.08),
      'string course': cornice(0.528, 0.567, 0.3), 'sill course': course(0.672, 0.685, 0.12), 'sill course 0': course(0.115, 0.13, 0.12, 0.08, 0.7), cornice: cornice(1.095, 1.144, 0.42, 20),
      attic: block(0.25, 1.144, 0.745, 1.29), 'attic pier 1': block(0.25, 1.144, 0.32, 1.318, 0.08), 'attic pier 2': block(0.675, 1.144, 0.745, 1.318, 0.08), 'end block 1': block(0.005, 1.144, 0.08, 1.24, 0.04), 'end block 2': block(0.915, 1.144, 0.99, 1.205, 0.04),
      'slope 1': { is: 'outline', foot: 1.144, points: [[0.17, 1.19], [0.25, 1.232]] }, 'slope 2': { is: 'outline', foot: 1.144, points: [[0.745, 1.232], [0.825, 1.19]] },
      letters: letters('raised', 'UNION OFFICES', [0.35, 1.2, 0.645, 1.23], { out: 0.05 }),
    },
  },
  'dalgety-rear': {
    record: 'dalgety-rear', levels: [0, 0.35], assumed: 'the painted name on the gable',
    parts: {
      ...openings('window', 'round sash', 0, [0.1265, 0.2475, 0.454, 0.575], 0.07, 0.055, 0.232, true), 'cart door': opening('arched cart door', 0, 0.7485, 0, 0.9035, 0.228, 0.032),
      ...arches('arch', [0.1265, 0.2475, 0.454, 0.575], 0.118, 0.2, 0.262, 0.018, 0.1, { key: true }), 'cart arch': { is: 'arch', box: [0.72, 0.196, 0.932, 0.26], ring: 0.024, out: 0.1, key: true },
      ...piers('flat', 0.14, 0, 0.33, [[0, 0.04], [0.328, 0.377], [0.652, 0.699], [0.953, 1]]),
      'string course': course(0.283, 0.293, 0.1), cornice: cornice(0.312, 0.338, 0.4), parapet: block(0, 0.338, 1, 0.39), coping: block(0, 0.39, 1, 0.405, 0.12),
      'parapet pier 1': block(0.33, 0.338, 0.38, 0.425, 0.14), 'parapet pier 2': block(0.655, 0.338, 0.705, 0.425, 0.14), 'sill course': course(0.04, 0.055, 0.12, 0.05, 0.64),
      letters: letters('painted', 'DALGETY & CO., GRAIN STORE', [0.27, 0.43, 0.75, 0.462]),
    },
  },
  'exchange-rear': {
    record: 'exchange-rear', levels: [0, 0.535],
    parts: {
      'window 1': opening('tall sash', 0, 0.1, 0.11, 0.21, 0.29), 'window 2': opening('tall sash', 0, 0.765, 0.11, 0.875, 0.29), 'cart door': opening('arched cart door', 0, 0.375, 0, 0.622, 0.41, 0.1235),
      'arch stones': { is: 'arch', box: [0.3605, 0.395, 0.6365, 0.462], ring: 0.04, out: 0.03 }, 'letters arch': letters('painted', 'AUCTIONEERS', [0.375, 0.38, 0.622, 0.455], { bow: 0.667, out: 0.04 }),
    },
  },
};

/** Back walls that stand and were measured: openings only. */
export const MEASURED_BACKS: Readonly<Record<string, Pick<MeasuredFront, 'record' | 'parts'>>> = {
  'oamaru-mail': { record: 'oamaru-mail-back', parts: { 'cart door': opening('arched cart door', 0, 0.41, 0, 0.63, 0.36, 0.11), window: opening('tall sash', 0, 0.716, 0.07, 0.786, 0.22), door: opening('narrow doorway', 0, 0.867, 0, 0.94, 0.218) } },
};
