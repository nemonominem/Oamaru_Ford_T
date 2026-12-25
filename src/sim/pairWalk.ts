// Two people walking up and down a stretch of road side by side, as plain numbers: where each is after so many seconds of walking.
// PAIRS (roster.ts) says who and where; company.ts stops the clock while they stand and watch the car.

/** A stretch of road along x. */
export interface Walk {
  fromX: number;
  toX: number;
  z: number;
  speedMps: number;
  /** Standing at each end, turning round in the last of it. */
  restSec: number;
}

const TURN_SEC = 1.4;

/** `t` seconds into the walk. `aside` moves one of them off the line, towards +z, so they walk abreast and never swap sides. */
export function walkAt(walk: Walk, t: number, aside: number): { x: number; z: number; yaw: number; walking: boolean } {
  const length = walk.toX - walk.fromX;
  const legSec = length / walk.speedMps;
  const halfSec = legSec + walk.restSec;
  const round = ((t % (2 * halfSec)) + 2 * halfSec) % (2 * halfSec);
  const back = round >= halfSec;
  const inHalf = back ? round - halfSec : round;
  const u = Math.min(1, inHalf / legSec);
  // They turn towards the road, through +z, whichever way they came.
  const turned = Math.min(1, Math.max(0, (inHalf - halfSec + TURN_SEC) / TURN_SEC));
  const yaw = (Math.PI / 2) * (1 - 2 * turned) * (back ? -1 : 1);
  return { x: back ? walk.toX - length * u : walk.fromX + length * u, z: walk.z + aside, yaw, walking: u < 1 };
}
