// U-054: how people on foot meet the player's car.
//
// Two rules, kept here as plain functions so the sim tests can check them without a renderer:
// 1. A person who walks or runs at the car stops at the car's side, a little outside its body,
//    instead of walking into it (grudge chasers in kiwi-grudge-night used to run straight in).
// 2. A person on foot never pushes the car about. The car is pushed back only when it is the one
//    driving into the person; when the person walks into a slow or stopped car, the person
//    staggers back and the car stays where it is.
// 3. Two people are never on one spot (C-186): whoever leaves his own beat gives way to everybody else.

import { keepFigureOutsideCar, type CarPose } from './carFootprint';

/** Gap a person on foot keeps from the car's body. Wider than the soft-contact radius so no contact fires. */
export const PEDESTRIAN_STANDOFF_M = 0.55;

/**
 * Moves a point to the outside of the car's body grown by `margin`, along the nearest side.
 * Returns the same point when it is already outside. Same rule as every other figure (C-123).
 */
export function keepOutsideCar(
  px: number,
  pz: number,
  car: CarPose,
  margin = PEDESTRIAN_STANDOFF_M
): { x: number; z: number; moved: boolean } {
  return keepFigureOutsideCar(px, pz, 0, car, margin);
}

/**
 * One frame of a person running at the car: moves at most `speed * dt` towards it and never
 * closer than the car's body plus the standoff gap.
 */
export function stepChaserTowardCar(
  px: number,
  pz: number,
  car: CarPose,
  speed: number,
  dt: number
): { x: number; z: number; atCar: boolean } {
  const toX = car.x - px;
  const toZ = car.z - pz;
  const len = Math.hypot(toX, toZ) || 1;
  const stepLen = Math.min(len, Math.max(0, speed) * dt);
  const nx = px + (toX / len) * stepLen;
  const nz = pz + (toZ / len) * stepLen;
  const kept = keepOutsideCar(nx, nz, car);
  return { x: kept.x, z: kept.z, atCar: kept.moved };
}

/**
 * One frame of a person walking back to a point (their place on the footpath) at walking speed.
 * Returns `arrived` once within 0.3 m, so the caller can hand them back to their footpath walk.
 */
export function stepWalkerToward(
  px: number,
  pz: number,
  tx: number,
  tz: number,
  speed: number,
  dt: number
): { x: number; z: number; arrived: boolean } {
  const dx = tx - px;
  const dz = tz - pz;
  const len = Math.hypot(dx, dz);
  const stepLen = Math.max(0, speed) * dt;
  if (len <= 0.3 || len <= stepLen) return { x: tx, z: tz, arrived: true };
  return { x: px + (dx / len) * stepLen, z: pz + (dz / len) * stepLen, arrived: false };
}

/** What two people keep between them, middle to middle: shoulder to shoulder. */
export const PERSON_GAP_M = 0.62;

/**
 * The point `x, z`, reached this tick from `fromX, fromZ`, moved out of everybody else's place by at most `reach` metres. Somebody who stands
 * in the way is passed on one side, so that a crowd spreads round the car instead of queueing behind the first.
 */
export function giveWay(x: number, z: number, fromX: number, fromZ: number, others: Iterable<{ x: number; z: number }>, self: unknown, reach: number): { x: number; z: number } {
  let outX = x;
  let outZ = z;
  const goX = x - fromX;
  const goZ = z - fromZ;
  const go = Math.hypot(goX, goZ);
  for (const other of others) {
    if (other === self) continue;
    const dx = outX - other.x;
    const dz = outZ - other.z;
    const apart = Math.hypot(dx, dz);
    if (apart >= PERSON_GAP_M) continue;
    // Unit vector away from the other; from the very same spot, to the side of the way he goes.
    const [awayX, awayZ] = apart > 1e-3 ? [dx / apart, dz / apart] : go > 1e-6 ? [goZ / go, -goX / go] : [1, 0];
    outX += awayX * (PERSON_GAP_M - apart);
    outZ += awayZ * (PERSON_GAP_M - apart);
    if (go > 1e-6 && -(awayX * goX + awayZ * goZ) / go > 0.7) {
      outX += goZ;
      outZ -= goX;
    }
  }
  const by = Math.hypot(outX - x, outZ - z);
  const share = by > reach ? reach / by : 1;
  return { x: x + (outX - x) * share, z: z + (outZ - z) * share };
}

/** How far ahead and behind somebody on a footpath minds others, and the most they leave their line, m. */
const MINDS = { ahead: 3.6, behind: 0.4, aside: 1.15 };
/** Nobody further off than this along either axis can matter to sidestep(): asked first, because it is asked of the whole town. */
const MINDS_WITHIN_M = Math.hypot(MINDS.ahead, MINDS.aside + PERSON_GAP_M) + 0.01;

/**
 * How far to the right of their line (minus = left) somebody at `x, z` who walks towards the unit vector `dirX, dirZ` should go to pass everybody
 * near it, where `free` lets them: near their line and near `now`, how far aside they are already, so that nobody changes sides halfway; else to the
 * right, as two who meet then part. The line is where they would be
 * without stepping aside. With no clear way they squeeze through where it is widest.
 */
export function sidestep(x: number, z: number, dirX: number, dirZ: number, others: Iterable<{ x: number; z: number }>, self: unknown, free: (x: number, z: number) => boolean, now: number): number {
  const aside: number[] = [];
  for (const other of others) {
    if (other === self) continue;
    const dx = other.x - x;
    if (dx > MINDS_WITHIN_M || dx < -MINDS_WITHIN_M) continue;
    const dz = other.z - z;
    if (dz > MINDS_WITHIN_M || dz < -MINDS_WITHIN_M) continue;
    const ahead = dx * dirX + dz * dirZ;
    if (ahead > MINDS.ahead || ahead < -MINDS.behind) continue;
    // Right of somebody who faces +z is -x.
    const right = -dx * dirZ + dz * dirX;
    if (Math.abs(right) < MINDS.aside + PERSON_GAP_M) aside.push(right);
  }
  if (aside.length === 0) return 0;
  const open = (by: number) => Math.abs(by) <= MINDS.aside && (by === 0 || free(x - dirZ * by, z + dirX * by));
  const room = (by: number) => Math.min(...aside.map((a) => Math.abs(a - by)));
  const ways = [0, MINDS.aside, -MINDS.aside, ...aside.flatMap((a) => [a + PERSON_GAP_M, a - PERSON_GAP_M])].filter(open);
  const clear = ways.filter((by) => room(by) > PERSON_GAP_M - 1e-6);
  if (clear.length === 0) return ways.reduce((best, by) => (room(by) > room(best) + 0.05 ? by : best), 0);
  const cost = (by: number) => Math.abs(by) + 1.5 * Math.abs(by - now) - 0.05 * Math.sign(by);
  return clear.reduce((best, by) => (cost(by) < cost(best) ? by : best));
}

/** Within this distance of the car's middle a chaser who cannot get nearer stands where he is: a second row, not a scrum. */
const SECOND_ROW_M = 4.5;

/** One tick of a person running at the car among others: stepChaserTowardCar(), giving way to everybody and still outside the car. */
export function stepChaserInCrowd(
  self: { x: number; z: number },
  car: CarPose,
  speed: number,
  dt: number,
  others: readonly { x: number; z: number }[],
  reach: number
): { x: number; z: number } {
  const want = stepChaserTowardCar(self.x, self.z, car, speed, dt);
  const by = giveWay(want.x, want.z, self.x, self.z, others, self, reach);
  const next = keepOutsideCar(by.x, by.z, car);
  const away = Math.hypot(self.x - car.x, self.z - car.z);
  if (away > SECOND_ROW_M) return next;
  const nearer = away - Math.hypot(next.x - car.x, next.z - car.z);
  const crowded = others.some((o) => o !== self && Math.hypot(o.x - self.x, o.z - self.z) < 0.85 * PERSON_GAP_M);
  const inCar = keepOutsideCar(self.x, self.z, car).moved;
  return nearer < 0.3 * speed * dt && !crowded && !inCar ? { x: self.x, z: self.z } : next;
}

/**
 * Share of the soft-contact penetration that moves the car. People on foot move the car only
 * while the car itself is moving into them (closing speed above 0.05 m/s and the car above
 * 0.15 m/s), so even a creeping car still meets a solid person; a person walking into a stopped
 * car moves nothing. Cyclists and animals keep the old shares.
 */
export function softContactCarPush(
  kind: string,
  relNormalSpeed: number,
  carSpeedMps: number
): number {
  if (kind === 'pedestrian') {
    const carDrivesIn = relNormalSpeed < -0.05 && carSpeedMps > 0.15;
    return carDrivesIn ? 0.36 : 0;
  }
  return kind === 'cyclist' ? 0.58 : 0.36;
}
