/**
 * C-014, C-015: what the Model T's two axles do to the road in one tick.
 *
 * One rule. Each axle asks for the sideways force that would take out its own slip by the end of the tick, and gets at most
 * grip x load, shared with whatever driving or braking it is doing (the friction circle). While both axles get what they ask
 * for, the car follows its front wheels exactly, on any road. When the front falls short the car runs wide; when the rear does,
 * its tail comes round. There is no separate skid model; one help for the driver, marked below, slows a spin.
 *
 * Energy. A tyre's force stands square to the way its wheel rolls, and always against its slip, so tyres can only take energy
 * out of the car. The backward part of that force is what slows a car pushed through a corner on full lock. Only the engine, a
 * slope, the wind or a blow can put energy in.
 *
 * Which way the wheels roll. The front ones point where they are steered. The game has always turned the car about its middle,
 * not about its rear axle, so the rear wheels count as rolling true along whatever circle the car is on, down to the tightest
 * circle its steering allows. A car spinning faster than that is dragging its tail. Locked rear wheels do not roll at all: they
 * drag against wherever the tail is going.
 *
 * The car's frame: u forward, v to the left, yaw rate positive to the left. SI units. No state, no three.js.
 */
export interface AxleCar {
  massKg: number;
  yawInertia: number;
  /** Distance from the centre of mass to each axle. */
  frontArm: number;
  rearArm: number;
  /** 1 / radius of the tightest circle the steering allows. */
  maxCurvature: number;
  /** How fast a spin beyond the steered circle dies away in a slide, 1/s. */
  spinDamping: number;
}

export interface TyreInput {
  u: number;
  v: number;
  yawRate: number;
  /** Where the car would be by the end of the tick if the tyres could do anything asked of them. */
  wantedV: number;
  wantedYawRate: number;
  /** 1 / radius of the circle the front wheels point round. */
  steerCurvature: number;
  /** Sideways push from outside (wind), N. */
  sideForce: number;
  /** Grip x load of each axle, N. */
  frontMax: number;
  rearMax: number;
  /** What the rear axle is asked for along the car (drive or brake), at most rearMax. While locked, `lockedRear.drag` replaces it. */
  rearLong: number;
  /** Set while the rear wheels are locked: the drag of the sliding tyres, and the little side hold they keep, N. */
  lockedRear: { drag: number; sideHold: number } | null;
}

export interface TyreResult {
  u: number;
  v: number;
  yawRate: number;
  /** Force of each axle, sideways and drive or brake together, as a share of its grip x load: never above 1. */
  frontUse: number;
  rearUse: number;
  /** How fast each axle's tyres are sliding across the road, m/s. */
  frontSlide: number;
  rearSlide: number;
}

const limit = (f: number, max: number) => Math.max(-max, Math.min(max, f));

export function solveTyres(car: AxleCar, t: TyreInput, dt: number): TyreResult {
  const { massKg: m, yawInertia: I, frontArm: a, rearArm: b } = car;
  const { u, v, lockedRear } = t;
  /** An axle left alone would end the tick slipping by `free`: it never asks to slip more than that, nor past rolling true. */
  const within = (rolling: number, free: number, target: number) =>
    Math.max(Math.min(rolling, free), Math.min(Math.max(rolling, free), target));
  const wantedV = within(0, v - u * t.yawRate * dt + (t.sideForce * dt) / m, t.wantedV);

  // Both axles together: the forces that give exactly the wanted motion. Half the sideways force acts before the car has turned
  // and half after, so a steady bend costs no speed.
  const turn = t.wantedYawRate * dt;
  const sideNeed = (((wantedV - v * Math.cos(turn) + u * Math.sin(turn)) / (1 + Math.cos(turn))) * 2 * m) / dt - t.sideForce;
  const yawNeed = (I * (t.wantedYawRate - t.yawRate)) / dt;
  let front = (b * sideNeed + yawNeed) / (a + b);
  let rear = (a * sideNeed - yawNeed) / (a + b);

  const tail = v - b * t.yawRate;
  const tailSpeed = Math.max(0.5, Math.hypot(u, tail));
  const lockedMax = lockedRear ? Math.max(lockedRear.sideHold, (lockedRear.drag * Math.abs(tail)) / tailSpeed) : 0;

  // The circle the rear wheels roll round, as yaw rate / speed.
  const rearCurvature = lockedRear ? 0 : limit(t.yawRate / (Math.abs(u) > 1e-3 ? u : 1e-3), car.maxCurvature);
  const spinning = !lockedRear && Math.abs(t.yawRate) > Math.abs(u) * car.maxCurvature + 1e-3;

  // Each axle's friction circle, counting the part of its sideways force that points along the car.
  const frontMax = t.frontMax / Math.hypot(1, a * t.steerCurvature);
  // Asked for too much, a rolling rear wheel loses drive and side hold alike: the share of both that it gives.
  const rearShare = (side: number) =>
    Math.min(1, t.rearMax / Math.max(1e-6, Math.hypot(t.rearLong + side * b * rearCurvature, side)));
  let share = lockedRear ? 1 : rearShare(rear);

  let sliding = false;
  if (lockedRear || spinning || Math.abs(front) > frontMax || share < 1) {
    // An axle is past its limit: each now looks after its own slip with what it has, knowing what the other gives.
    // ask(): the force that brings (v - arm x yaw rate) to `target` this tick, for an axle `arm` behind the middle whose wheels
    // roll true at `rolling`.
    const ask = (arm: number, lever: number, rolling: number, target: number, other: number, otherLever: number) => {
      const k = u * dt + arm;
      const free = v + (dt * (other + t.sideForce)) / m - k * (t.yawRate + (dt * otherLever * other) / I);
      return (within(rolling, free, target) - free) / (dt / m - (k * dt * lever) / I);
    };
    const frontTarget = wantedV + a * t.wantedYawRate;
    const rearArm = lockedRear || spinning ? b : 0;
    const rearRolling = spinning ? -b * rearCurvature * u : 0;
    const rearTarget = lockedRear ? 0 : wantedV + rearRolling;
    for (let sweep = 0; sweep < 4; sweep++) {
      front = limit(ask(-a, a, a * t.steerCurvature * u, frontTarget, rear, -b), frontMax);
      const wanted = ask(rearArm, -b, rearRolling, rearTarget, front, a);
      share = lockedRear ? 1 : rearShare(wanted);
      rear = lockedRear ? limit(wanted, lockedMax) : wanted * share;
    }
    sliding = true;
  }

  // Along the car: drive or brake left over from the solve, and the backward part of each axle's sideways force.
  const asked = t.rearLong;
  const given = lockedRear ? (-lockedRear.drag * u) / tailSpeed : asked * share;
  const along = given - asked - front * a * t.steerCurvature + rear * b * rearCurvature;

  let yawRate = t.yawRate + (dt * (a * front - b * rear)) / I;
  if (sliding) {
    // The one thing here that is not a tyre force: a spin faster than the front wheels point dies away, so that a tail that comes
    // round can be caught. It takes no more out of the spin than the two axles could at full grip, and it never adds any.
    const pointed = u * t.steerCurvature;
    const caught = Math.max(Math.min(0, pointed), Math.min(Math.max(0, pointed), yawRate));
    const excess = yawRate - caught;
    yawRate -= limit(excess * (1 - Math.exp(-car.spinDamping * dt)), (dt * (a * frontMax + b * t.rearMax)) / I);
  }
  const half = (dt * (front + rear + t.sideForce)) / (2 * m);
  const cos = Math.cos(yawRate * dt);
  const sin = Math.sin(yawRate * dt);
  const uPushed = u + (along * dt) / m;
  const uAfter = uPushed * cos + (v + half) * sin;
  const vAfter = (v + half) * cos - uPushed * sin + half;
  const rearTurn = lockedRear || spinning ? yawRate - rearCurvature * uAfter : 0;
  return {
    u: uAfter,
    v: vAfter,
    yawRate,
    frontUse: Math.abs(front) / Math.max(1, frontMax),
    rearUse: Math.hypot(given + rear * b * rearCurvature, rear) / Math.max(1, t.rearMax),
    frontSlide: Math.abs(vAfter + a * (yawRate - t.steerCurvature * uAfter)),
    rearSlide: Math.abs(vAfter - b * rearTurn),
  };
}
