/**
 * The other motor cars' driving place (C-167): where the seat, the wheel and the pedals are, for the car that is drawn
 * (vehicles/buick25.ts, a Buick Model 25 of 1914) and for the man in it (people/riding.ts). Right-hand drive: +x is the car's left.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ControlsNow, RiderControls } from './people/riding';
import type { V3 } from './people/limbs';
import { STEERING_WHEEL } from './steeringWheel';
import { BUICK, BUICK_STEERING } from './vehicles/buickTable';
import { clamp } from './people/shape';

export const RIVAL_CAR = {
  /** Middle of the driver's place on the front seat, whose top is at this height. */
  seat: [-0.26, BUICK.seats.front.top, -0.23] as V3,
  /** Middle of the steering wheel, how far its column leans back from upright (radians), and to the middle of its rim. */
  wheel: BUICK_STEERING.at as unknown as V3,
  tilt: BUICK_STEERING.tilt,
  rimRadius: BUICK_STEERING.radius - STEERING_WHEEL.rimTube,
  /** The balls of his feet on the pedals, and how far apart. */
  pedals: { up: 0.79, ahead: 0.27, apart: 0.16, slope: 0.55 },
  /** The dashboard's middle; the bonnet begins ahead of it. */
  dashZ: BUICK.shroud.z,
  floorY: BUICK.floor,
  wheelbaseM: BUICK.wheelbase,
  /** Turns of the steering wheel for one of the front wheels. */
  steeringRatio: 4,
} as const;
/** He does not let go of the rim, so neither he nor the wheel goes further round than this, radians. */
export const WHEEL_LIMIT = 0.75;
/** Hands a little above the middle of the wheel. */
const HANDS_UP = 0.3;

/** Steering for a turn in the road: how much the car's heading changes for each metre, plus = to the left. */
export const wheelTurn = (yawPerM: number) => clamp(Math.atan(yawPerM * RIVAL_CAR.wheelbaseM) * RIVAL_CAR.steeringRatio, -WHEEL_LIMIT, WHEEL_LIMIT);

/** A place on the rim; `angle` from the left, over the top. */
function onRim(angle: number): V3 {
  const [x, y, z] = RIVAL_CAR.wheel;
  const over = RIVAL_CAR.rimRadius * Math.sin(angle);
  return [x + RIVAL_CAR.rimRadius * Math.cos(angle), y + over * Math.sin(RIVAL_CAR.tilt), z + over * Math.cos(RIVAL_CAR.tilt)];
}

export const CAR_CONTROLS: RiderControls = {
  seat: () => RIVAL_CAR.seat,
  hand: (side, now: ControlsNow) => onRim((side === 0 ? Math.PI - HANDS_UP : HANDS_UP) - now.wheel),
  foot: (side) => {
    const { up, ahead, apart, slope } = RIVAL_CAR.pedals;
    return { ball: [RIVAL_CAR.seat[0] + (side === 0 ? -0.5 : 0.5) * apart, up, ahead], slope };
  },
  elbow: [0.7, -1, -0.3],
  knee: [0.35, 1, 0.5],
  toesOutDeg: 8,
};

/** Wheel and column in two meshes; `turn` takes the wheel's angle, plus = to the left. */
export function buildRivalWheel(track: <T extends { dispose: () => void }>(item: T) => T, wood: THREE.Material, iron: THREE.Material) {
  const { wheel, tilt, dashZ, rimRadius } = RIVAL_CAR;
  const s = STEERING_WHEEL;
  const group = new THREE.Group();
  group.name = 'rival-steering';
  group.position.set(...wheel);
  group.rotation.x = -tilt;
  const turning = new THREE.Group();
  const rim = new THREE.TorusGeometry(rimRadius, s.rimTube, 6, 24);
  rim.rotateX(Math.PI / 2);
  // Spokes run from the hub, set a little below the rim, straight out to it.
  const spokes = s.spokeAngles.map((a) => {
    const from = new THREE.Vector3(0, -s.dish, 0);
    const to = new THREE.Vector3(Math.sin(a) * rimRadius, 0, Math.cos(a) * rimRadius);
    const g = new THREE.CylinderGeometry(0.006, 0.0085, from.distanceTo(to), 5);
    g.translate(0, from.distanceTo(to) / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    return g.translate(0, -s.dish, 0);
  });
  const hub = new THREE.CylinderGeometry(s.hubRadius, s.hubRadius, s.hubHeight, 10).translate(0, -s.dish, 0);
  turning.add(new THREE.Mesh(track(rim), wood), new THREE.Mesh(track(mergeGeometries([...spokes, hub])), iron));
  // The column runs down through the dashboard.
  const length = (dashZ - wheel[2]) / Math.sin(tilt);
  const column = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, length, 8).translate(0, -s.dish - length / 2, 0)), iron);
  group.add(turning, column);
  return { group, turn: (angle: number) => (turning.rotation.y = angle) };
}
