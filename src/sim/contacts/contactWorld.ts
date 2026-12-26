/**
 * C-098: the one door between the game and whatever works out its crashes.
 *
 * Two answers exist today:
 *   'rapier' (the default)   rapierWorld.ts solves walls, posts, vehicles and loose props together
 *   none (the fallback)      the hand-written rules: walls and posts inside physics.ts, everything else in trafficContacts.ts;
 *                            used until Rapier has loaded, if it fails, and with ?contacts=builtin
 * The game may change from none to a world, or back, between any two ticks: a world holds nothing about the car.
 *
 * Our own Model T stays in charge of the driving in both: engine, gears, brakes and tyres set the car's speed for the
 * tick, and the contact world only says where that speed leads when something solid is in the way. People and animals
 * keep today's rules in both (trafficContacts.ts), so nobody becomes a rag doll.
 *
 * No DOM, no three.js.
 */
import { carPenetration, type CarPose } from '../carFootprint';
import { isLivingActor, resolveTrafficContacts, type TrafficContactHooks } from '../trafficContacts';
import type { DynamicObstacle } from '../oamaruTraffic';
import type { TrialMode, VehicleState } from '../types';

export type ContactEngineId = 'builtin' | 'rapier';

/** What a tick's hardest wall, post or world-edge hit was (same record physics.ts keeps for its own hits, C-102). */
export interface StaticHit {
  touched: boolean;
  label: string;
  speedLostMps: number;
}

/**
 * How far a struck vehicle has been pushed off the line its driver was following, and how fast it is still going. A vehicle on
 * the circuit hands the distance and any lost speed over to its driver every tick (settleShove), so its line is always where
 * its body is; what stays here is the spin, the sideways slide and whatever the line cannot take.
 */
export interface Shove {
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  yawRate: number;
  /** Seconds since the last blow in which the driver is still gathering himself. */
  shakenSec: number;
}

export const noShove = (): Shove => ({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0, yawRate: 0, shakenSec: 0 });

/** After a blow a driver is shaken this long, and picks up speed no faster than a 1914 car can. */
export const SHAKEN_SEC = 3;
export const SHAKEN_ACCEL_MPS2 = 1.5;

/**
 * Speed a blow has taken from a vehicle along its own heading belongs to its driver, who must build it up again; left in the
 * shove it would be won back at once by an engine that pushes without limit. Returns the driver's new speed.
 */
export function takeLostSpeed(s: Shove, yaw: number, speedMps: number): number {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const lost = Math.min(speedMps, Math.max(0, -(s.vx * fx + s.vz * fz)));
  s.vx += lost * fx;
  s.vz += lost * fz;
  return speedMps - lost;
}

/** Where one part of a loose prop is now: centre of the part and its rotation, for the renderer. */
export interface LoosePropPose {
  id: string;
  part: number;
  /** False until something has knocked it: the mesh then stays exactly as the world drew it. */
  moved: boolean;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

/** Called by physics.ts in place of its own wall and post code. */
export interface CarMover {
  /**
   * Move the car for one tick from (state.x, state.z, startYaw) with the velocities the driving model has just set, and
   * write back where it ends up and how fast it is going.
   */
  moveCar(state: VehicleState, startYaw: number, dt: number, trialMode: TrialMode): StaticHit;
}

export interface ContactWorld extends CarMover {
  readonly id: ContactEngineId;
  /** Before the car's tick: the vehicles and casks around it. */
  beginTick(obstacles: readonly DynamicObstacle[], hooks: TrafficContactHooks): void;
  /** How deep the car stands in a wall or a fixed post there, in metres; 0 when it is clear. */
  depthInFixed(car: CarPose, trialMode: TrialMode): number;
  /** Every loose prop part, moved or not. The array is reused. */
  loosePropPoses(): readonly LoosePropPose[];
  /** Everything a replay needs, as plain JSON. */
  capture(): unknown;
  /** Props back where the town put them (a scene was loaded). Shoves belong to the traffic: see clearShoves(). */
  reset(): void;
  restore(saved: unknown): void;
  dispose(): void;
}

/**
 * One tick of the car and all it touches. `stepCar` runs the driving model, handing it the contact world when there is one.
 * The only place that knows both ways, used by the game, the tests and the trial's scenes alike.
 *
 * `onWorldFailed`: a world that breaks down mid-drive must not take the game with it. The caller drops it and the next tick
 * runs on the built-in rules; without a handler the error goes through.
 */
export function tickCarAndContacts(
  world: ContactWorld | null,
  state: VehicleState,
  obstacles: readonly DynamicObstacle[],
  hooks: TrafficContactHooks,
  stepCar: (mover?: CarMover) => void,
  onWorldFailed?: (err: unknown) => void
): void {
  if (!world) {
    stepCar();
    resolveTrafficContacts(state, obstacles, hooks);
    return;
  }
  let mode: TrialMode = 'pre-race';
  const mover: CarMover = {
    moveCar: (s, startYaw, dt, trialMode) => {
      mode = trialMode;
      return world.moveCar(s, startYaw, dt, trialMode);
    },
  };
  try {
    world.beginTick(obstacles, hooks);
    stepCar(mover);
  } catch (err) {
    if (!onWorldFailed) throw err;
    onWorldFailed(err);
    return;
  }
  const { x, z } = state;
  resolveTrafficContacts(state, obstacles, hooks, 'living');
  // C-161: people and animals are met after the solve, so their share of a touch may not put the car where the solve would
  // not let it go. A race horse walking on behind a car that stood at the memorial used to press it half a metre into the stone.
  if (state.x === x && state.z === z) return;
  // C-178: the same for vehicles. The keeper at the level crossing used to press a car running beside a train into the wagon.
  const solved = { x, z, yaw: state.yaw, vehicle: state.vehicle };
  const deeperIn = (depth: (car: CarPose) => number): boolean => {
    const pressed = depth(state);
    return pressed > 0 && pressed > depth(solved);
  };
  if (deeperIn((car) => world.depthInFixed(car, mode)) || deeperIn((car) => depthInVehicles(car, obstacles))) {
    state.x = x;
    state.z = z;
  }
}

/** How deep the car stands in the vehicle, train or standing horse it is deepest in, in metres; 0 when it is clear of them all. */
function depthInVehicles(car: CarPose, obstacles: readonly DynamicObstacle[]): number {
  let deepest = 0;
  for (const o of obstacles) {
    if (!o.box || o.radius <= 0 || isLivingActor(o) || Math.abs(o.x - car.x) > 9 || Math.abs(o.z - car.z) > 9) continue;
    deepest = Math.max(deepest, carPenetration(car, { kind: 'box', x: o.x, z: o.z, yaw: o.yaw ?? 0, shape: o.box }).depth);
  }
  return deepest;
}
