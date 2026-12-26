// The change of seats after Arthur's lesson: the player steps down from the back seat and walks round the bonnet to the wheel,
// their partner steps down behind them and gets in at the front, and Arthur steps down on his own side and waves. Plain numbers in
// the Ford's chassis frame (metres, +X left, +Z ahead); modelTGeometry.ts draws the player and Arthur, company.ts the partner,
// arthurTour.ts runs the clock.

/** Way on foot, corner by corner. */
const PLAYER_WAY = [[0.98, -1.0], [1.12, -0.2], [1.2, 1.2], [0.95, 1.95], [0, 2.2], [-0.95, 1.95], [-1.2, 1.2], [-1.12, 0.2], [-1.02, -0.3]] as const;
const PARTNER_WAY = [[0.98, -1.0], [1.02, -0.65], [0.98, -0.25]] as const;
/** Arthur, from the driver's door to the kerb. */
const ARTHUR_WAY = [[-0.92, -0.35], [-1.55, -0.05], [-2.15, 0.35]] as const;
/** He has all the time in the world: an easy walk, then a turn back to the driver's seat. */
const ARTHUR_PACE_MPS = 0.9;
const ARTHUR_TURN_SEC = 0.6;
/** A brisk walk; Arthur is waiting. */
const PACE_MPS = 1.5;
/** The player is clear of the rear door by then. */
const PARTNER_LEAVES_SEC = 1.6;

export interface OnFoot {
  x: number;
  z: number;
  yaw: number;
  /** Covered since setting out; the legs go by it (skinnedFigure.ts, walk()). */
  walkedM: number;
}

type Way = readonly (readonly [number, number])[];
/** The way as many short steps on a smooth curve through its corners, each with the ground covered so far. */
function measure(way: Way) {
  const at = (i: number) => way[Math.min(way.length - 1, Math.max(0, i))];
  const out = [{ x: way[0][0] as number, z: way[0][1] as number, m: 0 }];
  for (let i = 0; i < way.length - 1; i++) {
    for (let k = 1; k <= 12; k++) {
      const u = k / 12;
      const on = (axis: 0 | 1) => {
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)].map((p) => p[axis]);
        return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3);
      };
      const last = out[out.length - 1];
      const x = on(0), z = on(1);
      out.push({ x, z, m: last.m + Math.hypot(x - last.x, z - last.z) });
    }
  }
  return out;
}
const PLAYER = measure(PLAYER_WAY);
const PARTNER = measure(PARTNER_WAY);
const ARTHUR = measure(ARTHUR_WAY);
const lengthOf = (way: typeof PLAYER) => way[way.length - 1].m;

export const SEAT_SWAP_SEC = lengthOf(PLAYER) / PACE_MPS;
const PARTNER_IN_SEC = PARTNER_LEAVES_SEC + lengthOf(PARTNER) / PACE_MPS;

function along(way: typeof PLAYER, m: number): OnFoot {
  const walkedM = Math.min(lengthOf(way), Math.max(0, m));
  const i = Math.max(1, way.findIndex((p) => p.m >= walkedM));
  const [a, b] = [way[i - 1], way[i]];
  const u = (walkedM - a.m) / (b.m - a.m);
  const facing = (p: number) => {
    const q = Math.min(way.length - 1, Math.max(1, p));
    return Math.atan2(way[q].x - way[q - 1].x, way[q].z - way[q - 1].z);
  };
  const turn = facing(i + 1) - facing(i);
  return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, yaw: facing(i) + Math.atan2(Math.sin(turn), Math.cos(turn)) * u, walkedM };
}

/** `t` runs from 0 to 1 over SEAT_SWAP_SEC. */
export const playerOnFoot = (t: number): OnFoot => along(PLAYER, t * lengthOf(PLAYER));

/** `arrived`: on the kerb, waving. */
export function arthurSteppingOut(t: number): OnFoot & { arrived: boolean } {
  const sec = t * SEAT_SWAP_SEC;
  const place = along(ARTHUR, sec * ARTHUR_PACE_MPS);
  const sinceSec = sec - lengthOf(ARTHUR) / ARTHUR_PACE_MPS;
  if (sinceSec <= 0) return { ...place, arrived: false };
  const [doorX, doorZ] = ARTHUR_WAY[0];
  const turn = Math.atan2(doorX - place.x, doorZ - place.z) - place.yaw;
  return { ...place, yaw: place.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, sinceSec / ARTHUR_TURN_SEC), arrived: true };
}

export function partnerInSwap(t: number): { at: 'back' | 'front' } | { at: 'foot'; place: OnFoot } {
  const sec = t * SEAT_SWAP_SEC;
  if (sec < PARTNER_LEAVES_SEC) return { at: 'back' };
  if (sec >= PARTNER_IN_SEC) return { at: 'front' };
  return { at: 'foot', place: along(PARTNER, (sec - PARTNER_LEAVES_SEC) * PACE_MPS) };
}
