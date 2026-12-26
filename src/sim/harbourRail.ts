/**
 * U-059 (19 Dec 2026): the harbour railway line, one spec for the rails, the shunter's path, its solid boxes
 * and the small bump a wheel feels crossing the rails.
 *
 * History (HISTORY.md H-008, H-073): rails ran from the town onto the wharves. A Burton Bros print of c.1899
 * shows a train of wagons standing on Sumpter Wharf's curved approach; Holmes Wharf carried a track along the
 * mole; rails curved through Humber Street (c.1910s) and lay flush in the gravel of the foreshore, crossed by
 * drays (1910). The exact 1914 track plan is unverified, so this is one line fitted to the photos: the old
 * harbour siding, a curve onto the quay, street running in the setts along the seaward edge of the quay road,
 * a tight curve through the wharf mouth and a straight run along Sumpter Wharf to a buffer stop.
 * Licence (MOOD.md §2.3): in 1914 the wharf was reached along a gravel foreshore, not down a paved street.
 *
 * World axes: east is +x (harbour), north is -z. Pure data and maths: no three.js, no terrain import.
 */

import { SHUNTER_BOXES, SHUNTER_OFFSETS, SHUNTER_REAR_REACH } from './railStock';

export const NZR_HALF_GAUGE = 0.5335;

/**
 * C-158: how a rail is drawn, on every line (oamaruWorld.ts layTrack). Dark steel strips 68 mm wide could not be seen
 * in the dark setts of the quay, so the line seemed to stop at the train (Gilles, 24 Dec 2026). A rail in use has a
 * bright worn running surface; where it lies flush in a road a dark strip of bedding runs beside it, so it reads on
 * pale macadam and on dark setts alike. The steel is sourced only as "rails laid flush" (H-008); the colours and the
 * bedding strip are our choice.
 * Two plain materials (running surface; sides and bedding), neither with colours of its own on the geometry: a rail
 * coloured by its faces needed one more shader program, and the reference views had none to spare.
 */
export const RAIL_LOOK = {
  width: 0.068,
  height: 0.052,
  /** A flush rail's nodes are set this far above the drawn road, and the rail is then dropped by `drop`. */
  flushTop: 0.012,
  drop: 0.02,
  /** Bedding strip beside a flush rail: its width, and how far it lies above the drawn road. */
  bedWidth: 0.2,
  bedLift: 0.008,
  /** The running surface, and the dark of the rail's sides and of the bedding. */
  headHex: 0xb9bdc1,
  darkHex: 0x35312d,
  /** Mostly matt, so the running surface is bright without a sky to mirror. */
  roughness: 0.6,
  metalness: 0.3,
} as const;
/** How far a flush rail's running surface stands above the road it lies in, m. */
export const railProud = (): number => RAIL_LOOK.flushTop - RAIL_LOOK.drop + RAIL_LOOK.height / 2;

type LineSeg = { kind: 'line'; x0: number; z0: number; x1: number; z1: number };
type ArcSeg = { kind: 'arc'; cx: number; cz: number; r: number; a0: number; a1: number };
export type HarbourRailSegment = LineSeg | ArcSeg;

/** Siding z of the old harbour yard line: behind the stores of Harbour Street, along Itchen Street (C-196; z -52 before). */
export const HARBOUR_SIDING_Z = -58.6;
/** x of the street-running track along the seaward edge of the quay road (quay road x 88.2-101.8). */
export const QUAY_TRACK_X = 100.5;
/** z of the track along Sumpter Wharf (deck z -7.2..7.2; the moored steamer lies on the -z side). */
export const WHARF_TRACK_Z = -3;
/** Buffer stop near the seaward end of the wharf (deck ends at x 168). */
export const WHARF_BUFFER_X = 164.6;
/** Where the siding starts, and the buffer stop at its west end, in the yard behind the Harbour Board's office. */
export const SIDING_START_X = 42;
export const SIDING_BUFFER_X = SIDING_START_X - 0.4;

const R1 = 16.5;
/** z where the curve from the siding meets the quay track; the link from the main line ends there (railway.ts). */
export const QUAY_JOIN_Z = HARBOUR_SIDING_Z + R1;
const R2 = 7;

export const HARBOUR_RAIL_SEGMENTS: readonly HarbourRailSegment[] = [
  // 1. The old harbour siding, on its mud strip.
  { kind: 'line', x0: SIDING_START_X, z0: HARBOUR_SIDING_Z, x1: 84, z1: HARBOUR_SIDING_Z },
  // 2. Curve south onto the quay.
  { kind: 'arc', cx: 84, cz: HARBOUR_SIDING_Z + R1, r: R1, a0: -Math.PI / 2, a1: 0 },
  // 3. Street running in the quay setts.
  { kind: 'line', x0: QUAY_TRACK_X, z0: HARBOUR_SIDING_Z + R1, x1: QUAY_TRACK_X, z1: WHARF_TRACK_Z - R2 },
  // 4. Tight curve through the wharf mouth (the c.1899 approach is curved too).
  { kind: 'arc', cx: QUAY_TRACK_X + R2, cz: WHARF_TRACK_Z - R2, r: R2, a0: Math.PI, a1: Math.PI / 2 },
  // 5. Along Sumpter Wharf to the buffer stop.
  { kind: 'line', x0: QUAY_TRACK_X + R2, z0: WHARF_TRACK_Z, x1: WHARF_BUFFER_X - 0.6, z1: WHARF_TRACK_Z },
];

/** A track made of straights and arcs laid end to end, measured by arc length (harbour line and main line). */
export interface RailPath {
  length: number;
  /** Arc length at which each segment starts. */
  starts: readonly number[];
  /** Point and tangent at arc length s (clamped to the track). */
  at: (s: number) => RailPoint;
  /** Centreline points about every `step` metres, both ends included. */
  points: (step?: number) => RailPoint[];
}

export function makeRailPath(segments: readonly HarbourRailSegment[]): RailPath {
  const lengths = segments.map((s) =>
    s.kind === 'line' ? Math.hypot(s.x1 - s.x0, s.z1 - s.z0) : Math.abs(s.a1 - s.a0) * s.r
  );
  const starts: number[] = [];
  let length = 0;
  for (const l of lengths) {
    starts.push(length);
    length += l;
  }
  const at = (s: number): RailPoint => {
    const sc = Math.max(0, Math.min(length, s));
    let i = starts.length - 1;
    while (i > 0 && starts[i] > sc) i--;
    const seg = segments[i];
    const u = lengths[i] > 0 ? (sc - starts[i]) / lengths[i] : 0;
    if (seg.kind === 'line') {
      const dx = seg.x1 - seg.x0;
      const dz = seg.z1 - seg.z0;
      const len = Math.hypot(dx, dz) || 1;
      return { x: seg.x0 + dx * u, z: seg.z0 + dz * u, tx: dx / len, tz: dz / len };
    }
    const a = seg.a0 + (seg.a1 - seg.a0) * u;
    const dir = Math.sign(seg.a1 - seg.a0);
    return {
      x: seg.cx + seg.r * Math.cos(a),
      z: seg.cz + seg.r * Math.sin(a),
      tx: -Math.sin(a) * dir,
      tz: Math.cos(a) * dir,
    };
  };
  const points = (step = 1): RailPoint[] => {
    const n = Math.max(1, Math.ceil(length / step));
    return Array.from({ length: n + 1 }, (_, i) => at((length * i) / n));
  };
  return { length, starts, at, points };
}

const HARBOUR_PATH = makeRailPath(HARBOUR_RAIL_SEGMENTS);
const SEG_STARTS = HARBOUR_PATH.starts;
export const HARBOUR_RAIL_LENGTH = HARBOUR_PATH.length;

/** Arc length where the old siding ends and the curve onto the quay begins (x 84). */
export const HARBOUR_RAIL_S_CURVE = SEG_STARTS[1];
/** Arc length where the line reaches the quay straight (end of segment 2). */
export const HARBOUR_RAIL_S_QUAY = SEG_STARTS[2];
/** Arc length where the line enters the wharf mouth (start of segment 4). */
export const HARBOUR_RAIL_S_MOUTH = SEG_STARTS[3];

export interface RailPoint {
  x: number;
  z: number;
  /** Unit tangent in the direction of increasing s (towards the wharf end). */
  tx: number;
  tz: number;
}

/** Point and tangent at arc length s (clamped to the line). */
export const harbourRailAt = HARBOUR_PATH.at;

/** Centreline points every `step` metres, both ends included. */
export const harbourRailPoints = HARBOUR_PATH.points;

const BUMP_BOX = { xMin: 82, xMax: WHARF_BUFFER_X + 1, zMin: HARBOUR_SIDING_Z - 1, zMax: WHARF_TRACK_Z + 1.5 };
const BUMP_POINTS = harbourRailPoints(0.5).filter((p) => p.x >= 84);

/**
 * Extra wheel bump (m) within a few centimetres of either rail where the line is laid flush in the quay
 * setts and the wharf planks (x >= 84). 0 elsewhere. Cheap: a box test, then the nearest 0.5 m sample.
 */
export function harbourRailBumpAt(x: number, z: number): number {
  if (x < BUMP_BOX.xMin || x > BUMP_BOX.xMax || z < BUMP_BOX.zMin || z > BUMP_BOX.zMax) return 0;
  let best = Infinity;
  let bp: RailPoint | null = null;
  for (let i = 0; i < BUMP_POINTS.length; i++) {
    const p = BUMP_POINTS[i];
    const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
    if (d < best) {
      best = d;
      bp = p;
    }
  }
  if (!bp || best > 1.2 * 1.2) return 0;
  // Signed distance across the track (normal = tangent turned 90 degrees).
  const across = Math.abs((x - bp.x) * -bp.tz + (z - bp.z) * bp.tx);
  const fromRail = Math.abs(across - NZR_HALF_GAUGE);
  return fromRail < 0.09 ? 0.02 : 0;
}

/** The shunter's travel range in arc length (of the engine's centre). Race: the yard only (the quay and wharf
 * mouth are the circuit). The train is SHUNTER_CONSIST (src/sim/railStock.ts): engine first, wagons behind. */
export function shunterRange(race: boolean): { sMin: number; sMax: number } {
  // The last wagon's rear buffer stays 0.6 m clear of the west buffer stop.
  const sMin = SHUNTER_REAR_REACH + 0.6;
  // Race: the engine's front buffer stops where the siding meets the curve (x 84), short of the quay road.
  // Otherwise it eases to a stop 0.25 m short of the wharf buffer stop.
  const sMax = race ? HARBOUR_RAIL_S_CURVE - SHUNTER_LOCO_BOX.front : HARBOUR_RAIL_LENGTH - SHUNTER_LOCO_BOX.front - 0.25;
  return { sMin, sMax };
}

/** Walking-pace shunting: the train eases to a stop at each end of its range (max about 1.5 m/s). */
export function shunterArcLength(elapsed: number, race: boolean): number {
  const { sMin, sMax } = shunterRange(race);
  const mid = (sMin + sMax) * 0.5;
  const amp = (sMax - sMin) * 0.5;
  const w = 1.5 / Math.max(1, amp);
  return mid + amp * Math.sin(elapsed * w - Math.PI / 2);
}

/** Plan box of the engine (car footprint convention: front/rear along the heading). */
export const SHUNTER_LOCO_BOX = SHUNTER_BOXES[0];
export { SHUNTER_BOXES, SHUNTER_OFFSETS };

/** QA: the clock time (rising half) at which shunterArcLength gives s, to place the train for a check. */
export function shunterTimeFor(s: number, race: boolean): number {
  const { sMin, sMax } = shunterRange(race);
  const mid = (sMin + sMax) * 0.5;
  const amp = (sMax - sMin) * 0.5;
  const w = 1.5 / Math.max(1, amp);
  const u = Math.max(-1, Math.min(1, (s - mid) / Math.max(1e-6, amp)));
  return (Math.asin(u) + Math.PI / 2) / w;
}
