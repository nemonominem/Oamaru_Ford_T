// Skinned figures from the organic route (tools/assets/builders/organic.py, P-12) standing in for the hand-built
// primitive people of characterModels.ts.
//
// Rule (tools/assets/PLAN.md section 1): game code owns behaviour, the GLB owns shape. A caller keeps its primitive
// rig object (group, headPivot, armPivots) and goes on animating those pivots exactly as before. Once the GLB has
// loaded, adoptSkinnedFigure() hides the primitive meshes (userData.replacedBySkinned, so audits skip them), adds
// the skinned figure to the same group, plays one of its clips (figure.add_clips) and, every frame:
//   1. advances the clip (gestures such as hands in the lap or a hand on the hat are clips, authored in Blender;
//      the caller picks one with play(): the GLB owns how a gesture looks, the game owns when);
//   2. layers the chosen pivots' rotations on top of the clip:
//        headPivot    -> bone "head"
//        armPivots[0] -> bone "upperarm_L" (the figure's left)
//        armPivots[1] -> bone "upperarm_R"
//        tailPivot    -> bone "tail1" (animals)
//      A pivot's rotation is read in the rig group's frame (game axes, figure facing +Z) and applied about the
//      bone's head in that same frame. Arms are layered only for figures without gesture clips: a primitive's arm
//      numbers assume hanging arms and would double up on a clip's pose;
//   3. fits the legs to the floor (placement.floorY): if the clip's ankle would sink below the floor, a two-bone
//      solve in the figure's side plane puts the sole on the floor at LEG_REACH of the leg's length from the hip,
//      knee bending up (a low bench gives raised knees, as in a real car), and the foot keeps the clip's attitude.
//      Seat and floor heights belong to the car, so the clip cannot know them.
// Nobody sees the primitive while the GLB is on its way; it shows if the GLB fails to load (standInFor() in assetModels.ts).
import * as THREE from 'three';
import { halfBones } from './halfBones';
import { settleShape } from './seatedShape';
import { cloneFigure } from './figureClone';
import { loadModel, standInFor, type ModelId } from './assetModels';
import { shadowWithoutPicture } from './render/shadowShape';
import { readGait, walkClipAdvance, type Gait } from './gait';

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _x = new THREE.Vector3(1, 0, 0);
/** Extra lift for the sole: a foot's toe and heel reach below the ankle's rest height once it is pitched. */
const SOLE_CLEARANCE = 0.035;
/** Hip-to-ankle distance of a fitted leg, as a share of thigh + shin: the knee bend of a relaxed seated leg (FigurePlacement.legReach). */
const LEG_REACH = 0.86;

export interface PivotRig {
  group: THREE.Group;
  headPivot: THREE.Object3D;
  armPivots?: THREE.Object3D[];
  /** Animals (characterModels.ts ArticulatedAnimalRig). */
  tailPivot?: THREE.Object3D;
}

/**
 * Clip names written by the Blender builders: figure.py add_clips (sitLap, sitHoldHat: passenger specs only; sitCheer, sitPoint, sitSpyglass, wave: figures whose spec asks for them) and
 * organic_quadruped.py (graze, lie, and sitUp for dogs; its walk is driven by distance, see walk()). 'gallop' and 'chew' are made in code (quadrupedGallop.ts,
 * quadrupedChew.ts); 'run', 'flap' and 'probe' are a bird's (organic_bird.py), 'run' and 'down' the piper's (piper.py).
 */
export type FigureClip = 'idle' | 'walk' | 'sit' | 'sitLap' | 'sitHoldHat' | 'sitCheer' | 'sitPoint' | 'sitSpyglass' | 'sitPipe' | 'wave' | 'waitFolded' | 'waitSway' | 'graze' | 'lie' | 'sitUp' | 'gallop' | 'chew' | 'run' | 'flap' | 'probe' | 'down';

/** Which primitive pivots drive bones on top of the clip. */
export type LayeredPivot = 'head' | 'armL' | 'armR' | 'tail';

export interface SkinnedFigure {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  /** Advance the clip, layer the pivots, fit the legs. Call once per frame while the figure is visible. */
  update: (dt: number) => void;
  /** Cross-fade to another clip (no-op if it is already playing or the GLB lacks it). */
  play: (clip: FigureClip, fadeSec?: number) => void;
  /** Move the figure to another place in its rig group (another seat): offset, scale, floor and leg stretch. */
  place: (placement: FigurePlacement) => void;
  /** The model's stored gait (src/sim/gait.ts), or null if its GLB has none. */
  gait: Gait | null;
  /**
   * Walk `distanceM` (metres along the ground since the last call): plays 'walk' and advances it by distance, so
   * planted feet stay put at any speed. Use instead of play('walk'); no-op without a stored gait. `run`: the same with the clip 'run'.
   */
  walk: (distanceM: number) => void;
  run: (distanceM: number) => void;
}

/**
 * Where the skinned figure's own origin (ground between the feet in the standing rest pose) goes in the rig
 * group. A seated primitive has its origin on the seat, so a seated skinned figure is lowered by its hip height
 * less the primitive's hip offset.
 */
export interface FigurePlacement {
  offset: THREE.Vector3;
  scale: number;
  /** Floor under the feet, metres in the rig group's frame (unscaled). Omit for a standing figure. */
  floorY?: number;
  /** Leg stretch on that floor where a seat has less room (default LEG_REACH). */
  legReach?: number;
  /** Size of the lower legs with what hangs on them (boots, hem), where they are out of sight and lack room. Default 1. */
  shinScale?: number;
  /** Pivots layered on the clip. Default: head and arms. */
  layer?: LayeredPivot[];
  /** Recolour the coat (animals): the generated coat's body colour becomes this one, markings stay. */
  coatHex?: number;
}

const PIVOT_BONES: Array<[LayeredPivot, 'headPivot' | 'tailPivot' | number, string]> = [
  ['head', 'headPivot', 'head'],
  ['tail', 'tailPivot', 'tail1'],
  ['armL', 0, 'upperarm_L'],
  ['armR', 1, 'upperarm_R'],
];

const LEGS: Array<[string, string, string]> = [
  ['thigh_L', 'shin_L', 'foot_L'],
  ['thigh_R', 'shin_R', 'foot_R'],
];

/**
 * Seat a skinned figure whose hips are `hipY` above its origin so the hips land `seatHipY` above the seat
 * (the rig group's origin), with the floor `floorY` (negative: below the seat) under the feet.
 */
export function seatedPlacement(
  hipY: number,
  seatHipY: number,
  opts: { scale?: number; floorY?: number; layer?: LayeredPivot[] } = {}
): FigurePlacement {
  const scale = opts.scale ?? 1;
  return { offset: new THREE.Vector3(0, seatHipY - hipY * scale, 0), scale, floorY: opts.floorY, layer: opts.layer };
}

/** Saturation (HSL of the linear colour) from which a point begins to be coat, and from which it is nothing else. */
const COAT_FROM = [0.4, 0.6] as const;

/**
 * Recolour a generated animal's coat per instance (the GLB carries one coat, e.g. bay). Vertex colours are
 * classed by HSL: white markings (pale, unsaturated) stay; every other vertex takes the target's hue, its
 * saturation scaled by the vertex's share of the coat's median saturation, and its lightness scaled by the
 * target's over the coat's median, so shading follows the new coat. Only what has the coat's strong colour is dyed: white legs in the
 * shade, black points and the horn of the hooves are nearly grey and keep their own (C-176: the hooves used to come out red).
 */
export function recolourCoat(root: THREE.Object3D, coatHex: number): void {
  const target = new THREE.Color(coatHex).getHSL({ h: 0, s: 0, l: 0 });
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const src = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (!src) return;
    mesh.geometry = mesh.geometry.clone();
    const col = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const c = new THREE.Color();
    const own = new THREE.Color();
    const hsl = { h: 0, s: 0, l: 0 };
    const isMarking = (x: { s: number; l: number }) => x.l > 0.55 && x.s < 0.3;
    const sats: number[] = [];
    const lums: number[] = [];
    for (let i = 0; i < col.count; i++) {
      c.fromBufferAttribute(col, i).getHSL(hsl);
      if (isMarking(hsl) || hsl.l < 0.08) continue;
      sats.push(hsl.s);
      lums.push(hsl.l);
    }
    if (sats.length === 0) return;
    const median = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const sMed = Math.max(1e-3, median(sats));
    const lMed = Math.max(1e-3, median(lums));
    for (let i = 0; i < col.count; i++) {
      c.fromBufferAttribute(col, i).getHSL(hsl);
      const dye = THREE.MathUtils.smoothstep(hsl.s, COAT_FROM[0], COAT_FROM[1]);
      if (isMarking(hsl) || dye === 0) continue;
      own.copy(c);
      c.setHSL(target.h, THREE.MathUtils.clamp((target.s * hsl.s) / sMed, 0, 1), THREE.MathUtils.clamp((target.l * hsl.l) / lMed, 0, 1));
      c.lerpColors(own, c, dye);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  });
}

export function attachSkinnedFigure(
  rig: PivotRig,
  gltf: { scene: THREE.Object3D; animations: THREE.AnimationClip[] },
  clipName: FigureClip,
  placement: FigurePlacement
): SkinnedFigure {
  const root = cloneFigure(gltf.scene);
  root.name = 'skinned-figure';
  settleShape(root, clipName.startsWith('sit'));
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh && (mesh.material as THREE.MeshStandardMaterial).map) shadowWithoutPicture(mesh);
  });
  // The primitive rig may be scaled (seated passengers are 0.88); the skinned figure is in metres already.
  const groupScale = rig.group.scale.x || 1;
  let floorRoot = -Infinity;
  let legReach = LEG_REACH;
  let shinScale = 1;
  const place = (p: FigurePlacement) => {
    root.position.copy(p.offset).divideScalar(groupScale);
    root.scale.setScalar(p.scale / groupScale);
    // The floor in the root's own frame (root sits in the group with no rotation).
    floorRoot = p.floorY === undefined ? -Infinity : (p.floorY / groupScale - root.position.y) / root.scale.y;
    legReach = p.legReach ?? LEG_REACH;
    shinScale = p.shinScale ?? 1;
  };
  place(placement);

  const hidden: THREE.Object3D[] = [];
  for (const c of rig.group.children) {
    hidden.push(c);
  }
  for (const c of hidden) {
    c.visible = false;
    c.userData.replacedBySkinned = true;
  }
  rig.group.add(root);
  if (placement.coatHex !== undefined) recolourCoat(root, placement.coatHex);

  // Rest frame of each layered bone relative to the figure root, for converting a group-frame rotation into the
  // bone's local frame: local = inv(Rrest) * q * Rrest. Measured before any clip runs, so bones are at rest.
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const boneInRoot = (bone: THREE.Object3D, pos?: THREE.Vector3, rot?: THREE.Quaternion) => {
    _m.multiplyMatrices(rootInv, bone.matrixWorld);
    _m.decompose(pos ?? _p, rot ?? _q, _s);
  };

  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const a of gltf.animations) actions.set(a.name, mixer.clipAction(a));
  let current: THREE.AnimationAction | null = actions.get(clipName) ?? actions.values().next().value ?? null;
  current?.play();
  const play = (name: FigureClip, fadeSec = 0.35) => {
    const next = actions.get(name);
    if (!next || next === current) return;
    next.reset().play();
    // Walk and run are advanced by distance (stride()), not by the mixer's clock.
    next.timeScale = name === 'walk' || name === 'run' ? 0 : 1;
    if (current) current.crossFadeTo(next, fadeSec, false);
    current = next;
  };
  const gait = readGait(gltf.scene);
  const stride = (name: 'walk' | 'run') => (distanceM: number) => {
    const action = actions.get(name);
    const strideM = gait?.[name]?.strideM;
    if (!action || !strideM) return;
    play(name);
    const clipSec = action.getClip().duration;
    const t = action.time + walkClipAdvance(distanceM, strideM, clipSec, placement.scale);
    action.time = ((t % clipSec) + clipSec) % clipSec;
  };

  const layerSet = new Set<LayeredPivot>(placement.layer ?? ['head', 'armL', 'armR']);
  const layered: Array<{ bone: THREE.Bone; pivot: THREE.Object3D; restRot: THREE.Quaternion }> = [];
  for (const [name, key, boneName] of PIVOT_BONES) {
    if (!layerSet.has(name)) continue;
    const pivot = typeof key === 'number' ? rig.armPivots?.[key] : rig[key];
    const bone = root.getObjectByName(boneName) as THREE.Bone | undefined;
    if (!pivot || !bone) continue;
    const restRot = new THREE.Quaternion();
    boneInRoot(bone, undefined, restRot);
    layered.push({ bone, pivot, restRot });
  }

  // Leg fit: each ankle's rest height above the sole.
  const legs: Array<{ thigh: THREE.Bone; shin: THREE.Bone; foot: THREE.Bone; ankleH: number }> = [];
  if (placement.floorY !== undefined) {
    for (const [thighName, shinName, footName] of LEGS) {
      const thigh = root.getObjectByName(thighName) as THREE.Bone | undefined;
      const shin = root.getObjectByName(shinName) as THREE.Bone | undefined;
      const foot = root.getObjectByName(footName) as THREE.Bone | undefined;
      if (!thigh || !shin || !foot) continue;
      boneInRoot(foot, _p);
      legs.push({ thigh, shin, foot, ankleH: _p.y });
    }
  }

  const halvesFollow = halfBones(root);

  const local = new THREE.Quaternion();
  const inv = new THREE.Quaternion();
  const hip = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const ankle = new THREE.Vector3();
  const thighRot = new THREE.Quaternion();
  const shinRot = new THREE.Quaternion();
  const footRot = new THREE.Quaternion();
  const swing1 = new THREE.Quaternion();
  const swing2 = new THREE.Quaternion();
  const total = new THREE.Quaternion();
  const conj = (rot: THREE.Quaternion, q: THREE.Quaternion) =>
    local.copy(inv.copy(rot).invert()).multiply(q).multiply(rot);
  // Angle of a vector in the side plane, z forward and y up. A rotation by a about +X lowers this angle by a.
  const sideAngle = (dz: number, dy: number) => Math.atan2(dy, dz);

  const fitLeg = (leg: (typeof legs)[number]) => {
    boneInRoot(leg.thigh, hip, thighRot);
    boneInRoot(leg.shin, knee, shinRot);
    boneInRoot(leg.foot, ankle, footRot);
    const soleY = floorRoot + leg.ankleH + SOLE_CLEARANCE;
    if (ankle.y >= soleY) return;
    const l1 = hip.distanceTo(knee);
    const l2 = knee.distanceTo(ankle);
    const drop = hip.y - soleY;
    const reach = Math.max(legReach * (l1 + l2), Math.abs(drop) + 1e-3);
    if (reach >= l1 + l2) return;
    const tz = hip.z + Math.sqrt(reach * reach - drop * drop);
    // Two-bone solve towards (tz, soleY), knee above the hip-ankle line.
    const toTarget = sideAngle(tz - hip.z, soleY - hip.y);
    const atHip = Math.acos(THREE.MathUtils.clamp((l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach), -1, 1));
    const thighNew = toTarget + atHip;
    const kz = hip.z + l1 * Math.cos(thighNew);
    const ky = hip.y + l1 * Math.sin(thighNew);
    const shinNew = sideAngle(tz - kz, soleY - ky);
    const d1 = thighNew - sideAngle(knee.z - hip.z, knee.y - hip.y);
    const d2 = shinNew - (sideAngle(ankle.z - knee.z, ankle.y - knee.y) + d1);
    swing1.setFromAxisAngle(_x, -d1);
    leg.thigh.quaternion.multiply(conj(thighRot, swing1));
    swing2.setFromAxisAngle(_x, -d2);
    shinRot.premultiply(swing1);
    leg.shin.quaternion.multiply(conj(shinRot, swing2));
    // The foot keeps the clip's attitude: undo both swings below the ankle.
    total.multiplyQuaternions(swing2, swing1).invert();
    leg.foot.quaternion.multiply(conj(footRot, total));
  };

  // The bones turned here on top of the clip, with the clip's own rotation. The mixer writes a bone only when its track
  // moves it, so on a clip that holds still (sitLap) last frame's turn would stay and the next one be added to it.
  const touched = [...layered.map((l) => l.bone), ...legs.flatMap((l) => [l.thigh, l.shin, l.foot])].map((bone) => ({
    bone,
    byClip: bone.quaternion.clone(),
  }));

  const update = (dt: number) => {
    for (const { bone, byClip } of touched) bone.quaternion.copy(byClip);
    mixer.update(dt);
    for (const { bone, byClip } of touched) byClip.copy(bone.quaternion);
    for (const { bone, pivot, restRot } of layered) {
      // q (group frame) -> bone local: inv(restRot) * q * restRot, applied after the clip's own rotation.
      bone.quaternion.multiply(conj(restRot, pivot.quaternion));
    }
    if (legs.length === 0) return;
    for (const { shin } of legs) shin.scale.setScalar(shinScale);
    root.updateMatrixWorld(true);
    rootInv.copy(root.matrixWorld).invert();
    for (const leg of legs) fitLeg(leg);
    halvesFollow();
  };
  update(0);
  return { root, mixer, update, play, place, gait, walk: stride('walk'), run: stride('run') };
}

/**
 * Load `id` and, when it arrives, swap it in for the primitive rig. Returns a holder whose `figure` is set once
 * the swap has happened (null until then, and for good if the GLB cannot load).
 */
export function adoptSkinnedFigure(
  rig: PivotRig,
  id: ModelId,
  clipName: FigureClip,
  placement: FigurePlacement,
  onReady?: (figure: SkinnedFigure) => void
): { figure: SkinnedFigure | null } {
  const holder: { figure: SkinnedFigure | null } = { figure: null };
  standInFor(id, rig.group);
  loadModel(id).then(
    (gltf) => {
      holder.figure = attachSkinnedFigure(rig, gltf, clipName, placement);
      onReady?.(holder.figure);
    },
    () => undefined
  );
  return holder;
}
