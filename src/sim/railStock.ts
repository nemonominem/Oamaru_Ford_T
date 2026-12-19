/**
 * The harbour train: which vehicles it is made of, how they are coupled, and how their wheels and motion move.
 *
 * Models (tools/assets/specs, built by Blender, HISTORY.md H-019, H-080..H-082, APPLICATIONS.md A-020):
 * - loco-nzr-f-1914: NZR F class 0-6-0 saddle tank, the standard NZR shunter (F 111 was sold to the Oamaru
 *   Harbour Board in 1934). Which engine shunted Oamaru in 1914 is unverified, so it carries no number.
 * - wagon-nzr-l-*-1914: NZR L class four-wheel high-side wagons with wool, grain and coal.
 *
 * Every vehicle's GLB has its origin 0.025 m below the rail top (the flange bottoms), +Z forward, and named
 * nodes the game moves: axle_N (wheelsets, origin at the axle), and on the engine rod_L/R (coupling rods),
 * conrod_L/R (connecting rods, origin at the crank pin) and crosshead_L/R. Pure data and maths here, plus one
 * function that poses those nodes; no loading.
 */
import type * as THREE from 'three';

export type RailVehicleId =
  | 'loco-nzr-f-1914'
  | 'wagon-nzr-l-wool-1914'
  | 'wagon-nzr-l-grain-1914'
  | 'wagon-nzr-l-coal-1914';

export interface RailVehicleSpec {
  id: RailVehicleId;
  /** Buffer face to vehicle centre (half the length over buffers), m. Must match the asset spec. */
  halfLength: number;
  /** Half the widest part (running plate / body), m. */
  halfWidth: number;
  wheelRadius: number;
}

/** Flange depth: the GLB origin is this far below the rail top. */
export const RAIL_FLANGE_DEPTH = 0.025;

/** F class motion (loco-nzr-f-1914.json dimensions): crank radius, axle positions, crosshead rest. */
export const F_CLASS_MOTION = {
  wheelRadius: 0.457,
  crankRadius: 0.229,
  /** z of the axles (front to rear) in the model. */
  axleZ: [1.15, -0.45, -2.05],
  crossheadRestZ: 1.85,
  /** Crank pin rest phase per side (0 = up, a quarter turn ahead on the right). */
  phaseL: 0,
  phaseR: Math.PI / 2,
} as const;

/** The train, engine first (smokebox towards the wharf end of the line). */
export const SHUNTER_CONSIST: readonly RailVehicleSpec[] = [
  { id: 'loco-nzr-f-1914', halfLength: 3.55, halfWidth: 1.15, wheelRadius: 0.457 },
  { id: 'wagon-nzr-l-wool-1914', halfLength: 2.665, halfWidth: 1.08, wheelRadius: 0.381 },
  { id: 'wagon-nzr-l-grain-1914', halfLength: 2.665, halfWidth: 1.08, wheelRadius: 0.381 },
  { id: 'wagon-nzr-l-coal-1914', halfLength: 2.665, halfWidth: 1.08, wheelRadius: 0.381 },
];

/** Distance along the track from the engine's centre back to each vehicle's centre (buffers touching). */
export const SHUNTER_OFFSETS: readonly number[] = (() => {
  const out: number[] = [0];
  for (let i = 1; i < SHUNTER_CONSIST.length; i++) {
    out.push(out[i - 1] + SHUNTER_CONSIST[i - 1].halfLength + SHUNTER_CONSIST[i].halfLength);
  }
  return out;
})();

/** Plan box of each vehicle (car-footprint convention: front/rear along the heading). */
export const SHUNTER_BOXES: readonly { halfWidth: number; front: number; rear: number }[] = SHUNTER_CONSIST.map(
  (v) => ({ halfWidth: v.halfWidth, front: v.halfLength, rear: v.halfLength })
);

/** From the engine's centre back to the rear buffer of the last wagon, m. */
export const SHUNTER_REAR_REACH =
  SHUNTER_OFFSETS[SHUNTER_OFFSETS.length - 1] + SHUNTER_CONSIST[SHUNTER_CONSIST.length - 1].halfLength;

/**
 * Engine motion for a wheel angle (rad, positive = rolling forward): where the crank pin, the connecting rod and
 * the crosshead are, relative to their rest positions in the model. Pure, so it can be tested.
 */
export function fClassMotion(wheelAngle: number, phase: number) {
  const { crankRadius: r, wheelRadius: R, axleZ, crossheadRestZ } = F_CLASS_MOTION;
  const a = wheelAngle + phase;
  // Crank pin on the driving (middle) axle, in model coordinates (y above the axle centre's rail-top height R).
  const pinY = R + r * Math.cos(a);
  const pinZ = axleZ[1] + r * Math.sin(a);
  const restPinY = R + r * Math.cos(phase);
  const restPinZ = axleZ[1] + r * Math.sin(phase);
  const conLength = Math.hypot(crossheadRestZ - restPinZ, R - restPinY);
  // Crosshead runs on the piston line y = R.
  const pitch = Math.asin(Math.max(-1, Math.min(1, (pinY - R) / conLength)));
  const crossZ = pinZ + conLength * Math.cos(pitch);
  return {
    /** Coupling rod and crank pin offset from rest (dy, dz). */
    rodDy: r * Math.cos(a) - r * Math.cos(phase),
    rodDz: r * Math.sin(a) - r * Math.sin(phase),
    /** Connecting rod: offset of its pin end from rest and its pitch about X. */
    conDy: pinY - restPinY,
    conDz: pinZ - restPinZ,
    conPitch: pitch,
    /** Crosshead offset along Z from rest. */
    crossDz: crossZ - crossheadRestZ,
    conLength,
  };
}

interface Rest {
  node: THREE.Object3D;
  x: number;
  y: number;
  z: number;
}

/** The moving nodes of one mounted vehicle, with their rest positions. */
export interface RailVehicleRig {
  axles: Rest[];
  rods: { L?: Rest; R?: Rest };
  conrods: { L?: Rest; R?: Rest };
  crossheads: { L?: Rest; R?: Rest };
}

export function findRailRig(root: THREE.Object3D): RailVehicleRig {
  const rig: RailVehicleRig = { axles: [], rods: {}, conrods: {}, crossheads: {} };
  const rest = (node: THREE.Object3D): Rest => ({ node, x: node.position.x, y: node.position.y, z: node.position.z });
  root.traverse((o) => {
    const n = o.name;
    if (/^axle_\d+$/.test(n)) rig.axles.push(rest(o));
    const m = /^(rod|conrod|crosshead)_(L|R)$/.exec(n);
    if (m) {
      const side = m[2] as 'L' | 'R';
      if (m[1] === 'rod') rig.rods[side] = rest(o);
      else if (m[1] === 'conrod') rig.conrods[side] = rest(o);
      else rig.crossheads[side] = rest(o);
    }
  });
  return rig;
}

/** Pose a mounted vehicle for its wheel angle (distance travelled / wheel radius). */
export function poseRailRig(rig: RailVehicleRig, wheelAngle: number): void {
  for (const a of rig.axles) a.node.rotation.x = wheelAngle;
  for (const side of ['L', 'R'] as const) {
    const phase = side === 'L' ? F_CLASS_MOTION.phaseL : F_CLASS_MOTION.phaseR;
    const rod = rig.rods[side];
    const con = rig.conrods[side];
    const xh = rig.crossheads[side];
    if (!rod && !con && !xh) continue;
    const m = fClassMotion(wheelAngle, phase);
    if (rod) rod.node.position.set(rod.x, rod.y + m.rodDy, rod.z + m.rodDz);
    if (con) {
      con.node.position.set(con.x, con.y + m.conDy, con.z + m.conDz);
      con.node.rotation.set(m.conPitch, 0, 0);
    }
    if (xh) xh.node.position.set(xh.x, xh.y, xh.z + m.crossDz);
  }
}
