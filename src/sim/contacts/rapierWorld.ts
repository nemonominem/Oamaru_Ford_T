/**
 * C-098: Rapier (@dimforge/rapier3d-compat, WASM) as the contact world, the game's default since 24 Dec 2026.
 *
 * What Rapier owns: which solids touch, and the impulses between them, all in one solve per 1/120 s tick. The car, the
 * vehicles round it, walls, posts and loose props push on each other together, so one push cannot put the car into the next
 * solid (the order-of-answers fault behind U-051).
 * What stays ours: the car's engine, gears, brakes and tyres (physics.ts), its ride height and lean, where the traffic
 * wants to go (oamaruTraffic.ts), and people and animals.
 *
 * The car and the vehicles move in plan only (no lift, no roll): a 1914 car at 25 mph bends its mudguards, it does not
 * somersault. Loose props are full 3D bodies: they slide, tip and roll.
 *
 * Every tick the vehicles are placed from our own numbers (their line plus their shove), and the answer is read back into
 * those numbers. Rapier therefore holds nothing about them between ticks; only the loose props live inside it.
 *
 * Its own chunk (loadRapier() is a dynamic import), fetched while the start screen shows; loadContactWorld.ts decides.
 */
import type { Collider, ColliderDesc, RigidBody, World } from '@dimforge/rapier3d-compat';
import { carPenetration, solidFootprint, type BoxShape } from '../carFootprint';
import { rectHas, rectPlace } from '../streetFrame';
import { reachOf, VEHICLE_SPECS, type VehicleId } from '../vehicles/vehicleSpecs';
import type { DynamicObstacle } from '../oamaruTraffic';
import { getStandingPropColliders, type PropCollider } from '../propColliders';
import { getActiveWorldColliders, getRenderedGroundHeight, WORLD_EDGE } from '../terrain';
import { isLivingActor, type TrafficContactHooks } from '../trafficContacts';
import type { TrialMode, VehicleState } from '../types';
import { SHAKEN_SEC, type ContactWorld, type LoosePropPose, type Shove, type StaticHit } from './contactWorld';
import { LOOSE_PROP_PARTS, LOOSE_PROPS, loosePropStart, type PropShape } from './looseProps';

type Rapier = typeof import('@dimforge/rapier3d-compat');
let R: Rapier | null = null;

export async function loadRapier(): Promise<void> {
  if (R) return;
  const mod = await import('@dimforge/rapier3d-compat');
  // Node may hand over the CommonJS build with everything under `default`.
  const lib = ('init' in mod ? mod : (mod as unknown as { default: Rapier }).default) as Rapier;
  await lib.init();
  R = lib;
}

/** Every number the crashes are tuned by. Weights are estimates; the player's vehicle has its own in its row (vehicles/vehicleSpecs.ts). */
export const CRASH = {
  /** Mudguards, spokes and timber bend rather than bounce. */
  restitution: 0.08,
  bodyFriction: 0.35,
  wallFriction: 0.3,
  propFriction: 0.6,
  /** What the car knocks away bounces a little and slides off the mudguards. */
  propRestitution: 0.25,
  noseFriction: 0.12,
  /** `car`: the other motor cars, taken as Fords. */
  massKg: { car: VEHICLE_SPECS['model-t'].chassis.massKg, dray: 1500, cask: 200 },
  /** How a shoved vehicle comes to rest: tyres scrub sideways, roll and brake along (a parked car has its brake on), and stop the spin. */
  shove: { sideMps2: 6, alongMps2: 2.5, parkedAlongMps2: 4.5, yawRps2: 7 },
  /** How its driver brings it back to the line. */
  recover: { mps: 0.7, radps: 0.5, minSpeedMps: 0.4 },
  /** Vehicles further than this from the car are left out of the solve. */
  reachM: 14,
  /** A vehicle this close (centre to centre) can be hit within the tick. */
  braceM: 6,
  /** Look this far ahead for a solid, so a fast car is slowed at the wall and not after it. */
  lookAheadM: 0.4,
  solverIterations: 8,
  /** How fast two bodies pushed into each other come apart (Rapier's own is 30): softer, a rammed rival stays up to 35 mm inside the car. */
  contactHz: 90,
  /** Ground for the props, laid in square tiles as they reach them. */
  groundTileM: 20,
  /** Once the car is this far off, somebody has put a knocked prop back where it stood. */
  tidyBeyondM: 60,
} as const;

/** A vehicle carried faster than this by a blow is still being shoved; slower, its tyres hold it and its driver takes over. */
const SHOVED_MPS = 0.05;
/** The town's edge stops the car's centre, not its nose, as it always has (physics.ts): a hub this big meets it. */
const HUB_R = 0.25;
/** Heights in the plan solve: bodies stand 0.15 m clear of the ground, so low timber passes under the car. */
const BODY_LOW = 0.15;
const BODY_HALF_H = 0.6;
const WALL_HALF_H = 60;
/**
 * What loose props meet: the car's plan with its corners taken off and its face raked back, from 0.2 m up. A square upright
 * box would push a churn down the street like a plough; axle, wheels and mudguards take its feet away and throw it aside.
 */
const NOSE = { low: 0.2, high: 1.3, corner: 0.3, tip: 0.12, rake: 0.25 };

const CAR = 1, FIXED = 2, VEHICLE = 4, PROP = 8, GROUND = 16, STRUCK = 32, EDGE = 64, BRACED = 128;
const groups = (is: number, meets: number): number => ((is << 16) | meets) >>> 0;
const GROUPS = {
  car: groups(CAR, FIXED | VEHICLE),
  carNose: groups(CAR, PROP),
  carHub: groups(CAR, EDGE),
  edge: groups(EDGE, CAR),
  fixed: groups(FIXED, CAR | STRUCK | BRACED | PROP),
  // Left alone, vehicles keep clear of each other and of the walls by the traffic's own rules, which let boxes brush in a
  // queue. Only one that has been struck meets them as solids, or a quiet queue would push itself apart.
  vehicle: groups(VEHICLE, CAR | STRUCK | PROP),
  // Close enough to be hit this tick: it must already feel the wall behind it, or the first blow puts it a few cm inside.
  braced: groups(VEHICLE | BRACED, CAR | FIXED | STRUCK | PROP),
  struck: groups(VEHICLE | STRUCK, CAR | FIXED | VEHICLE | STRUCK | PROP),
  prop: groups(PROP, CAR | FIXED | VEHICLE | PROP | GROUND),
  ground: groups(GROUND, PROP),
};

const yawQuat = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
const wrapPi = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const toward0 = (v: number, step: number): number => (Math.abs(v) <= step ? 0 : v - Math.sign(v) * step);

/** A post on the town's list that a loose prop has taken the place of. */
const isLoosePlace = (p: { x: number; z: number }): boolean => LOOSE_PROPS.some((o) => o.x === p.x && o.z === p.z);

const sameShape = (a: BoxShape | null, b: BoxShape | null): boolean =>
  a === b || (!!a && !!b && a.halfWidth === b.halfWidth && a.front === b.front && a.rear === b.rear);

type Met =
  | { kind: 'fixed'; label: string }
  | { kind: 'prop'; label: string }
  | { kind: 'vehicle'; index: number };

interface VehicleBody {
  body: RigidBody;
  collider: Collider;
  shape: BoxShape | null;
  movable: boolean;
  touching: boolean;
  /** Its heading when the last solve ended: what has changed since is its driver turning. */
  yawAfter: number | null;
  /** This tick's velocities that are the driver's own doing, not the crash's. */
  own: { vx: number; vz: number; yawRate: number };
  /** How fast the traffic is turning it along its line. */
  turning: number;
}

interface LooseBody {
  id: string;
  part: number;
  body: RigidBody;
  home: { x: number; y: number; z: number };
}

/** Plain numbers of everything Rapier remembers, plus the shoves it has handed out. */
interface RapierCapture {
  props: number[][];
  shoves: (Shove | null)[];
}

export interface RapierContactWorld extends ContactWorld {
  readonly id: 'rapier';
  loosePropStart(id: string): { x: number; y: number; z: number }[];
  looseAtRest(id: string, part: number): boolean;
  /** Size of Rapier's own full snapshot, for the trial's report. */
  snapshotBytes(): number;
}

export function createRapierWorld(): RapierContactWorld {
  if (!R) throw new Error('loadRapier() first');
  const lib = R;
  const world: World = new lib.World({ x: 0, y: -9.81, z: 0 });
  world.numSolverIterations = CRASH.solverIterations;
  world.integrationParameters.contact_natural_frequency = CRASH.contactHz;

  const met = new Map<number, Met>();
  const vehicles = new Map<number, VehicleBody>();
  const loose: LooseBody[] = [];
  const poses: LoosePropPose[] = [];

  const planBody = (massKg: number, yawInertia: number) =>
    lib.RigidBodyDesc.dynamic()
      .setGravityScale(0)
      .enabledTranslations(true, false, true)
      .enabledRotations(false, true, false)
      .setCanSleep(false)
      .setCcdEnabled(true)
      .setSoftCcdPrediction(CRASH.lookAheadM)
      .setAdditionalMassProperties(massKg, { x: 0, y: 0, z: 0 }, { x: yawInertia, y: yawInertia, z: yawInertia }, { x: 0, y: 0, z: 0, w: 1 });
  const solid = (desc: ColliderDesc, friction: number, group: number) =>
    desc.setDensity(0).setFriction(friction).setRestitution(CRASH.restitution).setCollisionGroups(group);

  // --- The car ---
  const buildCar = (vehicle: VehicleId) => {
    const { chassis: c, footprint: plan } = VEHICLE_SPECS[vehicle];
    const body = world.createRigidBody(planBody(c.massKg, c.massKg * (c.wheelbase / 2) ** 2 * c.yawInertiaFactor));
    const hull = world.createCollider(
      solid(lib.ColliderDesc.cuboid(plan.halfWidth, BODY_HALF_H, (plan.front + plan.rear) / 2), CRASH.bodyFriction, GROUPS.car)
        .setTranslation(0, 0, (plan.front - plan.rear) / 2),
      body
    );
    const nosePoints: number[] = [];
    for (const [height, rake] of [[NOSE.low, 0], [NOSE.high, NOSE.rake]])
      for (const end of [1, -1])
        for (const side of [1, -1]) {
          const y = height - BODY_LOW - BODY_HALF_H;
          const reach = (end > 0 ? plan.front : plan.rear) - rake;
          const wide = side * plan.halfWidth;
          nosePoints.push(wide * NOSE.tip, y, end * reach, wide, y, end * (reach - NOSE.corner));
        }
    const nose = world.createCollider(
      solid(lib.ColliderDesc.convexHull(new Float32Array(nosePoints))!, CRASH.noseFriction, GROUPS.carNose)
        .setFrictionCombineRule(lib.CoefficientCombineRule.Min),
      body
    );
    const hub = world.createCollider(solid(lib.ColliderDesc.cylinder(BODY_HALF_H, HUB_R), CRASH.wallFriction, GROUPS.carHub), body);
    return { vehicle, body, hull, nose, hub };
  };
  let car = buildCar('model-t');

  const midX = (WORLD_EDGE.minX + WORLD_EDGE.maxX) / 2;
  const midZ = (WORLD_EDGE.minZ + WORLD_EDGE.maxZ) / 2;
  const thick = 5;
  for (const [x, z, hx, hz] of [
    [WORLD_EDGE.minX - HUB_R - thick, midZ, thick, 300],
    [WORLD_EDGE.maxX + HUB_R + thick, midZ, thick, 300],
    [midX, WORLD_EDGE.minZ - HUB_R - thick, 300, thick],
    [midX, WORLD_EDGE.maxZ + HUB_R + thick, 300, thick],
  ]) {
    const c = world.createCollider(solid(lib.ColliderDesc.cuboid(hx, WALL_HALF_H, hz).setTranslation(x, 0, z), CRASH.wallFriction, GROUPS.edge));
    met.set(c.handle, { kind: 'fixed', label: 'World edge' });
  }

  // --- Walls and posts, rebuilt when the mode changes, the built world has added its own posts, or a day changes what stands ---
  let fixed: Collider[] = [];
  let fixedMode: TrialMode | null = null;
  let fixedPosts: readonly PropCollider[] | null = null;
  const buildFixed = (mode: TrialMode): void => {
    for (const c of fixed) {
      met.delete(c.handle);
      world.removeCollider(c, false);
    }
    fixed = [];
    const put = (desc: ColliderDesc, label: string) => {
      const c = world.createCollider(solid(desc, CRASH.wallFriction, GROUPS.fixed));
      met.set(c.handle, { kind: 'fixed', label });
      fixed.push(c);
    };
    for (const b of getActiveWorldColliders(mode)) {
      const { x, z, yaw } = rectPlace(b);
      const box = lib.ColliderDesc.cuboid((b.maxX - b.minX) / 2, WALL_HALF_H, (b.maxZ - b.minZ) / 2).setTranslation(x, 0, z);
      put(yaw ? box.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }) : box, b.label ?? 'World collider');
    }
    const posts = getStandingPropColliders();
    for (const p of posts) {
      if (isLoosePlace(p)) continue; // a loose body stands there instead
      put(lib.ColliderDesc.cylinder(WALL_HALF_H, p.radius).setTranslation(p.x, 0, p.z), p.label ?? 'Street post');
    }
    fixedMode = mode;
    fixedPosts = posts;
  };

  /** The same walls and posts as buildFixed(), by the car's own footprint. */
  const depthInFixed: ContactWorld['depthInFixed'] = (at, mode) => {
    let deepest = 0;
    const near = reachOf(VEHICLE_SPECS[at.vehicle].footprint) + 0.1;
    for (const b of getActiveWorldColliders(mode)) {
      if (!rectHas(b, at.x, at.z, near)) continue;
      deepest = Math.max(deepest, carPenetration(at, solidFootprint(b)).depth);
    }
    for (const p of getStandingPropColliders()) {
      if (Math.abs(p.x - at.x) > near + p.radius || Math.abs(p.z - at.z) > near + p.radius || isLoosePlace(p)) continue;
      deepest = Math.max(deepest, carPenetration(at, { kind: 'circle', x: p.x, z: p.z, r: p.radius }).depth);
    }
    return deepest;
  };

  // --- Loose props, and the ground under them ---
  const shapeDesc = (s: PropShape): ColliderDesc => {
    if (s.kind === 'upright') {
      // Eight-sided, so that one lying on a hill comes to rest: a churn's rim and handles stop it rolling for ever.
      const rim: number[] = [];
      for (let k = 0; k < 8; k++)
        for (const y of [-s.halfHeight, s.halfHeight]) rim.push(Math.cos((k * Math.PI) / 4) * s.radius, y, Math.sin((k * Math.PI) / 4) * s.radius);
      return lib.ColliderDesc.convexHull(new Float32Array(rim))!.setTranslation(...s.at);
    }
    if (s.kind === 'lying')
      return lib.ColliderDesc.cylinder(s.halfLength, s.radius).setTranslation(...s.at).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 });
    const [cy, sy] = [Math.cos((s.yaw ?? 0) / 2), Math.sin((s.yaw ?? 0) / 2)];
    const [cz, sz] = [Math.cos((s.tiltZ ?? 0) / 2), Math.sin((s.tiltZ ?? 0) / 2)];
    return lib.ColliderDesc.cuboid(...s.half).setTranslation(...s.at).setRotation({ x: sy * sz, y: sy * cz, z: cy * sz, w: cy * cz });
  };
  const volume = (s: PropShape): number =>
    s.kind === 'box' ? 8 * s.half[0] * s.half[1] * s.half[2]
      : Math.PI * s.radius ** 2 * 2 * (s.kind === 'upright' ? s.halfHeight : s.halfLength);

  const tiles = new Set<string>();
  const layTile = (tx: number, tz: number): void => {
    const cells = CRASH.groundTileM;
    const heights = new Float32Array((cells + 1) * (cells + 1));
    // Column-major: rows run along z, columns along x.
    for (let col = 0; col <= cells; col++)
      for (let row = 0; row <= cells; row++)
        heights[col * (cells + 1) + row] = getRenderedGroundHeight(tx * cells + col, tz * cells + row);
    world.createCollider(
      lib.ColliderDesc.heightfield(cells, cells, heights, { x: cells, y: 1, z: cells }, lib.HeightFieldFlags.FIX_INTERNAL_EDGES)
        .setTranslation((tx + 0.5) * cells, 0, (tz + 0.5) * cells)
        .setFriction(CRASH.propFriction)
        .setCollisionGroups(GROUPS.ground)
    );
  };
  /** Ground within 3 m of a prop. Depends only on where it is, so a replay lays the same tiles. */
  const layGroundUnder = (x: number, z: number): void => {
    const m = CRASH.groundTileM;
    for (let tx = Math.floor((x - 3) / m); tx <= Math.floor((x + 3) / m); tx++)
      for (let tz = Math.floor((z - 3) / m); tz <= Math.floor((z + 3) / m); tz++) {
        const key = `${tx},${tz}`;
        if (tiles.has(key)) continue;
        tiles.add(key);
        layTile(tx, tz);
      }
  };
  for (const o of LOOSE_PROPS) {
    const at = loosePropStart(o);
    layGroundUnder(o.x, o.z);
    LOOSE_PROP_PARTS[o.kind].forEach((part, index) => {
      const body = world.createRigidBody(
        lib.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(yawQuat(at.yaw))
          .setLinearDamping(part.drag ?? 0.15).setAngularDamping(Math.max(0.8, part.drag ?? 0)).setCcdEnabled(true)
      );
      const total = part.shapes.reduce((sum, s) => sum + volume(s), 0);
      for (const s of part.shapes) {
        const c = world.createCollider(
          shapeDesc(s).setMass((part.massKg * volume(s)) / total).setFriction(CRASH.propFriction)
            .setRestitution(CRASH.propRestitution).setRestitutionCombineRule(lib.CoefficientCombineRule.Max)
            .setCollisionGroups(GROUPS.prop),
          body
        );
        met.set(c.handle, { kind: 'prop', label: `Road obstruction (${o.kind})` });
      }
      body.sleep(); // stands as drawn until something touches it
      loose.push({ id: o.id, part: index, body, home: { x: at.x, y: at.y, z: at.z } });
      poses.push({ id: o.id, part: index, moved: false, x: at.x, y: at.y, z: at.z, qx: 0, qy: 0, qz: 0, qw: 1 });
    });
  }

  // --- Vehicles near the car ---
  let obstacles: readonly DynamicObstacle[] = [];
  let hooks: TrafficContactHooks | null = null;

  const dropVehicle = (i: number, v: VehicleBody): void => {
    met.delete(v.collider.handle);
    world.removeRigidBody(v.body);
    vehicles.delete(i);
  };
  const makeVehicle = (i: number, o: DynamicObstacle): VehicleBody => {
    const movable = !!o.shove || o.actorType === 'barrel';
    const s = o.box ?? null;
    const half = s ? (s.front + s.rear) / 2 : o.radius;
    const width = s ? s.halfWidth : o.radius;
    const mass = o.massKg ?? (o.actorType === 'barrel' ? CRASH.massKg.cask : half > 2 ? CRASH.massKg.dray : CRASH.massKg.car);
    const body = world.createRigidBody(
      movable ? planBody(mass, (mass * (half ** 2 + width ** 2)) / 3) : lib.RigidBodyDesc.kinematicVelocityBased()
    );
    const desc = s
      ? lib.ColliderDesc.cuboid(width, BODY_HALF_H, half).setTranslation(0, 0, (s.front - s.rear) / 2)
      : lib.ColliderDesc.cylinder(BODY_HALF_H, o.radius);
    const collider = world.createCollider(solid(desc, CRASH.bodyFriction, GROUPS.vehicle), body);
    met.set(collider.handle, { kind: 'vehicle', index: i });
    const made: VehicleBody = { body, collider, shape: s, movable, touching: false, yawAfter: null, own: { vx: 0, vz: 0, yawRate: 0 }, turning: 0 };
    vehicles.set(i, made);
    return made;
  };

  /** Speed at which a shoved vehicle's driver steers it back to its line this tick. */
  const homing = (o: DynamicObstacle, s: Shove): { vx: number; vz: number; yawRate: number } => {
    const still = Math.hypot(s.vx, s.vz) > SHOVED_MPS || Math.abs(s.yawRate) > 0.05;
    const underWay = Math.hypot(o.vx ?? 0, o.vz ?? 0) > CRASH.recover.minSpeedMps;
    if (still || !underWay) return { vx: 0, vz: 0, yawRate: 0 };
    const off = Math.hypot(s.x, s.z);
    const k = off < 1e-4 ? 0 : -Math.min(CRASH.recover.mps, off * 2) / off;
    return { vx: s.x * k, vz: s.z * k, yawRate: -Math.sign(s.yaw) * Math.min(CRASH.recover.radps, Math.abs(s.yaw) * 2) };
  };

  // --- Props as plain numbers ---
  const isMoved = (l: LooseBody): boolean => {
    const at = l.body.translation();
    return Math.hypot(at.x - l.home.x, at.y - l.home.y, at.z - l.home.z) > 0.005;
  };
  const readProps = (): number[][] =>
    loose.map(({ body }) => {
      const [p, r, v, w] = [body.translation(), body.rotation(), body.linvel(), body.angvel()];
      return [p.x, p.y, p.z, r.x, r.y, r.z, r.w, v.x, v.y, v.z, w.x, w.y, w.z, body.isSleeping() ? 1 : 0];
    });
  const putProp = (i: number, n: number[]): void => {
    const { body } = loose[i];
    const at = body.translation();
    const stays = Math.hypot(at.x - n[0], at.y - n[1], at.z - n[2]) < 1e-4;
    layGroundUnder(n[0], n[2]);
    body.setTranslation({ x: n[0], y: n[1], z: n[2] }, true);
    body.setRotation({ x: n[3], y: n[4], z: n[5], w: n[6] }, true);
    body.setLinvel({ x: n[7], y: n[8], z: n[9] }, true);
    body.setAngvel({ x: n[10], y: n[11], z: n[12] }, true);
    // Put to sleep in the tick it is moved, a body is still looked for where it was, and the car drives through it.
    if (n[13] && stays) body.sleep();
  };
  const atStart = readProps();

  const hit: StaticHit = { touched: false, label: '', speedLostMps: 0 };

  const moveCar = (state: VehicleState, startYaw: number, dt: number, mode: TrialMode): StaticHit => {
    if (fixedMode !== mode || fixedPosts !== getStandingPropColliders()) buildFixed(mode);
    if (car.vehicle !== state.vehicle) {
      world.removeRigidBody(car.body); // its colliders go with it
      car = buildCar(state.vehicle);
    }
    world.timestep = dt;
    const planY = getRenderedGroundHeight(state.x, state.z) + BODY_LOW + BODY_HALF_H;

    const vx0 = state.vx;
    const vz0 = state.vz;
    car.body.setTranslation({ x: state.x, y: planY, z: state.z }, true);
    car.body.setRotation(yawQuat(startYaw), true);
    car.body.setLinvel({ x: vx0, y: 0, z: vz0 }, true);
    car.body.setAngvel({ x: 0, y: state.yawRate, z: 0 }, true);

    // The harbour train comes and goes at the end of the list.
    for (const [i, v] of vehicles) if (i >= obstacles.length) dropVehicle(i, v);
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const near = o.radius > 0 && !isLivingActor(o) && Math.abs(o.x - state.x) < CRASH.reachM && Math.abs(o.z - state.z) < CRASH.reachM;
      let v = vehicles.get(i);
      if (!near) {
        if (v) dropVehicle(i, v);
        // Out of reach of the solve, a shoved vehicle still comes to rest and finds its line again.
        if (o.shove) coast(o, o.shove, dt);
        continue;
      }
      if (v && !sameShape(v.shape, o.box ?? null)) {
        dropVehicle(i, v);
        v = undefined;
      }
      v ??= makeVehicle(i, o);
      const s = o.shove;
      const back = s ? homing(o, s) : { vx: 0, vz: 0, yawRate: 0 };
      const turned = v.yawAfter === null ? 0 : wrapPi((o.yaw ?? 0) - v.yawAfter) / dt;
      v.turning = Math.abs(turned) < 4 ? turned : 0; // more than that is a jump, not a turn
      v.own.vx = (o.vx ?? 0) + back.vx;
      v.own.vz = (o.vz ?? 0) + back.vz;
      v.own.yawRate = back.yawRate + v.turning;
      const close = Math.hypot(o.x - state.x, o.z - state.z) < CRASH.braceM;
      // One that a struck vehicle shoves along is as solid as if the car had struck it: the train and the walls stop it too.
      const shoved = s && (s.shakenSec > 0 || Math.hypot(s.vx, s.vz) > SHOVED_MPS);
      v.collider.setCollisionGroups(shoved ? GROUPS.struck : s && close ? GROUPS.braced : GROUPS.vehicle);
      v.body.setTranslation({ x: o.x, y: planY, z: o.z }, true);
      v.body.setRotation(yawQuat(o.yaw ?? 0), true);
      v.body.setLinvel({ x: v.own.vx + (s?.vx ?? 0), y: 0, z: v.own.vz + (s?.vz ?? 0) }, true);
      v.body.setAngvel({ x: 0, y: v.own.yawRate + (s?.yawRate ?? 0), z: 0 }, true);
    }

    world.step();

    // --- Read the car back ---
    const p = car.body.translation();
    const v1 = car.body.linvel();
    const q = car.body.rotation();
    // Nothing of the caller's has been written yet, so it can carry on without this world (tickCarAndContacts).
    if (![p.x, p.z, v1.x, v1.z, q.y, q.w].every(Number.isFinite)) throw new Error('Rapier lost the car');
    state.x = p.x;
    state.z = p.z;
    state.yaw = startYaw + wrapPi(2 * Math.atan2(q.y, q.w) - startYaw);
    state.vx = v1.x;
    state.vz = v1.z;
    state.yawRate = car.body.angvel().y;
    const blow = Math.hypot(v1.x - vx0, v1.z - vz0);

    // --- What it met ---
    hit.touched = false;
    hit.label = '';
    hit.speedLostMps = 0;
    let hardest = 0;
    const touched = new Set<number>();
    const meet = (mine: Collider) => (other: Collider) => {
      const what = met.get(other.handle);
      if (!what) return;
      let push = 0;
      let nx = 0;
      let nz = 0;
      world.contactPair(mine, other, (m, flipped) => {
        const n = m.normal();
        const sign = flipped ? 1 : -1; // from the thing met towards the car
        for (let c = 0; c < m.numContacts(); c++) push += m.contactImpulse(c);
        nx = n.x * sign;
        nz = n.z * sign;
      });
      if (push <= 0) return;
      if (what.kind === 'vehicle') {
        touched.add(what.index);
        const o = obstacles[what.index];
        const body = vehicles.get(what.index)!;
        const relVn = (vx0 - (o.vx ?? 0)) * nx + (vz0 - (o.vz ?? 0)) * nz;
        hooks?.onTouch?.(o, what.index, Math.max(0, -relVn));
        if (o.shove) o.shove.shakenSec = SHAKEN_SEC; // its lost speed goes to its driver (takeLostSpeed)
        else if (o.actorType && !body.touching) hooks?.strikeActor(o, -nx, -nz, Math.max(2, Math.abs(relVn)));
      } else {
        if (what.kind === 'fixed') hit.touched = true;
        if (push > hardest) {
          hardest = push;
          hit.label = what.label;
          hit.speedLostMps = Math.max(0, Math.hypot(vx0, vz0) - Math.hypot(v1.x, v1.z));
        }
      }
    };
    world.contactPairsWith(car.hull, meet(car.hull));
    world.contactPairsWith(car.nose, meet(car.nose));
    world.contactPairsWith(car.hub, meet(car.hub));
    if (blow > 0.35) state.impactStrength = Math.max(state.impactStrength, Math.min(1, Math.max(0.38, blow / 3.1)));

    // --- Read the vehicles back into their shoves ---
    for (const [i, v] of vehicles) {
      v.touching = touched.has(i);
      const o = obstacles[i];
      const r = v.body.rotation();
      const turned = wrapPi(2 * Math.atan2(r.y, r.w) - (o.yaw ?? 0));
      const s = o.shove;
      // The driver's own turn is not in o.yaw yet: the traffic adds it when it moves, after this.
      v.yawAfter = (o.yaw ?? 0) + (s ? turned - v.turning * dt : 0);
      if (!s) continue;
      const at = v.body.translation();
      const now = v.body.linvel();
      s.x += at.x - o.x - (o.vx ?? 0) * dt;
      s.z += at.z - o.z - (o.vz ?? 0) * dt;
      s.vx = now.x - v.own.vx;
      s.vz = now.z - v.own.vz;
      s.yawRate = v.body.angvel().y - v.own.yawRate;
      s.yaw += turned - v.turning * dt;
      s.shakenSec = Math.max(0, s.shakenSec - dt);
      scrub(o, s, dt);
    }

    loose.forEach((l, i) => {
      const at = l.body.translation();
      if (!l.body.isSleeping()) layGroundUnder(at.x, at.z);
      else if (isMoved(l) && Math.hypot(at.x - state.x, at.z - state.z) > CRASH.tidyBeyondM) putProp(i, atStart[i]);
    });
    return hit;
  };

  return {
    id: 'rapier',
    beginTick: (obs, h) => {
      obstacles = obs;
      hooks = h;
    },
    moveCar,
    depthInFixed,
    loosePropPoses: () => {
      loose.forEach((l, i) => {
        const at = l.body.translation();
        const r = l.body.rotation();
        Object.assign(poses[i], { moved: isMoved(l), x: at.x, y: at.y, z: at.z, qx: r.x, qy: r.y, qz: r.z, qw: r.w });
      });
      return poses;
    },
    loosePropStart: (id) => LOOSE_PROPS.filter((o) => o.id === id).flatMap((o) => LOOSE_PROP_PARTS[o.kind].map(() => loosePropStart(o))),
    looseAtRest: (id, part) => {
      const l = loose.find((b) => b.id === id && b.part === part)!;
      const v = l.body.linvel();
      return l.body.isSleeping() || Math.hypot(v.x, v.y, v.z) < 0.05;
    },
    snapshotBytes: () => world.takeSnapshot().length,
    reset: () => atStart.forEach((n, i) => putProp(i, n)),
    capture: (): RapierCapture => ({
      props: readProps(),
      shoves: obstacles.map((o) => (o.shove ? { ...o.shove } : null)),
    }),
    restore: (saved) => {
      const c = saved as RapierCapture;
      c.props.forEach((n, i) => putProp(i, n));
      c.shoves.forEach((s, i) => {
        const o = obstacles[i];
        if (s && o?.shove) Object.assign(o.shove, s);
      });
    },
    dispose: () => world.free(),
  };
}

/** Tyres and brakes take a shove out of a vehicle. */
function scrub(o: DynamicObstacle, s: Shove, dt: number): void {
  const yaw = o.yaw ?? 0;
  const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
  const along = toward0(s.vx * fx + s.vz * fz, (o.kind === 'parked-car' ? CRASH.shove.parkedAlongMps2 : CRASH.shove.alongMps2) * dt);
  const side = toward0(s.vx * fz - s.vz * fx, CRASH.shove.sideMps2 * dt);
  s.vx = along * fx + side * fz;
  s.vz = along * fz - side * fx;
  s.yawRate = toward0(s.yawRate, CRASH.shove.yawRps2 * dt);
}

/** A shoved vehicle too far from the car to be in the solve: rolls on, then back to its line. */
function coast(o: DynamicObstacle, s: Shove, dt: number): void {
  s.shakenSec = Math.max(0, s.shakenSec - dt);
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.yaw += s.yawRate * dt;
  scrub(o, s, dt);
  if (Math.hypot(s.vx, s.vz) > SHOVED_MPS || Math.abs(s.yawRate) > 0.05 || Math.hypot(o.vx ?? 0, o.vz ?? 0) < CRASH.recover.minSpeedMps) return;
  const off = Math.hypot(s.x, s.z);
  const k = off < 1e-4 ? 1 : (Math.min(CRASH.recover.mps, off * 2) * dt) / off;
  s.x -= s.x * k;
  s.z -= s.z * k;
  s.yaw = toward0(s.yaw, Math.min(CRASH.recover.radps, Math.abs(s.yaw) * 2) * dt);
}
