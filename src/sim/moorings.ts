// C-221: how the steamer at Sumpter Wharf is made fast. One table for the bollards, the chocks and bitts on her decks and
// the ropes; plain numbers, no three.js. Each rope is ONE line of points, from its turns on the bitts, out through the chock,
// down to the wharf and round a bollard, so it has no pieces that could part. Sizes of the fittings are guesses: no drawing
// of the ship is held (tools/measure/register.json, `boats`).
import { WHARF_DECK_SPEC, WHARF_MOORING_BOLLARDS } from './terrain';

export type Vec3 = [number, number, number];
type Flat = readonly [x: number, z: number];

/** Quay-side edge of a raised deck, ship-local (x, z), stern to bow: one Bezier curve. The other side is its mirror. The hull is drawn from the same numbers. */
export const FORECASTLE_EDGE: readonly Flat[] = [[14, 3.55], [17.5, 3.1], [20.6, 1.7], [23.6, 0]];
export const POOP_EDGE: readonly Flat[] = [[-21.3, 1.9], [-21.5, 3.7], [-17.5, 4.15], [-14.2, 4.15]];
/** Half the beam of the upper hull; straight from x -8 to 7. */
export const UPPER_HULL_HALF_BEAM = 4.4;
const MIDSHIPS_EDGE: readonly Flat[] = [[-8, UPPER_HULL_HALF_BEAM], [-3, UPPER_HULL_HALF_BEAM], [2, UPPER_HULL_HALF_BEAM], [7, UPPER_HULL_HALF_BEAM]];

/** Metres. `up` is above the deck the thing stands on. */
export const ROPE = { radius: 0.045, sides: 6, sagMax: 0.45 } as const;
export const BOLLARD = { topRadius: 0.17, footRadius: 0.21, height: 0.5, capRadius: 0.24, capHeight: 0.07 } as const;
/** `inboard`: from the edge of the deck to the middle of the chock. The horns stand either side of the rope. */
export const CHOCK = { length: 0.62, depth: 0.34, base: 0.12, hornWidth: 0.12, hornHeight: 0.22, hornDepth: 0.3, hornAt: 0.25, inboard: 0.19 } as const;
export const BITTS = { radius: 0.12, height: 0.56, apart: 0.56, inboard: 0.75 } as const;
/** The rope crosses from bitt to bitt this often, each crossing lying one rope (and a little) lower than the one before. */
const CROSSINGS = 3;
const TURN_DROP = ROPE.radius * 2 + 0.01;
/** The rope runs out over the chock's base at this height above the deck. */
const LEAD_UP = CHOCK.base + ROPE.radius;
/** The eye lies round the bollard at this height; its two legs meet this far from the bollard's middle. */
const EYE = { up: 0.32, spliceAt: 0.55 } as const;

export interface MooringLine {
  name: string;
  /** Ship-local x of the chock, on this edge of this deck. Clear of the rail's stanchions (every 2.7 m from -13.5). */
  x: number;
  edge: readonly Flat[];
  deckY: number;
  /** Row of WHARF_MOORING_BOLLARDS. */
  bollard: number;
  /** Hang in the middle as a share of its length. The two springs cross: the after one is hauled tighter and passes over the other. */
  sag: number;
}
export const MOORING_LINES: readonly MooringLine[] = [
  { name: 'head line', x: 18.6, edge: FORECASTLE_EDGE, deckY: 4.18, bollard: 3, sag: 0.02 },
  { name: 'forward spring', x: 6.6, edge: MIDSHIPS_EDGE, deckY: 3.38, bollard: 1, sag: 0.02 },
  { name: 'after spring', x: -6.6, edge: MIDSHIPS_EDGE, deckY: 3.38, bollard: 2, sag: 0.007 },
  { name: 'stern line', x: -19, edge: POOP_EDGE, deckY: 4.02, bollard: 0, sag: 0.02 },
];

/** Where the chock of a line stands: its middle at deck level and its turn (as `rotation.y`), its long side along the edge of the deck. */
export function chockPlace({ x, edge, deckY }: MooringLine): { at: Vec3; yaw: number } {
  const on = (t: number, axis: 0 | 1) => {
    const u = 1 - t;
    return u * u * u * edge[0][axis] + 3 * u * u * t * edge[1][axis] + 3 * u * t * t * edge[2][axis] + t * t * t * edge[3][axis];
  };
  // The curves run back a little at the counter stern, never where a chock stands: from the bow end, halve the stretch.
  let [low, high] = [0.1, 1];
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (on(mid, 0) < x) low = mid;
    else high = mid;
  }
  const yaw = Math.atan2(on(low - 1e-3, 1) - on(low + 1e-3, 1), on(low + 1e-3, 0) - on(low - 1e-3, 0));
  return { at: [x - Math.sin(yaw) * CHOCK.inboard, deckY, on(low, 1) - Math.cos(yaw) * CHOCK.inboard], yaw };
}

/** Points along an arc round (cx, cz), height falling from y0 to y1. */
function arc(cx: number, cz: number, r: number, from: number, to: number, steps: number, y0: number, y1 = y0): Vec3[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return [cx + Math.cos(a) * r, y0 + ((y1 - y0) * i) / steps, cz + Math.sin(a) * r];
  });
}

/** The rope on deck in the chock's own frame (x along the edge, y above the deck, z outboard): figure-of-eight turns on the bitts, then out to the chock. */
const ON_DECK: readonly Vec3[] = (() => {
  const r = BITTS.radius + ROPE.radius;
  const half = BITTS.apart / 2;
  const open = Math.acos(r / half);
  const points: Vec3[] = [];
  for (let i = 0; i <= CROSSINGS; i++) {
    // The last turn is on the bitt at -x; the turns alternate back from there.
    const right = (CROSSINGS - i) % 2 === 1;
    const y = LEAD_UP + (CROSSINGS - i) * TURN_DROP;
    const before = i === 0 ? y : y + TURN_DROP;
    if (right) points.push(...arc(half, -BITTS.inboard, r, Math.PI - open, open - Math.PI, 8, before, y));
    else {
      const reach = Math.hypot(half, BITTS.inboard);
      const leave = Math.atan2(BITTS.inboard, half) - Math.acos(r / reach);
      points.push(...arc(-half, -BITTS.inboard, r, open, 2 * Math.PI + (i === CROSSINGS ? leave : -open), 8, before, y));
    }
  }
  return points;
})();
const IN_CHOCK: Vec3 = [0, LEAD_UP, 0.13];
const OVER_LIP: Vec3 = [0, LEAD_UP, 0.3];

const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The whole rope in the world, for where the ship lies now. Always the same number of points. */
export function mooringPath(line: MooringLine, shipToWorld: (p: Vec3) => Vec3): Vec3[] {
  const { at, yaw } = chockPlace(line);
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const place = ([x, y, z]: Vec3) => shipToWorld([at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c]);

  const [bx, bz] = WHARF_MOORING_BOLLARDS[line.bollard];
  const eyeY = WHARF_DECK_SPEC.topY + EYE.up;
  const chock = place(IN_CHOCK);
  const lip = place(OVER_LIP);
  const away = Math.hypot(lip[0] - bx, lip[2] - bz);
  const toShip = Math.atan2(lip[2] - bz, lip[0] - bx);
  const splice = mix([bx, eyeY, bz], lip, EYE.spliceAt / away);
  const outside = mix(lip, splice, 0.25 / away);

  const path = ON_DECK.map(place);
  // Round the lip of the chock, then the long hang to the wharf.
  for (let i = 0; i <= 5; i++) path.push(mix(mix(chock, lip, i / 5), mix(lip, outside, i / 5), i / 5));
  const sag = Math.min(ROPE.sagMax, away * line.sag);
  for (let i = 1; i <= 14; i++) {
    const p = mix(outside, splice, i / 14);
    p[1] -= sag * 4 * (i / 14) * (1 - i / 14);
    path.push(p);
  }
  // The eye, snug round the bollard under its cap, and back to the splice.
  const post = BOLLARD.footRadius + (BOLLARD.topRadius - BOLLARD.footRadius) * (EYE.up / BOLLARD.height);
  const r = post + ROPE.radius;
  const open = Math.acos(r / EYE.spliceAt);
  path.push(...arc(bx, bz, r, toShip + open, toShip + 2 * Math.PI - open, 10, eyeY), splice);
  return path;
}
