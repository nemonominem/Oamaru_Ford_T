// What the measured fronts of Harbour Street and Tyne Street are written with (C-196, C-211): the kinds of part, and the words that put
// several together. Plain data, no three.js. The fronts themselves: harbourBoard.ts, harbourStreet.ts, tyneStreet.ts; render/frontParts.ts draws each kind.
// All places are shares of the width of the front: u from its left end as one stands before it, v up from the ground. A front keeps
// its proportions whatever its width in the game. The record of each measure, with the pictures it was read from, is
// tools/measure/<record>.json; a part and its mark there have the same name, and tests/frontMeasures.test.mjs holds them together.
// What stands out was read from below and is set right for the camera's place (`proud` in the record, tools/measure/settle.py).
// How far a thing stands out (`out`, m) cannot be read on a flat picture: those are guesses by the shadows.
import type { OpeningKind } from '../openings';

/** Left, foot, right, top. */
export type Box = readonly [u0: number, v0: number, u1: number, v1: number];

export interface OpeningPart {
  is: 'opening';
  kind: OpeningKind;
  box: Box;
  /** Height of the head's arch: half the width for a half round, less for a flat arch, none for a level head. */
  rise?: number;
  storey?: number;
  /** How far the hole in the wall reaches left and right below the arch, where it is wider than the opening. */
  recess?: Span;
  /** How far before the wall's face it lies, m: in a part that stands forward. Left out: as deep in the wall as `reveal` says. */
  fore?: number;
  /** Dark red joinery, whatever the rest of the front has. */
  red?: true;
}
/** Walls of a building that is no rectangle, beside the usual four: one cut across a corner, one that lies further back, and the step to it. */
export type PlanWallName = 'corner' | 'right' | 'back' | 'left rear' | 'step' | 'left';
/** What is carved, drawn in render/storeLetters.ts. */
export type Motif = 'capital' | 'cartouche' | 'fan' | 'drops' | 'leaf' | 'pits' | 'worm' | 'deep worm';
export type ProfileName = keyof typeof import('../render/mouldings').PROFILES;
/** How a name stands on a wall (render/storeLetters.ts). */
export type LetterStyle = 'raised' | 'painted' | 'shaded';
export type OrnamentShape = keyof typeof import('../render/ornaments').ORNAMENTS;
/** Stretches of a row whose places were measured: middle of the first, middle of the last, how many stand there at even steps. */
export type Runs = readonly (readonly [first: number, last: number, n: number])[];
/** Where a moulding breaks forward: from, to, by how much, m. */
export type Breaks = readonly (readonly [u0: number, u1: number, more: number])[];
export type StonePart =
  /** A moulding with a real outline (render/mouldings.ts), level from u0 to u1. `breaks`: from, to, how much further out it stands there, m. `turned`:
   *  at its ends it goes round the corner to the wall, its overhang past the box, else it is cut off at the neighbour. */
  | { is: 'moulding'; box: Box; profile: ProfileName; out: number; breaks?: Breaks; turned?: true; /** How far behind its plane its ends run back, m; left out: to the wall. */ back?: number; /** How far the pier it goes round stands out, m: `out` counts from the wall all the same. */ on?: number; shadow?: true;
      /** With `turned`: it runs on round both ends of the wall, so far back, m, and is closed there. */ returns?: number }
  /** The same round an arch: `box` is its outer edge from the spring up, `ring` its width. */
  | { is: 'arch moulding'; box: Box; profile: ProfileName; ring: number; out: number; base?: number }
  /** Separate wedge stones round an arch whose middle lies at the foot of the box: at each joint its angle over the level, inner and outer radius. Left and right alike.
   * `coarse`: how much larger than the Harbour Board's the tracks of a worm-eaten face are; they are cut deeper too. */
  | { is: 'wedges'; box: Box; joints: readonly (readonly [deg: number, inner: number, outer: number])[]; out: number; face: 'worm' | 'plain'; margin: number; coarse?: number }
  /** The key stone: `foot` is its width at the bottom as a share of the box's, `base` where its back lies. */
  | { is: 'key'; box: Box; foot: number; out: number; face: 'worm' | 'plain'; margin?: number; coarse?: number }
  /** One squared stone with a smooth margin round its face, or a plain slab. */
  | { is: 'stone'; box: Box; out: number; face: 'worm' | 'plain'; margin: number; coarse?: number }
  /** A painted timber across an opening, in the dark green of the frames (H-031). */
  /** Painted timber: a frame, 10 cm deep; `slim`: a window's, 5 cm; `sash`: a thin bar in the sash, in its red (H-031). */
  | { is: 'timber'; box: Box; out: number; slim?: true; sash?: true }
  /** A sunk or raised panel in a plain face: only its moulded frame is drawn. */
  | { is: 'frame'; box: Box; rim: number; from: number; out: number }
  /** The wall's face brought forward, but for the arches cut out of it: middle, spring and radius of each. */
  | { is: 'forward wall'; box: Box; out: number; /** How far behind its plane its back lies, m. */ back?: number; arches: readonly (readonly [u: number, v: number, r: number])[] }
  /** Teeth under a cornice (dentils), one `every` so much. `from`: where their back lies, m; `breaks` as in a moulding.
   *  With a `ring` they follow an arch, that high: `box` is its outer edge from the spring up. `rake`: they climb from both ends to the middle
   *  under the slope of a pediment, that much for each share along the front; `box` is then the place of the first one, at the ends. */
  | { is: 'teeth'; box: Box; every: number; out: number; ring?: number; from?: number; breaks?: Breaks; rake?: number;
      /** In place of `every`: where they stand. */ runs?: Runs; /** Width of a tooth as a share of the step; left out: 0.58. */ share?: number; /** As of a moulding: the first round the corner stands as far before the front as the last one of the front stands past its end. */ returns?: number }
  /** Level joints cut in a flat wall, one `every` so much from the foot of the box up. They stop at the arches: outer edge of each from its spring up, and
   *  below that at the jambs, `ring` further in. */
  | { is: 'joints'; box: Box; every: number; arches: readonly Box[]; ring: number; /** On a wall that stands forward: how far, m. */ out?: number }
  /** A flat pier with all that belongs to it, in shares of the front: `foot` a plain block, `base` its moulding, `cap` the moulding on top or a `capital`
   *  modelled once. The shaft is plain, has `flutes`, or is laid in `courses` of cut stones, `split`: every other course of two. `on`: the wall it stands on, m. */
  | { is: 'pilaster'; box: Box; out: number; on?: number; foot?: number; base?: number; cap?: number; capProfile?: ProfileName; capital?: OrnamentShape; wide?: number; /** Width of the shaft at its top, share of its width at the foot. */ taper?: number; /** How far foot and base stand out at the sides, m. */ spread?: number; /** How far the capital stands before the shaft's face, m, for one modelled with that face (CAPITAL_FACE). */ stand?: number; /** A plain block over the cap. */ head?: number; flutes?: number; courses?: number; split?: true; /** Every other course is a panelled block that stands forward, the rest plain. */ alternate?: true; margin?: number }
  /** A moulding round an opening: up one side, over the head and down the other. `round`: over a half-round head, `rise`: over a flat arch that high. `box` is its outer edge. */
  | { is: 'surround'; box: Box; ring: number; profile: ProfileName; out: number; round?: true; rise?: number; from?: number }
  /** A stone rope: level along the box, or round an arch (`ring` its thickness, `box` the outer edge from the spring up). `lay`: length of a strand. */
  | { is: 'rope'; box: Box; lay: number; ring?: number; out: number; from?: number }
  /** A parapet with a row of blind arches sunk in it; `wide`: share of the pitch each takes. */
  | { is: 'niches'; box: Box; n: number; wide: number; foot: number; head: number; deep: number }
  /** Bars of the light over a door: a bar at its foot, a hub, and spokes; `upright`: bars that stand side by side. */
  | { is: 'fanlight'; box: Box; bars: number; upright?: true; from: number }
  /** A board on an iron arm across the footpath: middle of the arm, foot and top of the board; `reach` and `size` in m. */
  | { is: 'hung sign'; box: Box; text: string; second: string; reach: number; size: readonly [w: number, h: number] }
  /** A gas lantern on an iron bracket (streetLamp.ts, WALL_LANTERN): `box` is the glass and its roof, seen from the front. */
  | { is: 'lantern'; box: Box; from: number }
  /** One of the town's gas lamps on its post (streetLamp.ts, STREET_LAMP), at its own height: `box` says where its foot stands. */
  | { is: 'street lamp'; box: Box; from: number }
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
  | { is: 'block'; box: Box; out?: number; /** A solid that goes back this far behind its plane, m: a pedestal, the attic of a portico. */ back?: number }
  /** One ornament again and again under a cornice, one `every` so much (modillions). `from` and `deep` as in an ornament, `breaks` and `rake` as in teeth. */
  | { is: 'row'; shape: OrnamentShape; box: Box; every: number; wide: number; from: number; deep: number; breaks?: Breaks; rake?: number; /** As in teeth. */ runs?: Runs; returns?: number }
  /** Cast-iron railing on a low wall (render/ironwork.ts): `box` ends at its upper rail, the heads stand over it. One upright `every` so much. */
  | { is: 'railing'; box: Box; every: number; out: number; head?: 'ball' | 'lily' }
  /** An iron gate between two posts, up to the top of its arch. `open`: width of the leaf, m, that hangs on the left end of the box and stands back from there. */
  | { is: 'gate'; box: Box; out: number; open?: number }
  /** A window that is seen from far below only: dark glass in a frame, its head level or `rise` high. `out`: how far before the wall, m. */
  | { is: 'pane'; box: Box; rise?: number; out: number; /** Glass alone: its frame is drawn round it. */ bare?: true }
  /** The dark behind a row of balusters that stand against solid stone. */
  | { is: 'shade'; box: Box; out: number }
  /** A clock's dial with its hands, which go by the game's hour, in a moulded ring that is as wide as `ring`. */
  | { is: 'clock'; box: Box; ring: number; from: number }
  /** One side of a steep roof of slates: `box` is its foot and its height, `top` its width up there, `in` how far it leans back, m. */
  | { is: 'slope'; box: Box; top: number; in: number; from: number }
  /** Foot, turned balusters and coping, both as high as M.baluster says unless they are measured. */
  | { is: 'balustrade'; box: Box; n: number; foot?: number; coping?: number; /** Radius of a belly, share of a baluster's height; left out: 0.18. */ belly?: number }
  /** The moulded ring over an opening; `box` is its outer edge from the spring up. */
  | { is: 'arch'; box: Box; ring: number; out: number; rose?: true; key?: true }
  /** A round pediment: straight to `spring`, then an arc to the top, with a rim. */
  | { is: 'round'; box: Box; spring: number; rim: number; out?: number }
  /** A moulding that runs level, over an arch as wide as twice `half`, and level again; `shoulder` is its underside where it is level. `body`: on a
   *  wall of that outline, else a frame on the wall, with sides down to the foot. */
  | { is: 'hood'; box: Box; shoulder: number; half: number; rim: number; out: number; body?: true }
  /** A pediment: with a `profile` only its raking moulding, `rim` wide. */
  | { is: 'triangle'; box: Box; rim: number; out: number; profile?: ProfileName }
  /** A parapet's own outline, from left to right, closed along its foot. `back`: how deep the solid is, m; left out: a parapet's thickness. */
  | { is: 'outline'; points: readonly (readonly [u: number, v: number])[]; foot: number; back?: number; /** How far before the wall its face lies, with a `back`, m. */ out?: number }
  /** A flat stone of any outline before the wall, closed from its last point to its first: `out`, and `back` how far behind the wall's face it goes, m. */
  | { is: 'plate'; points: readonly (readonly [u: number, v: number])[]; out: number; back?: number; /** Openings that go through it. */ holes?: readonly (readonly (readonly [u: number, v: number])[])[] }
  /** `ball` is a low dome on a coping, `globe` a round stone on a short neck. */
  | { is: 'urn' | 'ball' | 'globe'; box: Box }
  | { is: 'leaf'; box: Box; out?: number }
  /** Falls away from the middle of the front. */
  | { is: 'scroll'; box: Box; side: 1 | -1 }
  /** Raised in the stone, or painted on it (`shaded`: gilt with a black shade). `bow`: how much higher the middle stands than the ends, as a share of the box. */
  | { is: 'letters'; box: Box; text: string; style: LetterStyle; bow?: number; out?: number; /** Read letter by letter off a photograph: the middle of each (no spaces in `text`), as shares of the box, which is then the outline of the paint itself. */ set?: readonly number[]; /** Of a front of several bays, in this one alone. */ only?: number };
export type FrontPart = OpeningPart | StonePart;

export interface MeasuredFront {
  record: string;
  /** Height of each floor, then the top of the wall, where the cornice begins. */
  levels: readonly number[];
  /** Courses with sunk joints, cut through by the openings. `ends`: how wide the heavy blocks at both ends are. */
  bands?: { to: number; ends?: number; /** Height of a course, and of the plain foot under them; left out: as in render/frontParts.ts. */ every?: number; plinth?: number };
  parts: Readonly<Record<string, FrontPart>>;
  /** How deep doors and windows lie behind the wall's face, a share like all places, and the holes cut for them: `arch` is the round head's
   *  edge left, right and top over the level part. Without it the openings lie in the wall's face;
   *  without `voids` the holes are the openings themselves. */
  reveal?: number;
  voids?: Readonly<Record<string, { box: Box; arch?: readonly [u0: number, u1: number, top: number] }>>;
  /** Where the ends of the building's wall lie, when the width that was measured is not the wall's own: 0 and 1 are then the ends of its portico. */
  wall?: Span;
  /** What stands before the wall on columns: `by` is how far, a share like all places (read from two standpoints), and `parts` are placed on the plane
   *  so far out. The building's depth includes it. `over`: what lies on the columns, where its face is another plane than the pedestals'. */
  portico?: { by: number; parts: Readonly<Record<string, FrontPart>>; over?: { by: number; parts: Readonly<Record<string, FrontPart>> } };
  /** How far the plane that was measured, of the outermost piers, stands before the wall, a share like all places. */
  before?: number;
  /** Walls round the corner that are as rich as the front, on the same measure: u 0 is the front's outermost plane, so that a left wall lies at u below 0,
   *  a right one above it. */
  sides?: { left?: Readonly<Record<string, FrontPart>>; right?: Readonly<Record<string, FrontPart>> };
  /** The outline of a building that is no rectangle, from the front's right end round to its left end: each wall, where it ends (u along the front, and
   *  how far behind it), and what is on it, on the front's measure with u from the wall's own left end. A wall without parts is plain: no picture shows it.
   *  The front itself runs from 0 to 1; what it leaves of the building's width belongs to the walls that come forward to it (planShape.ts). */
  plan?: readonly { wall: PlanWallName; to: readonly [u: number, back: number]; parts?: Readonly<Record<string, FrontPart>> }[];
  /** A square tower over the roof, all four sides alike. `half`: half its width, `front`: how far its face stands before the wall, m. u runs from its middle. */
  tower?: { mid: number; half: number; front: number; /** Its solid body: foot, top, and how far it lies behind the faces, m. */ foot: number; top: number; core: number; parts: Readonly<Record<string, FrontPart>> };
  /** A gabled roof behind a pediment, higher than the building's other roofs, its ridge at right angles to the street: from u to u, eaves and ridge as shares, where it
   *  begins before the wall and how far it goes back from there, m. */
  nave?: { from: number; to: number; eaves: number; ridge: number; front: number; deep: number };
  /** The building stands free: mouldings, teeth and rows that run the whole length of its wall go round its other sides too. */
  free?: true;
  /** The measure is of one bay; a wide front has several side by side. */
  bay?: true;
  /** Set where the lesser mouldings, stones and ornaments were read by eye on the straightened pictures of the record, laid on a grid, and have no mark of
   *  their own. How far each stands out is always such a reading. */
  read?: true;
  /** Parts of a front that no picture shows as it was in 1914. */
  assumed?: string;
}

export const opening = (kind: OpeningKind, storey: number, u0: number, v0: number, u1: number, v1: number, rise?: number): OpeningPart => ({ is: 'opening', kind, box: [u0, v0, u1, v1], rise, storey });
/** Openings of one size, by their middles, all with half-round heads (`round`) or level ones. */
export function openings(name: string, kind: OpeningKind, storey: number, middles: readonly number[], width: number, v0: number, v1: number, round = false): Record<string, OpeningPart> {
  return Object.fromEntries(middles.map((m, i) => [`${name} ${i + 1}`, opening(kind, storey, m - width / 2, v0, m + width / 2, v1, round ? width / 2 : undefined)]));
}
export const piers = (style: 'flat' | 'blocks', out: number, v0: number, v1: number, from: readonly (readonly [number, number])[], name = 'pier', capital?: number): Record<string, StonePart> =>
  Object.fromEntries(from.map(([u0, u1], i) => [`${name} ${i + 1}`, { is: 'pier', style, out, box: [u0, v0, u1, v1], capital }]));
export const carvings = (name: string, motif: Motif, middles: readonly number[], width: number, v0: number, v1: number, out: number): Record<string, StonePart> =>
  Object.fromEntries(middles.map((m, i) => [`${name} ${i + 1}`, { is: 'carving', motif, box: [m - width / 2, v0, m + width / 2, v1], out }]));
export const balustrades = (from: readonly (readonly [u0: number, u1: number, n: number])[], v0: number, v1: number, foot?: number, coping?: number, belly?: number): Record<string, StonePart> =>
  Object.fromEntries(from.map(([u0, u1, n], i) => [`balustrade ${i + 1}`, { is: 'balustrade', box: [u0, v0, u1, v1], n, foot, coping, belly }]));
export const course = (v0: number, v1: number, out: number, u0 = 0, u1 = 1): StonePart => ({ is: 'course', box: [u0, v0, u1, v1], out });
export const cornice = (v0: number, v1: number, out: number, blocks?: number): StonePart => ({ is: 'cornice', box: [0, v0, 1, v1], out, blocks });
export const block = (u0: number, v0: number, u1: number, v1: number, out?: number): StonePart => ({ is: 'block', box: [u0, v0, u1, v1], out });
export const letters = (style: LetterStyle, text: string, box: Box, more: { bow?: number; out?: number; only?: number } = {}): StonePart => ({ is: 'letters', style, text, box, ...more });
/** One thing at several places: middles along the front, width, foot and top. */
export const each = (name: string, is: 'urn' | 'leaf' | 'ball' | 'globe', middles: readonly number[], width: number, v0: number, v1: number): Record<string, StonePart> =>
  Object.fromEntries(middles.map((m, i) => [`${name} ${i + 1}`, { is, box: [m - width / 2, v0, m + width / 2, v1] }]));
export const arches = (name: string, middles: readonly number[], width: number, v0: number, v1: number, ring: number, out: number, more: { rose?: true; key?: true } = {}): Record<string, StonePart> =>
  Object.fromEntries(middles.map((m, i) => [`${name} ${i + 1}`, { is: 'arch', box: [m - width / 2, v0, m + width / 2, v1], ring, out, ...more }]));


// Words for the carved fronts (C-211). Every place is still read off the front's own pictures: these only say what belongs together.
export type Span = readonly [u0: number, u1: number];
export type Parts = Record<string, FrontPart>;
const middleOf = ([a, b]: Span): number => (a + b) / 2;
/** One part for each place, numbered from 1. */
export const many = <T>(name: string, places: readonly T[], part: (place: T, i: number) => FrontPart): Parts => Object.fromEntries(places.map((p, i) => [`${name} ${i + 1}`, part(p, i)]));
/** Where a moulding breaks forward: over each of these, `by` wider on both sides. */
export const over = (spans: readonly Span[], more: number, by = 0): Breaks => spans.map(([a, b]) => [Math.max(0, a - by), Math.min(1, b + by), more] as const);
export const moulding = (profile: ProfileName, box: Box, out: number, more: Partial<Extract<StonePart, { is: 'moulding' }>> = {}): FrontPart => ({ is: 'moulding', profile, box, out, turned: true, ...more });
/** Along the whole front, or from u0 to u1. */
export const along = (profile: ProfileName, v0: number, v1: number, out: number, breaks?: Breaks, [u0, u1]: Span = [0, 1], more: Partial<Extract<StonePart, { is: 'moulding' }>> = {}): FrontPart => moulding(profile, [u0, v0, u1, v1], out, { breaks, ...more });
export const teeth = (v0: number, v1: number, every: number, out: number, from: number, breaks?: Breaks, [u0, u1]: Span = [0, 1]): FrontPart => ({ is: 'teeth', box: [u0, v0, u1, v1], every, out, from, breaks });
export const pilasters = (name: string, spans: readonly Span[], v0: number, v1: number, make: Omit<Extract<StonePart, { is: 'pilaster' }>, 'is' | 'box'>): Parts => many(name, spans, ([a, b]) => ({ is: 'pilaster', box: [a, v0, b, v1], ...make }));
export const frame = (box: Box, rim: number, from: number, out = 0.02): FrontPart => ({ is: 'frame', box, rim, from, out });
export const ornament = (shape: OrnamentShape, box: Box, deep: number, from = 0): FrontPart => ({ is: 'ornament', shape, box, deep, from });
export const wide = (mid: number, width: number, v0: number, v1: number): Box => [mid - width / 2, v0, mid + width / 2, v1];
/** Panels in the stretches of a wall between its piers, `clear` of them. */
export const between = (spans: readonly Span[], clear: number): Span[] => spans.slice(1).map(([a], i) => [spans[i][1] + clear, a - clear] as const);
/** Turned balusters between a foot and a coping, all under the name of the balustrade that was measured. */
export function balusters(name: string, [u0, u1]: Span, n: number, v0: number, v1: number, foot: number, coping: number, belly = 0.8, /** How far before the wall their backs stand; left out: on the wall. */ from = -0.22): Parts {
  const step = (u1 - u0) / n;
  return {
    [name]: moulding('cap', [u0, v1 - coping, u1, v1], 0.06, { turned: undefined }),
    [`${name} foot`]: { is: 'block', box: [u0, v0, u1, v0 + foot], out: 0.02 },
    ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`${name} turned ${i + 1}`, ornament('baluster', wide(u0 + (i + 0.5) * step, step * belly, v0 + foot, v1 - coping), from < 0 ? 0.2 : 0.12, from)])),
  };
}
/** Two lights under one arch (Craig, Oamaru Mail): moulded arch with a leaf on its key, a wheel of petals between, a column with its cap. */
export function twin(name: string, mid: number, o: { half: number; spring: number; /** Where the lights' own arches spring, if lower. */ head?: number; crown: number; ring: number; light: number; apart: number; sill: number; rose: Span; column: number; capital?: OrnamentShape }): Parts {
  const [head, r] = [o.head ?? o.spring, o.light / 2];
  return {
    [name]: { is: 'arch moulding', profile: 'archivolt', box: [mid - o.half, o.spring, mid + o.half, o.crown], ring: o.ring, out: 0.17 },
    [`${name} key`]: { is: 'key', box: wide(mid, 0.036, o.crown - o.ring * 1.15, o.crown + 0.014), foot: 0.62, out: 0.22, face: 'plain' },
    [`${name} leaf`]: ornament('keyleaf', wide(mid, 0.028, o.crown - o.ring * 0.95, o.crown + 0.01), 0.07, 0.215),
    [`${name} rosette`]: ornament('rosette', [mid - o.half * 0.66, o.rose[0], mid + o.half * 0.66, o.rose[1]], 0.07),
    [`${name} column`]: ornament('column', wide(mid, o.column, o.sill, head - (o.capital ? 0.018 : 0.014)), 0.38, -0.2),
    [`${name} column cap`]: o.capital ? ornament(o.capital, wide(mid, o.column * 1.5, head - 0.02, head), 0.3, -0.24) : moulding('impost', wide(mid, o.apart - o.light - 0.004, head - 0.015, head), 0.1),
    ...Object.fromEntries([-1, 1].map((s) => [`${name} light rim ${s < 0 ? 1 : 2}`, { is: 'arch moulding', profile: 'cap', box: [mid + (s * o.apart) / 2 - r - 0.012, head, mid + (s * o.apart) / 2 + r + 0.012, head + r + 0.012], ring: 0.012, out: 0.05 } as FrontPart])),
  };
}
/** The two lights of a pair: one recess, so that the column between them stands free. */
export const pair = (names: readonly [string, string], storey: number, mid: number, apart: number, width: number, v0: number, v1: number): Parts => Object.fromEntries(names.map((n, i) => {
  const c = mid + (i ? 1 : -1) * apart / 2;
  return [n, { is: 'opening', kind: 'paired arch', storey, box: wide(c, width, v0, v1), rise: width / 2, recess: i ? [mid + 0.0004, c + width / 2] : [c - width / 2, mid - 0.0004] }];
}));
/** Moulded key stone, with a leaf on its face. */
export const keys = (name: string, middles: readonly number[], width: number, v0: number, v1: number, out: number, leafed = true): Parts => Object.assign({}, ...middles.map((m, i) => ({
  [`${name} ${i + 1}`]: { is: 'key', box: wide(m, width, v0, v1), foot: 0.66, out, face: 'plain' },
  ...(leafed ? { [`${name} ${i + 1} leaf`]: ornament('keyleaf', wide(m, width * 0.72, v0 + (v1 - v0) * 0.08, v1 - (v1 - v0) * 0.1), 0.05, out - 0.005) } : {}),
})));
export const halfway = middleOf;
