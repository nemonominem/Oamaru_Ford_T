// Where the hub of a drawn wheel is, so that its tyre stands on the drawn ground. Plain numbers, no three.js.
//
//   car's pose (physics.ts)  +  drawn ground (terrain.ts)  ->  hub height in the car's frame  ->  the wheels of the rig
//
// The body floats on its springs and leans with the slope; a wheel does neither, it lies on the road. So the hub is worked
// out from the ground under it and not from the springs, which only say how far it can go. The ground is felt in three
// places along the tread, because a round tyre meets a kerb before its hub is over it and climbs it, not jumps it.

export interface CarPose { x: number; y: number; z: number; pitch: number; yaw: number; roll: number }

export const WHEEL_CONTACT = {
  /** How far a loaded tyre is pressed flat, metres. */
  squash: 0.006,
  /** Travel of the springs from the hub's place on level ground, metres: hanging free, and up against the frame. */
  droop: 0.15,
  bump: 0.16,
  /** The feelers fore and aft of the hub, as a share of the wheel's radius. */
  feelers: [-0.5, 0, 0.5],
} as const;

/** Height of the hub in the car's frame for a wheel at `side` (+ left) and `ahead` metres from the car's origin. */
export function hubHeight(car: CarPose, wheelRadius: number, side: number, ahead: number, ground: (x: number, z: number) => number): number {
  const [sp, cp, sy, cy, sr, cr] = [Math.sin(car.pitch), Math.cos(car.pitch), Math.sin(car.yaw), Math.cos(car.yaw), Math.sin(car.roll), Math.cos(car.roll)];
  // The car's axes in the world for the order yaw, pitch, roll (three.js 'YXZ').
  const left = [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr];
  const up = [-cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr];
  const ahd = [sy * cp, -sp, cy * cp];
  const at = (i: number, h: number) => left[i] * side + up[i] * h + ahd[i] * ahead;
  const x = car.x + at(0, wheelRadius);
  const z = car.z + at(2, wheelRadius);
  let rest = -Infinity;
  for (const share of WHEEL_CONTACT.feelers) {
    const s = share * wheelRadius;
    rest = Math.max(rest, ground(x + sy * s, z + cy * s) + Math.sqrt(wheelRadius ** 2 - s * s) * Math.sqrt(1 - left[1] ** 2));
  }
  const hub = (rest - WHEEL_CONTACT.squash - car.y - at(1, 0)) / up[1];
  return Math.min(wheelRadius + WHEEL_CONTACT.bump, Math.max(wheelRadius - WHEEL_CONTACT.droop, hub));
}
