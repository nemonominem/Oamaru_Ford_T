// C-123: one plan shape for the player's car, used by every rule that keeps things out of it.
//
// Before this, the car met the world through three different stand-ins: three circles along its spine
// for walls and posts, one 0.94 m circle at its centre for people and animals, and a 1.55-1.75 m circle
// for each cart or car it met. None of them covered the corners of the body, so a post, a cart's tail
// or a person standing by the door could sit inside the car without any contact. Everything now goes
// through the functions below:
//
//   carPenetration(car, footprint)       how far a circle or an oriented box reaches into the car body,
//                                        and which way to push the car out (physics, all obstacles)
//   keepFigureOutsideCar(x, z, r, car)   where a figure must stand so its body stays outside the car
//                                        (traffic and passengers, every frame, all figures)
//
// Conventions follow the rest of the sim: yaw 0 faces +z, forward = (sin yaw, cos yaw),
// right = (cos yaw, -sin yaw).

import { rectPlace, type FramedRect } from './streetFrame';
import { VEHICLE_SPECS, type BoxShape, type VehicleId } from './vehicles/vehicleSpecs';

export type { BoxShape };

export const carShape = (car: { vehicle: VehicleId }): BoxShape => VEHICLE_SPECS[car.vehicle].footprint;

export interface CarPose {
  x: number;
  z: number;
  yaw: number;
  /** Which vehicle stands there: its plan is the row's `footprint` (vehicles/vehicleSpecs.ts). */
  vehicle: VehicleId;
}

export type Footprint =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'box'; x: number; z: number; yaw: number; shape: BoxShape };

export interface Penetration {
  /** Depth of overlap in metres; 0 when apart. */
  depth: number;
  /** Unit direction (world x, z) in which to move the car to separate it. */
  nx: number;
  nz: number;
}

const NONE: Penetration = { depth: 0, nx: 0, nz: 0 };

/** Axis-aligned world box as a Footprint (yaw 0: x across, z along). */
export function aabbFootprint(minX: number, maxX: number, minZ: number, maxZ: number): Footprint {
  const hz = (maxZ - minZ) * 0.5;
  return {
    kind: 'box',
    x: (minX + maxX) * 0.5,
    z: (minZ + maxZ) * 0.5,
    yaw: 0,
    shape: { halfWidth: (maxX - minX) * 0.5, front: hz, rear: hz },
  };
}

/** A solid of the town (ColliderBox) as a Footprint, whichever way its street runs. */
export function solidFootprint(b: FramedRect): Footprint {
  const box = aabbFootprint(b.minX, b.maxX, b.minZ, b.maxZ);
  return b.frame ? { ...box, ...rectPlace(b) } : box;
}

function circleVsCar(car: CarPose, cx: number, cz: number, r: number, shape: BoxShape): Penetration {
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const rx = fz;
  const rz = -fx;
  const dx = cx - car.x;
  const dz = cz - car.z;
  const along = dx * fx + dz * fz;
  const side = dx * rx + dz * rz;
  const clAlong = Math.max(-shape.rear, Math.min(shape.front, along));
  const clSide = Math.max(-shape.halfWidth, Math.min(shape.halfWidth, side));
  const oa = along - clAlong;
  const os = side - clSide;
  const distSq = oa * oa + os * os;
  if (distSq > 1e-12) {
    if (distSq >= r * r) return NONE;
    const dist = Math.sqrt(distSq);
    // Push the car away from the circle: opposite to (circle centre - closest point).
    const la = -oa / dist;
    const ls = -os / dist;
    return { depth: r - dist, nx: fx * la + rx * ls, nz: fz * la + rz * ls };
  }
  // Circle centre inside the body: leave by the nearest face.
  const toFront = shape.front - along;
  const toRear = along + shape.rear;
  const toRight = shape.halfWidth - side;
  const toLeft = side + shape.halfWidth;
  const m = Math.min(toFront, toRear, toRight, toLeft);
  // Moving the car the opposite way to the face the circle leaves through.
  if (m === toFront) return { depth: m + r, nx: -fx, nz: -fz };
  if (m === toRear) return { depth: m + r, nx: fx, nz: fz };
  if (m === toRight) return { depth: m + r, nx: -rx, nz: -rz };
  return { depth: m + r, nx: rx, nz: rz };
}

function corners(x: number, z: number, yaw: number, s: BoxShape): [number, number][] {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = fz;
  const rz = -fx;
  const out: [number, number][] = [];
  for (const [a, w] of [
    [s.front, s.halfWidth],
    [s.front, -s.halfWidth],
    [-s.rear, -s.halfWidth],
    [-s.rear, s.halfWidth],
  ]) {
    out.push([x + fx * a + rx * w, z + fz * a + rz * w]);
  }
  return out;
}

function boxVsCar(car: CarPose, ob: { x: number; z: number; yaw: number; shape: BoxShape }, shape: BoxShape): Penetration {
  const a = corners(car.x, car.z, car.yaw, shape);
  const b = corners(ob.x, ob.z, ob.yaw, ob.shape);
  const axes: [number, number][] = [
    [Math.sin(car.yaw), Math.cos(car.yaw)],
    [Math.cos(car.yaw), -Math.sin(car.yaw)],
    [Math.sin(ob.yaw), Math.cos(ob.yaw)],
    [Math.cos(ob.yaw), -Math.sin(ob.yaw)],
  ];
  let best = Infinity;
  let bx = 0;
  let bz = 0;
  for (const [ax, az] of axes) {
    let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
    for (const [px, pz] of a) { const d = px * ax + pz * az; if (d < aMin) aMin = d; if (d > aMax) aMax = d; }
    for (const [px, pz] of b) { const d = px * ax + pz * az; if (d < bMin) bMin = d; if (d > bMax) bMax = d; }
    const o = Math.min(aMax, bMax) - Math.max(aMin, bMin);
    if (o <= 0) return NONE;
    if (o < best) {
      best = o;
      // Point the push from the obstacle towards the car.
      const sign = (aMin + aMax) * 0.5 >= (bMin + bMax) * 0.5 ? 1 : -1;
      bx = ax * sign;
      bz = az * sign;
    }
  }
  return { depth: best, nx: bx, nz: bz };
}

/** How far `fp` reaches into the car body, and which way to move the car out of it. */
export function carPenetration(car: CarPose, fp: Footprint, shape: BoxShape = carShape(car)): Penetration {
  return fp.kind === 'circle' ? circleVsCar(car, fp.x, fp.z, fp.r, shape) : boxVsCar(car, fp, shape);
}

/** Gap a person or animal keeps from the car body when standing beside it. */
export const FIGURE_CAR_GAP_M = 0.12;

/**
 * Where a figure of body radius `radius` must stand so that it stays outside the car body plus `gap`.
 * Returns the same point, with moved=false, when it is already clear. The figure leaves by the nearest
 * side, so a person the car pulls up against steps aside rather than jumping across it. With `isFree`,
 * a side whose spot is taken (a tree guard, a lamp post) is passed over for the next nearest one.
 */
export function keepFigureOutsideCar(
  px: number,
  pz: number,
  radius: number,
  car: CarPose,
  gap = FIGURE_CAR_GAP_M,
  shape: BoxShape = carShape(car),
  isFree?: (x: number, z: number, r: number) => boolean
): { x: number; z: number; moved: boolean } {
  const reach = radius + gap;
  const p = circleVsCar(car, px, pz, reach, shape);
  if (p.depth <= 0) return { x: px, z: pz, moved: false };
  // carPenetration gives the car's way out; the figure goes the other way by the same depth.
  const nearest = { x: px - p.nx * p.depth, z: pz - p.nz * p.depth, moved: true };
  if (!isFree || isFree(nearest.x, nearest.z, radius)) return nearest;
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const rx = fz;
  const rz = -fx;
  const along = (px - car.x) * fx + (pz - car.z) * fz;
  const side = (px - car.x) * rx + (pz - car.z) * rz;
  const cs = Math.max(-shape.halfWidth, Math.min(shape.halfWidth, side));
  const ca = Math.max(-shape.rear, Math.min(shape.front, along));
  const exits: [number, number][] = [
    [shape.halfWidth + reach, ca],
    [-shape.halfWidth - reach, ca],
    [cs, shape.front + reach],
    [cs, -shape.rear - reach],
  ];
  exits.sort((e1, e2) => Math.hypot(e1[0] - side, e1[1] - along) - Math.hypot(e2[0] - side, e2[1] - along));
  for (const [es, ea] of exits) {
    const x = car.x + fx * ea + rx * es;
    const z = car.z + fz * ea + rz * es;
    if (isFree(x, z, radius)) return { x, z, moved: true };
  }
  return nearest;
}
