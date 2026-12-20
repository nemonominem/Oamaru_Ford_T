// The 1914 Model T steering wheel (U-057): one spec, one builder.
//
// Period (HISTORY.md H-024, H-072): a 15-inch wheel with a wooden rim on a four-spoke iron spider, both painted
// black in 1914 (fordmodelt.net 1914 and 1916 pages, MTFCA); the brass spider and varnished rim are 1909-1913.
// Gilles's second reference photo (brass spider) is an earlier car. The spokes are dished: the hub sits below the rim plane on the column
// top, and each spoke runs straight out to the rim (C-131 G19, Gilles's reference 19 Dec: no S-curve). The spark and throttle quadrant sits under
// the wheel on the column (modelTGeometry.ts).
//
// Everything that touches the wheel reads these numbers: the rim mesh, the skinned driver's IK
// (src/sim/driverRig.ts), the Blender hands (tools/assets/specs/driver-*.json "gripBarRadius", checked equal to
// RIM_TUBE + GRIP_CLEARANCE by tests/driverRig.test.mjs) and the hands-off-the-spokes test.
//
// Frame: the wheel group's local frame. The rim lies in the XZ plane; +Z is 12 o'clock, +X is the driver's left;
// +Y is the column axis, pointing up and back towards the driver.
import * as THREE from 'three';

const INCH = 0.0254;

export const STEERING_WHEEL = {
  /** Overall diameter 15 in (1909-1916 cars; 16 in from 1917). */
  outerDiameter: 15 * INCH,
  /** Rim section radius (a 1-1/8 in wooden rim). */
  rimTube: 0.0143,
  /** Spokes at 45, 135, 225, 315 degrees from 12 o'clock: an X when the wheel is straight. */
  spokeAngles: [45, 135, 225, 315].map((d) => (d * Math.PI) / 180),
  /** Spoke section (cast, flattened oval): width in the wheel plane, thickness across it. */
  spokeWidth: 0.017,
  spokeThickness: 0.009,
  /** The hub sits this far below the rim plane (towards the column), giving the dished spider. */
  dish: 0.034,
  /** Sideways bow of each spoke at mid-length, in the wheel plane. 0 since C-131 G19: straight spokes, dish kept
   *  (was 0.012, which read as swooping S-curves from the cockpit camera). */
  spokeBow: 0,
  hubRadius: 0.031,
  hubHeight: 0.03,
} as const;

/**
 * Where the column and wheel sit in the chassis frame (+X left, +Y up, +Z forward; right-hand drive).
 * The column rises from the steering box at `columnFoot` along `columnAxis` (tilted 44 degrees back from vertical,
 * rotation.x = -tilt); the wheel sits `wheelAlongColumn` metres up it. U-057 moved the wheel 12 cm down the column
 * (0.62 m up it, was 0.74 m): its top had been at the driver's eye height, which left the hands level with his
 * face and his forearms vertical. The quadrant sits just under the hub.
 */
export const STEERING_MOUNT = {
  tilt: 0.77,
  columnFoot: new THREE.Vector3(-0.23, 0.678, 0.462),
  wheelAlongColumn: 0.62,
  quadrantBelowWheel: 0.06,
  columnRadius: 0.022,
} as const;

export function columnAxis(out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(0, Math.cos(STEERING_MOUNT.tilt), -Math.sin(STEERING_MOUNT.tilt));
}

/** Wheel centre (rim plane) in the chassis frame. */
export function wheelCentre(out = new THREE.Vector3()): THREE.Vector3 {
  return out.copy(STEERING_MOUNT.columnFoot).addScaledVector(columnAxis(), STEERING_MOUNT.wheelAlongColumn);
}

/** Rim centreline radius: half the overall diameter less the rim section. */
export const RIM_RADIUS = STEERING_WHEEL.outerDiameter / 2 - STEERING_WHEEL.rimTube;
/** The closed hand is modelled round a bar of this radius (rim section plus a glove's thickness). */
export const GRIP_CLEARANCE = 0.0012;
export const GRIP_BAR_RADIUS = STEERING_WHEEL.rimTube + GRIP_CLEARANCE;

export interface SteeringWheelMaterials {
  /** Painted wooden rim: black, a little gloss. */
  rim: THREE.Material;
  /** Painted cast spider and hub. */
  spider: THREE.Material;
  /** Nut on the hub. */
  nut: THREE.Material;
}

/** Spoke centreline from the hub edge to the inside of the rim (wheel-local), for the mesh and for tests. */
export function spokeCurve(angle: number): THREE.CatmullRomCurve3 {
  const s = STEERING_WHEEL;
  const r0 = s.hubRadius * 0.8;
  const r1 = RIM_RADIUS - s.rimTube * 0.3;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const r = r0 + (r1 - r0) * t;
    // Dish: the spoke leaves the hub steeply and flattens towards the rim.
    const y = -s.dish * (1 - t) * (1 - t);
    // Bow: sideways in the plane, zero at both ends.
    const side = s.spokeBow * Math.sin(Math.PI * t);
    const a = angle + side / Math.max(r, 1e-3);
    pts.push(new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a)));
  }
  return new THREE.CatmullRomCurve3(pts);
}

/**
 * Builds the wheel as children of `group` (the steering wheel's turning group). Returns the meshes by part so
 * the caller can track geometries and tests can measure them.
 */
export function buildSteeringWheel(group: THREE.Group, mats: SteeringWheelMaterials, track: <T extends { dispose: () => void }>(g: T) => T = (g) => g) {
  const s = STEERING_WHEEL;
  const rim = new THREE.Mesh(track(new THREE.TorusGeometry(RIM_RADIUS, s.rimTube, 12, 48)), mats.rim);
  rim.name = 'steering-rim';
  rim.rotation.x = Math.PI / 2;
  group.add(rim);

  // Flattened oval section, extruded along each spoke curve. The shape's x is laid along the curve's binormal,
  // which for these near-planar curves is the wheel normal, so the wide side lies in the wheel plane.
  const section = new THREE.Shape();
  const hw = s.spokeWidth / 2;
  const ht = s.spokeThickness / 2;
  section.absellipse(0, 0, ht, hw, 0, Math.PI * 2, false, 0);
  const spokes: THREE.Mesh[] = [];
  for (const angle of s.spokeAngles) {
    const geo = track(
      new THREE.ExtrudeGeometry(section, { steps: 16, bevelEnabled: false, extrudePath: spokeCurve(angle), curveSegments: 10 })
    );
    const spoke = new THREE.Mesh(geo, mats.spider);
    spoke.name = 'steering-spoke';
    group.add(spoke);
    spokes.push(spoke);
  }

  // Hub boss on the column top, its cap and the wheel nut.
  const hub = new THREE.Mesh(
    track(new THREE.CylinderGeometry(s.hubRadius, s.hubRadius * 1.12, s.hubHeight, 20)),
    mats.spider
  );
  hub.name = 'steering-hub';
  hub.position.y = -s.dish - s.hubHeight * 0.35;
  group.add(hub);
  const nut = new THREE.Mesh(track(new THREE.CylinderGeometry(0.011, 0.013, 0.014, 6)), mats.nut);
  nut.position.y = hub.position.y + s.hubHeight / 2 + 0.006;
  group.add(nut);
  return { rim, spokes, hub, nut };
}
