// Skinned driver from the Blender pipeline (tools/assets/specs/driver-*.json) with runtime IK that keeps both
// hands closed on the steering rim (U-035).
//
// The GLB carries one armature. Gilles is one mesh, his own arms and fingers included (U-074: OwnArm below,
// tools/assets/builders/organic_arms.py); Arthur is two, "body" and "arms" (sleeves and closed hands from code). At
// attach the body is split by bone weight into what the cockpit eye sits inside (head, neck, hat, collar) and the rest,
// so the driver sees his own chest, lap, legs and boots (U-064). Arthur's hands are modelled closed round a bar of the
// rim's section; Gilles's are closed round it by the clip "grip", mixed in here. The non-deforming child bone
// grip_L / grip_R sits at the centre of that bar with its +Y axis along the bar. Each frame:
//   1. GripPlanner (gripPlanner.ts) says where on the rim each hand holds: it turns with the wheel, stays in a gap
//      between spokes and on its own side, and re-grips (lift, move, close) when the wheel carries it too far;
//   2. each hand is turned rigidly so its grip bone lies on the rim, along the rim tangent, with the hand rolled
//      about the rim by GRIP_TUNING.handRoll (knuckles on top, wrist on the driver's side; U-057);
//   3. a two-bone solve (shoulder -> elbow -> wrist) with an out-and-down elbow pole sets the arm;
//   4. the legs are solved the same way onto the pedals (left foot clutch, right foot brake).
// All bone rotations are set as "rest rotation, then a delta that maps a rest frame onto the wanted frame",
// computed in the figure's own space, so they do not depend on how Blender oriented the bones.
//
// The primitive driver from characterModels.ts stays as the fallback: it is built first and hidden only when
// this rig is attached. attachSkinnedDriver() swaps the methods of the existing KiwiDriverRig object, so code
// that already holds it (the viewport, the seat audit) keeps working.
import * as THREE from 'three';
import { hatOn } from './headgear';
import { cloneFigure } from './figureClone';
import { halfBones } from './halfBones';
import { settleShape } from './seatedShape';
import type { KiwiDriverRig } from './characterModels';
import { RIM_RADIUS } from './steeringWheel';
import { GripPlanner, REGRIP_LIFT, type Side } from './gripPlanner';

export { RIM_RADIUS };
// Where the hands hold the rim, and when they re-grip, is decided by GripPlanner (src/sim/gripPlanner.ts).
export { HOME as BASE_GRIP_ANGLE } from './gripPlanner';
/**
 * How the closed hand sits round the rim (U-057): the hand frame is set from the rim, not from the forearm.
 * HAND_ROLL is the angle, about the rim, between "fingers straight through the wheel plane" (0) and "fingers
 * pointing outward in the wheel plane" (90 degrees). At 40 degrees the wrist sits about 8 cm on the driver's side
 * of the rim and a little inside it, the back of the hand faces up and back towards the driver, the knuckles lie
 * along the top of the rim and the fingers wrap round its far side. Deriving the hand from the forearm instead
 * (before U-057) let the low shoulders roll the hand behind the rim, palm towards the driver, with the forearm
 * passing under the spokes.
 */
export const GRIP_TUNING = {
  /**
   * Hand roll about the rim, radians: 0 = fingers straight through the wheel plane (palm towards the wheel centre),
   * 90 degrees = fingers pointing outward in the plane (palm flat on the rim, wrist down in the plane). At 50 the
   * knuckles lie along the top of the rim, the back of the hand faces the driver, and the wrist stays a forearm's
   * thickness (about 7 cm) on his side of the rim, so the cuffs and sleeves clear the spokes. It is fixed rather
   * than taken from the forearm: a forearm-driven roll flips when a hand slides past 3 or 9 o'clock.
   */
  handRoll: (50 * Math.PI) / 180,
  /**
   * Below 3 or 9 o'clock the forearm comes up to the rim from under it, so the hand rolls back towards "fingers
   * through the plane" to keep the wrist natural: from handRoll at lowRollFrom (angle from 12 o'clock) down to
   * lowRoll at lowRollTo. Continuous in the grip angle, so a hand never flips.
   */
  lowRollFrom: (75 * Math.PI) / 180,
  lowRollTo: (112 * Math.PI) / 180,
  lowRoll: (15 * Math.PI) / 180,
  /**
   * The roll of a hand with its own finger bones (OwnArm), by the same rule but freer: it holds the bar aslant across the palm,
   * so the wrist need not stand off the rim. High on the wheel the back of the hand comes over the rim, low down the palm
   * lies against its outside. Chosen for the straightest wrist at each place: under 50 degrees anywhere in the band.
   */
  ownHand: { from: (62 * Math.PI) / 180, to: (112 * Math.PI) / 180, high: (20 * Math.PI) / 180, low: (-10 * Math.PI) / 180 },
  /**
   * Elbow pole in figure space as (outward, up, forward). A seated driver of the period holds his elbows out from
   * his sides and down, forearms rising to the rim (U-057, Gilles 18 Dec: "the elbows are all wrong, they
   * shouldn't be in"). The right elbow may come out over the top of the body side (y 0.99), as a driver's does
   * on a touring car's low side, but not through it (tests/driverRig.test.mjs).
   */
  pole: [0.5, -0.5, -0.75] as [number, number, number],
};

/**
 * How the driver sits (U-057 round 3). Upright, his shoulders were 33 cm behind the rim, so the elbows folded down
 * under the wheel and the forearms rose almost vertically to the hands, and the cockpit eye was under half a metre
 * from the hub, so the wheel filled the lower view. A Model T driver sits back against the seat: the torso leans
 * back from the hips by `recline` (radians about the hips' side axis; negative = back; 12 degrees), which puts the
 * shoulders 36 to 47 cm from their grips across the lock and the eye 58 cm from the hub, with both hands inside
 * the cockpit view. Chosen from a CI sweep of recline, hand roll and elbow pole on PR #43's rig (19 Dec); round 2
 * (PR #47) has since set the elbows out and down and eased the hand roll near full lock, which this keeps.
 *
 * The cockpit eye (`SkinnedDriver.eyeInCab`) belongs to the car, one place for every driver: that of the eye of a man of
 * 1.78 m sitting so. A shorter driver sits nearer the wheel (`sitsForward`), but an eye that went with her would bring the
 * hub inside 55 cm and push the hands out of the view; at her own eye level the rail across the windscreen (1.375 m) would
 * lie on the horizon, over the road (U-075). Only the nod below follows the figure's own head.
 */
export const DRIVER_POSTURE = {
  recline: -0.21,
  /**
   * The cockpit eye, frame of the cab. In the Ford 1.72 high, two thirds up the upper pane; the driver in the photograph of H-136 has
   * his at 1.71, the figures theirs at 1.69 (FORD.sitUp). It stays 14 cm behind the figure's own eyes, or the hands leave the view.
   */
  eye: new THREE.Vector3(-0.23, 1.45, -0.4665),
  /** Upright field of view, degrees. At 64 the near side of the car was drawn up to twice as wide as straight ahead; at 56 the far screen post is out of the picture. */
  lens: { fov: 58, portrait: 16 },
};

/**
 * Looking down in the cockpit view (U-064, U-092). The resting eye (`eyeInCab`) is set for the road and the wheel, and
 * sits about 14 cm behind the figure's own eyes, over the opening of his collar. A head that looks down nods about the base of the neck
 * and carries the eyes forward, whichever way it is turned: `share` is how much of the way from the resting eye to the
 * figure's own nodding eyes the camera goes, reached at `fullAt` radians of downward look. 0 at a level gaze, so the driving view is
 * unchanged. At 0.35, and always towards the bonnet, the cut neck and the inside of the collar stood at the lower edge of the picture; at
 * 0.6 they are out of it for every driver, on a tall phone too, and hands, sleeves and lap are left.
 */
export const GLANCE_DOWN = { share: 0.6, fullAt: 0.45 };

/** Bones whose triangles the cockpit camera sits inside; everything else of the body stays visible to the driver. */
/** How far the fingers open, of the whole way, at the top of a re-grip. */
const REGRIP_OPENS = 0.6;

/**
 * A man who reaches far brings his shoulder along: past the share `from` of his arm's length the shoulder goes the rest of the way towards
 * the hand, `most` metres of his own height at the most. So arms of their true length hold the wheel at full lock with the elbow bent.
 */
export const SHOULDER_REACH = { from: 0.94, most: 0.07 };

const HEAD_BONES = ['head', 'neck'];
/**
 * How a turn of the head is shared out, and the furthest it goes: about 50 degrees. All of it on neck and head swung the chin out over
 * the collar, so the head looked half off (Gilles, 24 Dec 2026). `size`: the generated head and neck are small and thin for the coat
 * (0.237 m with the cap on a man of 1.775 m); scaled about the foot of the neck. A figure whose head was made to measure says so itself
 * (FigureNotes.headScale).
 */
const HEAD_CARRIAGE = { chest: 0.2, neck: 0.35, head: 0.45, mostRad: 0.85, size: 1.12 } as const;
/**
 * The shirt front and tie go with the collar: they are flat pieces set on the coat to be seen from in front, and from
 * the driver's own eyes their top edge reads as a white block on his chest.
 */
const COLLAR_MATERIALS = ['shirt', 'tie'];
/** Hides the head from the cockpit camera while it still casts its shadow. */
const headShadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

// Where the figure's hip joint sits in the chassis frame: on the front cushion (top y 0.70), far enough ahead of
// the seat back (front face near z -0.45) that the coat's back clears it. The rig root stays where the primitive driver's root is, because the viewport moves
// root.position.y with the suspension.
const HIP_IN_CHASSIS = new THREE.Vector3(0.012, 0.79, -0.312);
/** Left and right knee, outwards for each part up. */
const KNEES: [number, number] = [0.25, 0.05];
// Right body side panel (modelTGeometry.ts rightSide: inner face x -0.46, top y 0.99). The right elbow may come out
// over it but its sleeve (this radius; a generated dust coat's is wider) must stay above the top edge or inside the inner face.
const SIDE_INNER_X = -0.46;
const SIDE_TOP_Y = 0.99;
const ELBOW_SLEEVE_CLEAR = { modelled: 0.055, own: 0.072 };
// Pedal tops (chassis): clutch -0.14, brake -0.32 in x; y 0.56, z 0.06 (modelTGeometry.ts).
const PEDAL_LEFT = new THREE.Vector3(-0.14, 0.56, 0.06);
const PEDAL_RIGHT = new THREE.Vector3(-0.32, 0.56, 0.06);


interface ChainRest {
  upper: THREE.Bone;
  lower: THREE.Bone;
  end: THREE.Bone;
  lenUpper: number;
  lenLower: number;
  qUpper: THREE.Quaternion; // rest rotations in figure space
  qLower: THREE.Quaternion;
  qEnd: THREE.Quaternion;
  upper0: THREE.Vector3; // rest directions in figure space
  lower0: THREE.Vector3;
}

interface HandRest extends ChainRest {
  /** Where the shoulder sits on the chest at rest. */
  shoulder0: THREE.Vector3;
  grip: THREE.Bone;
  gripOffset0: THREE.Vector3; // rest (grip head - wrist) in figure space
  d0: THREE.Vector3;
  n0: THREE.Vector3;
  g0: THREE.Vector3;
  /** Only a figure with its own arms and hands (builders/organic_arms.py) has these. */
  own: OwnArm | null;
}

/** The bones that make one sleeve bend and turn smoothly, and the fingers. */
interface OwnArm {
  /** Halfway between upper arm and forearm; twist and cuff take half and all of the hand's turn about the forearm. */
  elbow: THREE.Bone;
  twist: THREE.Bone;
  cuff: THREE.Bone;
  qElbow: THREE.Quaternion; // rest rotations in figure space
  qTwist: THREE.Quaternion;
  qCuff: THREE.Quaternion;
  digits: { bone: THREE.Bone; open: THREE.Quaternion; closed: THREE.Quaternion }[];
}

export interface SkinnedDriver {
  figure: THREE.Object3D;
  bodyGroup: THREE.Group;
  armsGroup: THREE.Group;
  /** What the driver does not see of himself: head, hat and neck (split off by bone weight), collar, shirt front, tie. */
  headParts: THREE.SkinnedMesh[];
  grips: Record<Side, THREE.Bone>;
  /** Rim point and tangent (chassis frame) each hand was last put on; for tests and QA. */
  lastTargets: Record<Side, { point: THREE.Vector3; tangent: THREE.Vector3 }>;
  /** Hand roll about the rim each hand was last given (radians, GRIP_TUNING.handRoll); for tests and QA. */
  lastRoll: Record<Side, number>;
  /** The holds GripPlanner gave on the last update (plane angle, lift, re-gripping or not). */
  lastHolds: Record<Side, import('./gripPlanner').HandHold>;
  /** Where the driver's eyes are with the posture applied and a level gaze (chassis frame). */
  eyeInCab: THREE.Vector3;
  /** The cockpit camera's eye for a head pitch (radians, negative = looking down) and yaw (positive = left): GLANCE_DOWN. Chassis frame. */
  eyeAt: (headPitch: number, headYaw: number, out: THREE.Vector3) => THREE.Vector3;
  updatePose: KiwiDriverRig['updatePose'];
  setFirstPersonMode: (isCockpit: boolean) => void;
}

const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

/** Rotation that maps the orthonormal frame (a0, b0, a0 x b0) onto (a, b, a x b). b is made perpendicular. */
function frameDelta(a0: THREE.Vector3, b0: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, out: THREE.Quaternion) {
  const x0 = a0.clone().normalize();
  const y0 = b0.clone().addScaledVector(x0, -b0.dot(x0)).normalize();
  const z0 = new THREE.Vector3().crossVectors(x0, y0);
  const x1 = a.clone().normalize();
  const y1 = b.clone().addScaledVector(x1, -b.dot(x1)).normalize();
  const z1 = new THREE.Vector3().crossVectors(x1, y1);
  _m1.makeBasis(x0, y0, z0);
  _m2.makeBasis(x1, y1, z1);
  _m1.transpose();
  _m2.multiply(_m1);
  return out.setFromRotationMatrix(_m2);
}

/**
 * Split a skinned mesh into the triangles that hang on the given bones and the rest. The attributes are shared; only
 * the index differs. Returns the head part (the mesh itself when all of it hangs on those bones), or null.
 */
function splitOffBones(sm: THREE.SkinnedMesh, bones: string[]): THREE.SkinnedMesh | null {
  const slots = new Set(sm.skeleton.bones.flatMap((b, i) => (bones.includes(b.name) ? [i] : [])));
  const { skinIndex, skinWeight, position } = sm.geometry.attributes;
  const onBones = (v: number) => {
    let w = 0;
    for (let c = 0; c < 4; c++) if (slots.has(skinIndex.getComponent(v, c))) w += skinWeight.getComponent(v, c);
    return w > 0.5;
  };
  const index = sm.geometry.index;
  const count = index ? index.count : position.count;
  const head: number[] = [];
  const rest: number[] = [];
  for (let i = 0; i < count; i += 3) {
    const tri = [i, i + 1, i + 2].map((k) => (index ? index.getX(k) : k));
    (tri.some(onBones) ? head : rest).push(...tri);
  }
  if (head.length === 0) return null;
  if (rest.length === 0) return sm;
  const part = (idx: number[]) => {
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(sm.geometry.attributes)) g.setAttribute(name, attr);
    g.setIndex(idx);
    return g;
  };
  const headMesh = sm.clone();
  headMesh.name = `${sm.name}_head`;
  headMesh.geometry = part(head);
  sm.geometry = part(rest);
  sm.parent!.add(headMesh);
  return headMesh;
}

/**
 * What a figure's builder says about its own head (GLB extras on the armature, tools/assets/builders/organic.py):
 * the scale to give it (a head made to measure needs none) and where its eyes are from the head joint, which cannot be
 * found in the mesh when they are only painted on.
 */
interface FigureNotes {
  /** Per hand, in the rest pose: along the fingers, out of the palm, along the bar it holds (three vectors in a row). */
  handFrameL?: number[];
  handFrameR?: number[];
  headScale?: number;
  /** How far in front of HIP_IN_CHASSIS a shorter driver sits, metres. */
  sitsForward?: number;
  /** The cushion under a shorter driver, metres: without it the door's top edge pushes the elbow above the shoulder. */
  sitsHigher?: number;
  /** How far the elbow joint keeps from the door, metres: the arm's own radius there, sleeve included. */
  elbowRoom?: number;
  /** Which way the elbows point (outward, up, forward) instead of GRIP_TUNING.pole: a stout driver sits nearer the wheel, his arms bend more, and
   * the more they bend the more this shows. */
  elbowPole?: [number, number, number];
  /** How far the left and the right knee lean outwards for each part they point up (KNEES); one who sits further back has them under the wheel. */
  knees?: [number, number];
  /** Thicker soles than the pedals are set for, metres. */
  soles?: number;
  eyesFromHead?: [number, number, number];
}

function readFigureNotes(figure: THREE.Object3D): FigureNotes {
  let notes: FigureNotes = {};
  figure.traverse((o) => {
    if (o.userData.headScale !== undefined || o.userData.eyesFromHead !== undefined || o.userData.handFrameL !== undefined) notes = o.userData as FigureNotes;
  });
  return notes;
}

/** Splits what a first-person camera sits inside (head, neck, collar) off a figure's meshes, so it can be hidden. */
export function splitHead(meshes: THREE.SkinnedMesh[]): {
  headParts: THREE.SkinnedMesh[];
  /** Hidden from the camera; the head still casts its shadow. */
  setHeadHidden: (hidden: boolean) => void;
} {
  const headParts = meshes
    .map((sm) => (COLLAR_MATERIALS.includes((sm.material as THREE.Material).name) ? sm : splitOffBones(sm, HEAD_BONES)))
    .filter((sm): sm is THREE.SkinnedMesh => sm !== null);
  const hidden: THREE.Mesh[] = [...headParts, ...new Set(meshes.flatMap((sm) => hatOn(sm) ?? []))];
  const materials = hidden.map((sm) => sm.material);
  return {
    headParts,
    setHeadHidden: (away) => hidden.forEach((sm, i) => (sm.material = away ? headShadowOnly : materials[i])),
  };
}

export function attachSkinnedDriver(
  rig: KiwiDriverRig,
  gltf: { scene: THREE.Object3D; animations?: THREE.AnimationClip[] },
  chassisGroup: THREE.Group,
  steeringWheel: THREE.Group
): SkinnedDriver {
  const figure = cloneFigure(gltf.scene);
  settleShape(figure, true);
  const own = readFigureNotes(figure);
  figure.name = 'skinned-driver';
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'skinned-driver-body';
  const armsGroup = new THREE.Group();
  armsGroup.name = 'skinned-driver-arms';
  figure.add(bodyGroup, armsGroup);
  const skinned: THREE.SkinnedMesh[] = [];
  figure.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh) skinned.push(sm);
  });
  figure.updateMatrixWorld(true);
  for (const sm of skinned) {
    // Blender names the material slices arms_1, arms_2 ... / body_1 ...
    (sm.name.startsWith('arms') ? armsGroup : bodyGroup).attach(sm);
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.frustumCulled = false; // bind-pose bounds do not follow the IK
  }
  const { headParts, setHeadHidden } = splitHead(skinned.filter((sm) => sm.parent === bodyGroup));

  const bone = (name: string) => {
    const b = figure.getObjectByName(name) as THREE.Bone | undefined;
    if (!b) throw new Error(`skinned driver: bone ${name} missing`);
    return b;
  };

  // Rest data in figure space (the figure is at the origin of its own frame here).
  const restQ = (b: THREE.Bone) => b.getWorldQuaternion(new THREE.Quaternion());
  const restP = (b: THREE.Bone) => b.getWorldPosition(new THREE.Vector3());
  const chain = (upper: string, lower: string, end: string): ChainRest => {
    const u = bone(upper);
    const l = bone(lower);
    const e = bone(end);
    const pu = restP(u);
    const pl = restP(l);
    const pe = restP(e);
    return {
      upper: u,
      lower: l,
      end: e,
      lenUpper: pl.distanceTo(pu),
      lenLower: pe.distanceTo(pl),
      qUpper: restQ(u),
      qLower: restQ(l),
      qEnd: restQ(e),
      upper0: pl.clone().sub(pu).normalize(),
      lower0: pe.clone().sub(pl).normalize(),
    };
  };
  const closedHand = gltf.animations?.find((clip) => clip.name === 'grip');
  const ownArm = (side: Side): OwnArm | null => {
    if (!closedHand) return null;
    const [elbow, twist, cuff] = ['elbow', 'twist', 'cuff'].map((name) => bone(`${name}_${side}`));
    const digits = closedHand.tracks.flatMap((track) => {
      const name = track.name.replace('.quaternion', '');
      if (!new RegExp(`^(index|middle|ring|pinky|thumb)\\d_${side}$`).test(name)) return [];
      const b = bone(name);
      return [{ bone: b, open: b.quaternion.clone(), closed: new THREE.Quaternion().fromArray(track.values) }];
    });
    return { elbow, twist, cuff, qElbow: restQ(elbow), qTwist: restQ(twist), qCuff: restQ(cuff), digits };
  };
  const hand = (side: Side): HandRest => {
    const c = chain(`upperarm_${side}`, `forearm_${side}`, `hand_${side}`);
    const grip = bone(`grip_${side}`);
    const x = side === 'L' ? 1 : -1;
    // The hands from code (figure.py) hang straight down, palms to the thighs, thumbs forward.
    const frame = own[`handFrame${side}`] ?? [0, -1, 0, -x, 0, 0, 0, 0, 1];
    const [d0, n0, g0] = [0, 3, 6].map((at) => new THREE.Vector3().fromArray(frame, at));
    return { ...c, shoulder0: c.upper.position.clone(), grip, gripOffset0: restP(grip).sub(restP(c.end)), d0, n0, g0, own: ownArm(side) };
  };
  const hands: Record<Side, HandRest> = { L: hand('L'), R: hand('R') };
  const legs: Record<Side, ChainRest> = {
    L: chain('thigh_L', 'shin_L', 'foot_L'),
    R: chain('thigh_R', 'shin_R', 'foot_R'),
  };
  const halvesFollow = halfBones(figure);
  // The foot bone runs ankle -> toe in the rest pose (bone +Y).
  const toeRest: Record<Side, THREE.Vector3> = {
    L: new THREE.Vector3(0, 1, 0).applyQuaternion(legs.L.qEnd),
    R: new THREE.Vector3(0, 1, 0).applyQuaternion(legs.R.qEnd),
  };
  const hips = bone('hips');
  const head = bone('head');
  const neck = bone('neck');
  const hipRestY = restP(hips).y;
  const restLocal = new Map<THREE.Bone, THREE.Quaternion>();
  figure.traverse((o) => {
    if ((o as THREE.Bone).isBone) restLocal.set(o as THREE.Bone, o.quaternion.clone());
  });

  neck.scale.setScalar(own.headScale ?? HEAD_CARRIAGE.size); // the head goes with it

  // Put the figure in the root so its hip joint lands on the seat.
  // The root sits at the driver's x already (-0.23), so the figure is centred on the steering column.
  figure.position.set(
    HIP_IN_CHASSIS.x,
    HIP_IN_CHASSIS.y + (own.sitsHigher ?? 0) - hipRestY - rig.root.position.y,
    HIP_IN_CHASSIS.z + (own.sitsForward ?? 0) - rig.root.position.z
  );
  rig.root.add(figure);

  // ---- helpers in figure space ----
  const figInv = new THREE.Matrix4();
  const figWorld = new THREE.Matrix4();
  const figQuatInv = new THREE.Quaternion();
  const toFigure = (worldPoint: THREE.Vector3, out: THREE.Vector3) => out.copy(worldPoint).applyMatrix4(figInv);
  const dirToFigure = (worldDir: THREE.Vector3, out: THREE.Vector3) =>
    out.copy(worldDir).applyQuaternion(figQuatInv).normalize();
  const figPos = (b: THREE.Object3D, out: THREE.Vector3) => toFigure(b.getWorldPosition(out), out);
  const setFigQuat = (b: THREE.Bone, qFig: THREE.Quaternion) => {
    const parent = b.parent!;
    parent.getWorldQuaternion(_q1);
    _q1.premultiply(figQuatInv); // parent rotation in figure space
    b.quaternion.copy(_q1.invert().multiply(qFig));
    b.updateMatrixWorld(true);
  };
  const rotateFig = (b: THREE.Bone, axisFig: THREE.Vector3, angle: number) => {
    b.getWorldQuaternion(_q2).premultiply(figQuatInv);
    _q2.premultiply(_q1.setFromAxisAngle(axisFig, angle));
    setFigQuat(b, _q2.clone());
  };

  /** Brings the shoulder of an arm along towards a hand far away (SHOULDER_REACH); near by it lies where the body has it. */
  const shoulderAlong = (hr: HandRest, wrist: THREE.Vector3) => {
    hr.upper.position.copy(hr.shoulder0);
    hr.upper.updateWorldMatrix(true, false);
    const S = figPos(hr.upper, new THREE.Vector3());
    const way = wrist.clone().sub(S);
    const beyond = way.length() - SHOULDER_REACH.from * (hr.lenUpper + hr.lenLower);
    if (beyond > 0) {
      S.addScaledVector(way.normalize(), Math.min(beyond, SHOULDER_REACH.most)).applyMatrix4(figWorld);
      hr.upper.position.copy(hr.upper.parent!.worldToLocal(S));
    }
    hr.upper.updateMatrixWorld(true);
  };

  /** Elbow (or knee) position for a two-bone chain reaching `target`, bent towards `pole` (figure space). */
  const elbowFor = (c: ChainRest, target: THREE.Vector3, pole: THREE.Vector3) => {
    const S = figPos(c.upper, new THREE.Vector3());
    const toT = target.clone().sub(S);
    const a = c.lenUpper;
    const b = c.lenLower;
    const dist = THREE.MathUtils.clamp(toT.length(), Math.abs(a - b) + 1e-3, a + b - 1e-4);
    const dir = toT.normalize();
    const cos = THREE.MathUtils.clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
    const sin = Math.sqrt(1 - cos * cos);
    const p = pole.clone().addScaledVector(dir, -pole.dot(dir));
    if (p.lengthSq() < 1e-8) p.set(1, 0, 0).addScaledVector(dir, -dir.x);
    p.normalize();
    const E = S.clone().addScaledVector(dir, a * cos).addScaledVector(p, a * sin);
    const T = S.clone().addScaledVector(dir, dist);
    return { S, E, T, p };
  };

  /** Two-bone solve; returns the elbow/knee position and the reached end position (figure space). */
  const solveTwoBone = (
    c: ChainRest,
    target: THREE.Vector3,
    pole: THREE.Vector3,
    hinge0: THREE.Vector3,
    endFrame: ((lowerDir: THREE.Vector3) => THREE.Quaternion) | null
  ) => {
    const { S, E, T, p } = elbowFor(c, target, pole);
    const u = E.clone().sub(S).normalize();
    const f = T.clone().sub(E).normalize();
    const h = new THREE.Vector3().crossVectors(u, f);
    if (h.lengthSq() < 1e-8) h.crossVectors(u, p);
    h.normalize();
    // Hinge axes in the rest pose: the rest limb is nearly straight, so give the flexion axis explicitly.
    frameDelta(c.upper0, hinge0, u, h, _q2);
    setFigQuat(c.upper, _q2.multiply(c.qUpper).clone());
    if (endFrame) {
      setFigQuat(c.lower, endFrame(f));
    } else {
      frameDelta(c.lower0, hinge0, f, h, _q2);
      setFigQuat(c.lower, _q2.multiply(c.qLower).clone());
    }
    return { E, T, f };
  };

  const elbowHinge0 = new THREE.Vector3(-1, 0, 0);
  const kneeHinge0 = new THREE.Vector3(1, 0, 0);
  const lastRoll: Record<Side, number> = { L: 0, R: 0 };
  const lastHolds: SkinnedDriver['lastHolds'] = {
    L: { plane: 0, lift: 0, moving: false },
    R: { plane: 0, lift: 0, moving: false },
  };
  const lastTargets: SkinnedDriver['lastTargets'] = {
    L: { point: new THREE.Vector3(), tangent: new THREE.Vector3() },
    R: { point: new THREE.Vector3(), tangent: new THREE.Vector3() },
  };

  /** Rotation of a bone since the rest pose, in figure space. */
  const turned = (b: THREE.Bone, rest: THREE.Quaternion) =>
    b.getWorldQuaternion(new THREE.Quaternion()).premultiply(figQuatInv).multiply(rest.clone().invert());
  /** Sets the helper bones of an arm already solved: the bend is shared at the elbow, the hand's turn along the forearm. */
  const sleeveFollows = (hr: HandRest, arm: OwnArm, forearm: THREE.Vector3, handTurn: THREE.Quaternion) => {
    const upper = turned(hr.upper, hr.qUpper);
    const lower = turned(hr.lower, hr.qLower);
    setFigQuat(arm.elbow, upper.slerp(lower, 0.5).multiply(arm.qElbow));
    // The part of the hand's rotation that is a turn about the forearm; the rest is the bend of the wrist.
    const rel = handTurn.clone().multiply(lower.clone().invert());
    let angle = 2 * Math.atan2(_v1.set(rel.x, rel.y, rel.z).dot(forearm), rel.w);
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    for (const [b, rest, share] of [[arm.twist, arm.qTwist, 0.5], [arm.cuff, arm.qCuff, 1]] as const) {
      setFigQuat(b, new THREE.Quaternion().setFromAxisAngle(forearm, angle * share).multiply(lower).multiply(rest));
    }
  };

  const wheelPlane = new THREE.Matrix4();
  const tiltOnly = new THREE.Quaternion();
  const pW = new THREE.Vector3();
  const tW = new THREE.Vector3();
  const chassisInv = new THREE.Matrix4();

  const rW = new THREE.Vector3();
  const nW = new THREE.Vector3();
  const planner = new GripPlanner();
  const placeHand = (side: Side, theta: number, lift: number) => {
    const hr = hands[side];
    const x = side === 'L' ? 1 : -1;
    // Rim point, lifted towards the driver while the hand moves to a new hold.
    pW.set(RIM_RADIUS * Math.sin(theta), lift * REGRIP_LIFT, RIM_RADIUS * Math.cos(theta)).applyMatrix4(wheelPlane);
    // Thumb side runs along the rim towards 12 o'clock: d(theta) is (cos, 0, -sin); towards 12 is -x * that.
    tW.set(Math.cos(theta), 0, -Math.sin(theta)).multiplyScalar(-x).transformDirection(wheelPlane);
    rW.set(Math.sin(theta), 0, Math.cos(theta)).transformDirection(wheelPlane); // outward in the wheel plane
    nW.set(0, 1, 0).transformDirection(wheelPlane); // wheel normal, towards the driver
    lastTargets[side].point.copy(pW).applyMatrix4(chassisInv);
    lastTargets[side].tangent.copy(tW).transformDirection(chassisInv);

    const P = toFigure(pW, new THREE.Vector3());
    const g = dirToFigure(tW, new THREE.Vector3());
    const r = dirToFigure(rW, new THREE.Vector3());
    const n = dirToFigure(nW, new THREE.Vector3());
    // Hand frame from the rim (GRIP_TUNING.handRoll), then the wrist from the hand, then the arm from the wrist.
    const [pout, py, pz] = own.elbowPole ?? GRIP_TUNING.pole;
    const pole = new THREE.Vector3(x * pout, py, pz).normalize();
    const fromTop = Math.abs(theta);
    const { ownHand } = GRIP_TUNING;
    const phi = hr.own
      ? THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(fromTop, ownHand.from, ownHand.to), ownHand.from, ownHand.to, ownHand.high, ownHand.low)
      : THREE.MathUtils.lerp(
          GRIP_TUNING.handRoll,
          GRIP_TUNING.lowRoll,
          THREE.MathUtils.smoothstep(fromTop, GRIP_TUNING.lowRollFrom, GRIP_TUNING.lowRollTo)
        );
    const d = r.clone().multiplyScalar(Math.sin(phi)).addScaledVector(n, -Math.cos(phi));
    d.addScaledVector(g, -d.dot(g)).normalize();
    const R = frameDelta(hr.g0, hr.d0, g, d, new THREE.Quaternion());
    const W = P.clone().sub(hr.gripOffset0.clone().applyQuaternion(R));
    if (hr.own) shoulderAlong(hr, W);
    if (side === 'R') {
      // Door side: if the preferred elbow (out and down) would put the sleeve into the body side panel, swivel the
      // elbow about the shoulder-wrist line by the smallest angle, either way, that clears it: over the top edge or
      // inside the inner face. Smallest swivel = closest to the posture a driver holds.
      const S = figPos(hr.upper, new THREE.Vector3());
      const axis = W.clone().sub(S).normalize();
      const room = hr.own ? (own.elbowRoom ?? ELBOW_SLEEVE_CLEAR.own) : ELBOW_SLEEVE_CLEAR.modelled;
      const clear = (pl: THREE.Vector3) => {
        const { E } = elbowFor(hr, W, pl);
        _v1.copy(E).applyMatrix4(figWorld).applyMatrix4(chassisInv);
        return !(_v1.x - room < SIDE_INNER_X && _v1.y - room < SIDE_TOP_Y);
      };
      if (!clear(pole)) {
        const q = new THREE.Quaternion();
        const tryPole = new THREE.Vector3();
        search: for (let deg = 5; deg <= 120; deg += 5) {
          for (const sgn of [1, -1]) {
            q.setFromAxisAngle(axis, (sgn * deg * Math.PI) / 180);
            tryPole.copy(pole).applyQuaternion(q);
            if (clear(tryPole)) {
              pole.copy(tryPole);
              break search;
            }
          }
        }
      }
    }
    lastRoll[side] = phi;
    if (hr.own) {
      const { f } = solveTwoBone(hr, W, pole, elbowHinge0, null);
      sleeveFollows(hr, hr.own, f, R);
      setFigQuat(hr.end, R.clone().multiply(hr.qEnd));
      const closed = 1 - REGRIP_OPENS * lift;
      for (const digit of hr.own.digits) digit.bone.quaternion.slerpQuaternions(digit.open, digit.closed, closed);
      return;
    }
    const nNow = hr.n0.clone().applyQuaternion(R);
    solveTwoBone(hr, W, pole, elbowHinge0, (f) => {
      // The forearm twists with the hand (pronation) about its own axis; the wrist bends, the forearm does not.
      frameDelta(hr.lower0, hr.n0, f, nNow, _q2);
      return _q2.multiply(hr.qLower).clone();
    });
    setFigQuat(hr.end, R.clone().multiply(hr.qEnd));
  };

  const placeFoot = (side: Side) => {
    const c = legs[side];
    const pedal = side === 'L' ? PEDAL_LEFT : PEDAL_RIGHT;
    _v1.copy(pedal);
    chassisGroup.localToWorld(_v1);
    const pedalFig = toFigure(_v1, new THREE.Vector3());
    // Ankle above and behind the pedal pad; sole on the pad, toe raised ~25 degrees.
    const toe = new THREE.Vector3(0, Math.sin(0.44), Math.cos(0.44));
    const ankle = pedalFig.clone().addScaledVector(toe, -0.06).add(_v3.set(0, 0.086 + (own.soles ?? 0), 0));
    const x = side === 'L' ? 1 : -1;
    // Knees up and forward; the right knee stays inside the body side, the left may open a little.
    solveTwoBone(c, ankle, new THREE.Vector3(x * (own.knees ?? KNEES)[side === 'L' ? 0 : 1], 1, 0.25), kneeHinge0, null);
    frameDelta(toeRest[side], new THREE.Vector3(1, 0, 0), toe, new THREE.Vector3(1, 0, 0), _q2);
    setFigQuat(c.end, _q2.multiply(c.qEnd).clone());
  };

  let seenFromInside = false;
  const updatePose: KiwiDriverRig['updatePose'] = (
    wheelObj,
    speedMps,
    roll,
    steerAngle,
    elapsed,
    headYawOffset = 0,
    headPitchOffset = 0
  ) => {
    for (const [b, q] of restLocal) b.quaternion.copy(q);
    figure.updateMatrixWorld(true);
    figInv.copy(figure.matrixWorld).invert();
    figWorld.copy(figure.matrixWorld);
    figure.getWorldQuaternion(figQuatInv).invert();
    chassisInv.copy(chassisGroup.matrixWorld).invert();

    // Body: lean into turns and road shake (same amounts as the primitive driver), head follows the road.
    const roadVib = Math.max(0, Math.sin(elapsed * 22) * Math.min(0.012, speedMps * 0.0012));
    const leanZ = THREE.MathUtils.clamp(-roll * 0.45 - steerAngle * 0.08, -0.12, 0.03);
    rotateFig(hips, _v2.set(0, 0, 1), leanZ);
    rotateFig(bone('spine'), _v2.set(1, 0, 0), DRIVER_POSTURE.recline + roadVib * 2);
    const yaw = THREE.MathUtils.clamp(
      THREE.MathUtils.clamp(steerAngle * 0.55, -0.35, 0.35) + headYawOffset,
      -HEAD_CARRIAGE.mostRad,
      HEAD_CARRIAGE.mostRad
    );
    const pitch = Math.sin(elapsed * 2.1) * 0.03 - THREE.MathUtils.clamp(headPitchOffset, -0.5, 0.5);
    // The hands are put on the wheel afterwards, so the turned shoulders do not move them. From inside, where the head is not
    // seen, the shoulders stay still and the view of arms and chest is as it was.
    const byChest = seenFromInside ? 0 : HEAD_CARRIAGE.chest;
    if (byChest) rotateFig(bone('spine'), _v2.set(0, 1, 0), yaw * byChest);
    rotateFig(neck, _v2.set(0, 1, 0), yaw * (HEAD_CARRIAGE.neck + HEAD_CARRIAGE.chest - byChest));
    rotateFig(head, _v2.set(0, 1, 0), yaw * HEAD_CARRIAGE.head);
    rotateFig(head, _v2.set(1, 0, 0), -pitch);

    // Wheel plane: the wheel's position and tilt, without its spin.
    const parent = wheelObj.parent!;
    tiltOnly.setFromEuler(new THREE.Euler(wheelObj.rotation.x, 0, 0));
    wheelPlane.compose(wheelObj.position, tiltOnly, new THREE.Vector3(1, 1, 1)).premultiply(parent.matrixWorld);
    const holds = planner.update(wheelObj.rotation.y, elapsed);
    placeHand('L', holds.L.plane, holds.L.lift);
    placeHand('R', holds.R.plane, holds.R.lift);
    lastHolds.L = holds.L;
    lastHolds.R = holds.R;
    placeFoot('L');
    placeFoot('R');
    halvesFollow();
  };

  const setFirstPersonMode = (isCockpit: boolean) => {
    seenFromInside = isCockpit;
    setHeadHidden(isCockpit);
  };

  // The resting eye, and the figure at rest with the wheel straight.
  chassisGroup.updateMatrixWorld(true);
  updatePose(steeringWheel, 0, 0, 0, 0, 0, 0);
  const headAtRest = chassisGroup.worldToLocal(head.getWorldPosition(new THREE.Vector3()));
  const eyeInCab = DRIVER_POSTURE.eye.clone();

  // The figure's own eyes and the base of the neck he nods about, in that same pose.
  const neckBase = chassisGroup.worldToLocal(neck.getWorldPosition(new THREE.Vector3()));
  const ownEyes = headAtRest.clone().add(_v1.fromArray(own.eyesFromHead ?? [0, 0.138, 0.055])); // for a figure without modelled eyes
  const eyeMesh = headParts.find((sm) => (sm.material as THREE.Material).name === 'eyes');
  if (eyeMesh) {
    const n = eyeMesh.geometry.attributes.position.count;
    ownEyes.set(0, 0, 0);
    for (let i = 0; i < n; i++) ownEyes.add(eyeMesh.localToWorld(eyeMesh.getVertexPosition(i, _v1)));
    chassisGroup.worldToLocal(ownEyes.divideScalar(n));
  }
  const nodArm = ownEyes.sub(neckBase).setX(0);
  const eyeAt = (headPitch: number, headYaw: number, out: THREE.Vector3) => {
    const down = Math.max(0, -headPitch);
    const ownAhead = out.copy(nodArm).applyAxisAngle(_v1.set(1, 0, 0), down).add(neckBase).z;
    // Never down: his collar is close under the camera, and an eye that sank with the nod would go into it.
    const carried = (ownAhead - eyeInCab.z) * GLANCE_DOWN.share * THREE.MathUtils.smoothstep(down, 0, GLANCE_DOWN.fullAt);
    return out.set(Math.sin(headYaw) * carried, 0, Math.cos(headYaw) * carried).add(eyeInCab);
  };
  planner.reset();

  return {
    figure,
    bodyGroup,
    armsGroup,
    headParts,
    grips: { L: hands.L.grip, R: hands.R.grip },
    lastTargets,
    lastRoll,
    lastHolds,
    eyeInCab,
    eyeAt,
    updatePose,
    setFirstPersonMode,
  };
}

/**
 * Swap the primitive driver in `rig` for the skinned one. The primitive meshes are hidden (kept for the
 * fallback and the seat audit's named anchors); rig.updatePose / setFirstPersonMode / bodyAndHeadGroup now
 * drive the skinned figure.
 */
export function adoptSkinnedDriver(
  rig: KiwiDriverRig,
  gltf: { scene: THREE.Object3D; animations?: THREE.AnimationClip[] },
  chassisGroup: THREE.Group,
  steeringWheel: THREE.Group,
  isFirstPerson: boolean
): SkinnedDriver {
  const primitives = [...rig.root.children];
  const driver = attachSkinnedDriver(rig, gltf, chassisGroup, steeringWheel);
  for (const c of primitives) {
    c.visible = false;
    c.userData.replacedBySkinned = true; // the seat audit ignores the hidden fallback
  }
  rig.bodyAndHeadGroup = driver.bodyGroup;
  rig.updatePose = driver.updatePose;
  rig.setFirstPersonMode = driver.setFirstPersonMode;
  rig.skinned = driver;
  driver.setFirstPersonMode(isFirstPerson);
  driver.updatePose(steeringWheel, 0, 0, 0, 0, 0, 0);
  return driver;
}
