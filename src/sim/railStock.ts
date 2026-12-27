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

/** F class motion (loco-nzr-f-1914.json dimensions, measured: HISTORY.md H-155, H-156). */
export const F_CLASS_MOTION = {
  wheelRadius: 0.457,
  crankRadius: 0.229,
  /** z of the axles (front to rear) in the model; they are not evenly spaced. */
  axleZ: [1.53, 0, -1.67],
  /** The cylinders slope: their line through the middle axle rises this much for each metre ahead. */
  pistonTilt: 0.066,
  conrodLength: 1.44,
  /** Crank pin rest phase per side (0 = up, a quarter turn ahead on the right). */
  phaseL: 0,
  phaseR: Math.PI / 2,
} as const;

/** Where the engine's smoke leaves it: the chimney's mouth, above the model's origin. */
export const F_CLASS_CHIMNEY = { topY: 3.42 + RAIL_FLANGE_DEPTH, z: 2.31 } as const;

/** The train, engine first (smokebox towards the wharf end of the line). */
export const SHUNTER_CONSIST: readonly RailVehicleSpec[] = [
  { id: 'loco-nzr-f-1914', halfLength: 3.55, halfWidth: 1, wheelRadius: 0.457 },
  { id: 'wagon-nzr-l-wool-1914', halfLength: 2.665, halfWidth: 1.08, wheelRadius: 0.311 },
  { id: 'wagon-nzr-l-grain-1914', halfLength: 2.665, halfWidth: 1.08, wheelRadius: 0.311 },
  { id: 'wagon-nzr-l-coal-1914', halfLength: 2.665, halfWidth: 1.08, wheelRadius: 0.311 },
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
  const rest = motionAt(phase);
  const now = motionAt(wheelAngle + phase);
  return {
    /** Coupling rod, crank pin and the connecting rod's pin end: offset from rest. */
    rodDy: now.pinY - rest.pinY,
    rodDz: now.pinZ - rest.pinZ,
    /** The connecting rod's pitch about X. */
    conPitch: now.pitch,
    /** Crosshead offset from rest, along its sloping bars. */
    crossDy: now.headY - rest.headY,
    crossDz: now.headZ - rest.headZ,
  };
}

/** Crank pin and crosshead for a crank angle (0 = up), in model coordinates above the rail top. */
export function motionAt(angle: number) {
  const { crankRadius: r, wheelRadius: R, axleZ, pistonTilt, conrodLength } = F_CLASS_MOTION;
  const y = r * Math.cos(angle);
  const z = r * Math.sin(angle);
  // Along the piston line and square to it.
  const n = Math.hypot(1, pistonTilt);
  const along = (z + y * pistonTilt) / n;
  const off = (y - z * pistonTilt) / n;
  const head = along + Math.sqrt(conrodLength ** 2 - off ** 2);
  const headY = R + (head * pistonTilt) / n;
  return { pinY: R + y, pinZ: axleZ[1] + z, headY, headZ: axleZ[1] + head / n, pitch: Math.asin((R + y - headY) / conrodLength) };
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
      con.node.position.set(con.x, con.y + m.rodDy, con.z + m.rodDz);
      con.node.rotation.set(m.conPitch, 0, 0);
    }
    if (xh) xh.node.position.set(xh.x, xh.y + m.crossDy, xh.z + m.crossDz);
  }
}
