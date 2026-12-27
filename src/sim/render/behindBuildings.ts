/**
 * What a building hides (C-165). Plain numbers, no three.js.
 *
 * The rule is exact, not a guess: everything a convex body hides from the eye is itself a convex region. So if the lines from the eye to
 * all eight corners of a box go through one and the same building, nothing inside that box can be seen. Two buildings that hide a corner
 * each do not count, because there may be a gap between them.
 */
import { localX, localZ, type StreetFrame } from '../streetFrame';

export interface Block {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Of a building in a slanting street: its walls run along the street. */
  frame?: StreetFrame;
}

/** Does the straight line from a to b go through the block? Stopping at its surface does not count, nor does starting inside it. */
function passesThrough(s: Block, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  let from = 0;
  let to = 1;
  for (const [a, b, lo, hi] of [[ax, bx, s.minX, s.maxX], [ay, by, s.minY, s.maxY], [az, bz, s.minZ, s.maxZ]] as const) {
    const run = b - a;
    if (Math.abs(run) < 1e-9) {
      if (a <= lo || a >= hi) return false;
      continue;
    }
    const t0 = (lo - a) / run;
    const t1 = (hi - a) / run;
    from = Math.max(from, Math.min(t0, t1));
    to = Math.min(to, Math.max(t0, t1));
    if (from >= to) return false;
  }
  return from > 0 && to < 1;
}

/** The building that hides the whole box from the eye, or -1. `guess` is tried first: what hid a thing a moment ago mostly still does. */
export function hiddenBehind(solids: readonly Block[], ex: number, ey: number, ez: number, box: Block, guess = -1): number {
  const hides = (s: Block) => {
    const f = s.frame;
    const [ax, az] = [localX(f, ex, ez), localZ(f, ex, ez)];
    for (let c = 0; c < 8; c++) {
      const x = c & 1 ? box.maxX : box.minX;
      const z = c & 4 ? box.maxZ : box.minZ;
      if (!passesThrough(s, ax, ey, az, localX(f, x, z), c & 2 ? box.maxY : box.minY, localZ(f, x, z))) return false;
    }
    return true;
  };
  if (guess >= 0 && hides(solids[guess])) return guess;
  for (let i = 0; i < solids.length; i++) if (i !== guess && hides(solids[i])) return i;
  return -1;
}
