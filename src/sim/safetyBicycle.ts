/**
 * The 1914 safety bicycle (C-167): one table of measures, read by the drawing and by the man on it (people/riding.ts). +z is ahead,
 * +x its left; the chain is on the right.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Build } from './people/builds';
import type { ControlsNow, RiderControls } from './people/riding';
import type { V3 } from './people/limbs';

export const BICYCLE = {
  wheelY: 0.34, wheelR: 0.32, rearZ: -0.52, frontZ: 0.64,
  /** Bottom bracket, cranks and pedals. */
  bracket: [0, 0.42, 0.02] as V3,
  crankM: 0.15,
  pedalX: 0.12,
  /** The saddle slides along the seat tube: its top for a rider of 1.73 m, and by how much for each metre more. */
  saddle: { up: 0.925, ahead: -0.24, perM: 0.62 },
  /** Bars: up from the head, out, then back to the grips, whose middles are here. */
  head: [0, 0.98, 0.2] as V3,
  barY: 1.12,
  grip: { out: 0.25, up: 1.095, ahead: 0.1 },
  /** Radians the cranks turn for each metre of road. */
  crankPerM: 1.7,
} as const;

const saddleY = (heightM: number) => BICYCLE.saddle.up + BICYCLE.saddle.perM * (heightM - 1.73);

/** Where the middle of a pedal is. Side 0 is straight ahead at 0 and goes down first. */
export function pedalAt(side: 0 | 1, crank: number): V3 {
  const { bracket: [, y, z], crankM, pedalX } = BICYCLE;
  const s = side === 0 ? -1 : 1;
  return [s * pedalX, y + s * crankM * Math.sin(crank), z - s * crankM * Math.cos(crank)];
}

/** Over by this much when he stands, his left foot on the road; the road, seen from the leaning bicycle, rises on that side. */
const STAND_TILT = 0.24;
const STAND_OUT = 0.29;

export const BICYCLE_CONTROLS: RiderControls = {
  seat: (b: Build) => [0, saddleY(b.height), BICYCLE.saddle.ahead],
  hand: (side) => [(side === 0 ? -1 : 1) * BICYCLE.grip.out, BICYCLE.grip.up, BICYCLE.grip.ahead],
  foot: (side, now: ControlsNow) => {
    const [x, y, z] = pedalAt(side, now.crank);
    // Heel up behind, level in front.
    return { ball: [x, y + 0.012, z], slope: -0.24 + 0.2 * ((z - BICYCLE.bracket[2]) / BICYCLE.crankM) };
  },
  elbow: [0.45, -1, -0.35],
  knee: [0.08, 1, 1],
  toesOutDeg: 4,
  stands: { tilt: STAND_TILT, foot: { ball: [STAND_OUT * Math.cos(STAND_TILT), STAND_OUT * Math.sin(STAND_TILT) + 0.012, 0.02], slope: -0.5 } },
};

export interface BuiltBicycle {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  /** Turns the cranks, with the pedals level. */
  pedal: (crank: number) => void;
}

/** Builds bicycles that share their geometry; only the frame differs, with the rider's height. */
export function createBicycleWorkshop(
  track: <T extends { dispose: () => void }>(item: T) => T,
  mats: { iron: THREE.Material; rubber: THREE.Material; leather: THREE.Material; bright: THREE.Material }
) {
  const B = BICYCLE;
  const tube = (a: V3, b: V3, r = 0.015) => {
    const from = new THREE.Vector3(...a);
    const along = new THREE.Vector3(...b).sub(from);
    const g = new THREE.CylinderGeometry(r, r, along.length(), 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize()));
    return g.translate(a[0] + along.x / 2, a[1] + along.y / 2, a[2] + along.z / 2);
  };
  const ring = (r: number, thick: number, at: V3, around = 14) => new THREE.TorusGeometry(r, thick, 5, around).rotateY(Math.PI / 2).translate(...at);
  const tyre = track(new THREE.TorusGeometry(B.wheelR, 0.024, 6, 24).rotateY(Math.PI / 2));
  const spokes = track(
    mergeGeometries([
      ...[0, 1, 2, 3, 4, 5].map((i) => new THREE.CylinderGeometry(0.0035, 0.0035, 2 * B.wheelR, 4).rotateX((i * Math.PI) / 6)),
      new THREE.CylinderGeometry(0.02, 0.02, 0.07, 8).rotateZ(Math.PI / 2),
    ])
  );
  const [, by, bz] = B.bracket;
  const cranks = track(
    mergeGeometries([
      tube([-0.075, 0, 0], [0.075, 0, 0], 0.014),
      tube([-0.075, 0, 0], [-0.075, 0, B.crankM], 0.009),
      tube([0.075, 0, 0], [0.075, 0, -B.crankM], 0.009),
      ring(0.09, 0.007, [-0.055, 0, 0], 18),
    ])
  );
  const tread = track(new THREE.BoxGeometry(0.09, 0.018, 0.06));
  const bars = track(
    mergeGeometries([
      tube(B.head, [0, B.barY, 0.2], 0.013),
      ...[-1, 1].flatMap((s) => [
        tube([0, B.barY, 0.2], [s * 0.15, B.barY, 0.215], 0.011),
        tube([s * 0.15, B.barY, 0.215], [s * (B.grip.out - 0.012), B.grip.up + 0.004, B.grip.ahead + 0.06], 0.011),
      ]),
    ])
  );
  return {
    build(heightM: number): BuiltBicycle {
      const group = new THREE.Group();
      group.name = 'edwardian-bicycle';
      const top = saddleY(heightM);
      const [hub, front]: V3[] = [[0, B.wheelY, B.rearZ], [0, B.wheelY, B.frontZ]];
      const seatPost: V3 = [0, top - 0.04, B.saddle.ahead];
      const lug: V3 = [0, 0.8, lerpZ(0.8, top)];
      const frame = track(mergeGeometries([
        tube(lug, [0, 0.93, 0.21]), tube([0, 0.98, 0.2], [0, 0.78, 0.255], 0.019), tube([0, 0.8, 0.25], [0, by, bz]), tube([0, by, bz], seatPost),
        ...[-0.035, 0.035].flatMap((x) => [
          tube([x, by, bz], [x, hub[1], hub[2]], 0.009), tube([x * 0.6, lug[1], lug[2]], [x, hub[1], hub[2]], 0.009), tube([x, 0.78, 0.255], [x, front[1], front[2]], 0.011),
        ]),
        // Chain: its upper and lower run from the ring to the cog.
        tube([-0.055, by + 0.088, bz], [-0.055, hub[1] + 0.04, hub[2]], 0.004), tube([-0.055, by - 0.088, bz], [-0.055, hub[1] - 0.04, hub[2]], 0.004),
        ring(0.04, 0.006, [-0.055, hub[1], hub[2]], 10),
      ]));
      const saddle = mergeGeometries([
        new THREE.SphereGeometry(1, 10, 6).scale(0.095, 0.03, 0.09).translate(0, top - 0.026, B.saddle.ahead - 0.05),
        new THREE.SphereGeometry(1, 8, 6).scale(0.035, 0.024, 0.14).translate(0, top - 0.026, B.saddle.ahead + 0.04),
        ...[-1, 1].map((s) => tube([s * (B.grip.out - 0.02), B.grip.up + 0.006, B.grip.ahead + 0.07], [s * (B.grip.out + 0.008), B.grip.up - 0.006, B.grip.ahead - 0.055], 0.016)),
      ]);
      const wheels = [front, hub].map((at) => {
        const w = new THREE.Group();
        w.position.set(...at);
        w.add(new THREE.Mesh(tyre, mats.rubber), new THREE.Mesh(spokes, mats.iron));
        return w;
      });
      const crank = new THREE.Group();
      crank.position.set(...B.bracket);
      crank.add(new THREE.Mesh(cranks, mats.iron));
      const treads = ([0, 1] as const).map((side) => {
        const t = new THREE.Mesh(tread, mats.leather);
        const s = side === 0 ? -1 : 1;
        t.position.set(s * B.pedalX, 0, -s * B.crankM);
        crank.add(t);
        return t;
      });
      group.add(new THREE.Mesh(frame, mats.iron), new THREE.Mesh(track(saddle), mats.leather), new THREE.Mesh(bars, mats.bright), ...wheels, crank);
      group.traverse((o) => {
        o.castShadow = o instanceof THREE.Mesh && (o.geometry === tyre || o.geometry === frame);
      });
      return {
        group, wheels,
        pedal: (angle) => {
          crank.rotation.x = angle;
          for (const t of treads) t.rotation.x = -angle;
        },
      };
    },
  };
}
/** Along the seat tube, from the bottom bracket to the saddle, at this height. */
function lerpZ(y: number, top: number): number {
  const [, by, bz] = BICYCLE.bracket;
  return bz + ((y - by) / (top - 0.04 - by)) * (BICYCLE.saddle.ahead - bz);
}
