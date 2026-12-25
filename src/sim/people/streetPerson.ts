import * as THREE from 'three';
import type { ArticulatedHumanRig } from '../characterModels';
import { DRAW_RULES, setFarShapes } from '../render/drawBudget';
import { markSeen, throwSimpleShadow } from '../render/shadowShape';
import { BONE, BONE_COUNT, BONE_NAMES, BONE_PARENT } from './builds';
import type { CartKind, CartKindId } from '../cartKinds';
import { CARTERS, dressOf, placeOn } from './carters';
import type { Reinsman } from './driving';
import { buildFigure } from './figure';
import { riderDress, RIDERS, type Rider, type RiderControls, type RiderId, type RiderRow } from './riding';
import { PersonMotion, POSE, type Holds, type MannerId, type MotionInput } from './motion';
import { dressFor, type Dress, type StreetStyle } from './outfits';
import type { FigureMesh } from './shape';
import { createSharedSkeleton, onBones, type SharedSkeleton } from '../sharedSkeleton';

/**
 * Street people (C-141): the one place that turns numbers into something three.js draws. A person is one skinned mesh on 16
 * bones, so a figure costs one draw call (it was about 25). Layers: builds.ts (body) + outfits.ts (dress) -> figure.ts (mesh);
 * motion.ts (walks, stances, reactions), driving.ts (the men on the carts) and riding.ts (motorists, cyclists) -> bones here. The
 * piper is still built by characterModels.ts.
 */
export interface StreetPerson extends ArticulatedHumanRig {
  dress: Dress;
  motion: PersonMotion;
  /** Right and left hand bones, for things they hold; the palm is about 0.07 m along -y. */
  hands: [THREE.Object3D, THREE.Object3D];
  /**
   * One step of what the person is doing. `watcherM`: distance to the player, which sets how often a far figure is posed.
   * `rightArm` puts that arm somewhere of its own (a flag, a signal): swing and elbow, radians, minus = forward.
   */
  act: (input: MotionInput, watcherM?: number, rightArm?: readonly [number, number]) => void;
}

export interface StreetPeople {
  create: (style: StreetStyle, variant: number) => StreetPerson;
  /** The man who drives this kind of cart (carters.ts), in his place on it: give him the action 'drive'. */
  carter: (id: CartKindId, cart: Pick<CartKind, 'driver'>) => { person: StreetPerson; reins: Reinsman };
  /** Who drives this motor car or rides this bicycle (riding.ts), for its seat: give him the action 'drive'. */
  rider: (id: RiderId, controls: RiderControls) => { person: StreetPerson; rider: Rider };
}

const MANNER: Record<StreetStyle, MannerId> = {
  gentleman: 'gentleman', worker: 'worker', farmer: 'farmer', mechanic: 'worker', constable: 'officer', captain: 'officer',
  lady: 'lady', schoolgirl: 'girl', newsboy: 'child', schoolboy: 'child',
};
const holdsOf = (d: Dress): Holds => (d.prop === 'cane' ? 'cane' : d.prop === 'handbag' || d.prop === 'basket' ? 'bag' : 'nothing');

/** The near figure: outline error and smallest part, m. The coarser ones follow DRAW_RULES.tiers. */
const NEAR = { outlineErrorM: 0.0055, hiddenRadiusM: 0.004 };
/** What throws the shadow, at every distance: a shadow map cell is several centimetres wide. */
const SHADOW = { outlineErrorM: 0.033, hiddenRadiusM: 0.05 };
/** The far figures, one per tier, are held closer than DRAW_RULES asks: a white apron on a dark skirt shows a move that a plain shape hides. */
const FAR = [
  { outlineErrorM: 0.008, hiddenRadiusM: 0.012 },
  { outlineErrorM: 0.018, hiddenRadiusM: 0.035 },
  { outlineErrorM: 0.03, hiddenRadiusM: 0.055 },
];
/** Seconds between poses by distance from the player: a figure further off than this moves less than a pixel in between. */
const poseEvery = (d: number) => (d < 45 ? 0 : d < 110 ? 1 / 30 : 1 / 10);

function joined(a: FigureMesh, b: FigureMesh): FigureMesh {
  const join = <T extends Float32Array | Uint16Array>(x: T, y: T): T => {
    const out = new (x.constructor as new (n: number) => T)(x.length + y.length);
    out.set(x);
    out.set(y, x.length);
    return out;
  };
  const first = a.positions.length / 3;
  return {
    positions: join(a.positions, b.positions),
    normals: join(a.normals, b.normals),
    colors: join(a.colors, b.colors),
    skinIndices: join(a.skinIndices, b.skinIndices),
    skinWeights: join(a.skinWeights, b.skinWeights),
    indices: join(a.indices, b.indices.map((i) => i + first)),
  };
}

/** One geometry holding the figure and, behind it in the index, the simpler figure that throws its shadow. */
function toGeometry(figure: FigureMesh, shadow: FigureMesh): THREE.BufferGeometry {
  const m = joined(figure, shadow);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
  g.setAttribute('color', new THREE.BufferAttribute(m.colors, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(m.skinIndices, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(m.skinWeights, 4));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  markSeen(g, figure.indices.length);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** `shared`: the skeleton everybody hangs on (sharedSkeleton.ts), so that a person costs no texture. Dress and body are drawn once for each dress. */
export function createStreetPeople(
  track: <T extends { dispose: () => void }>(item: T) => T,
  shared: SharedSkeleton = track(createSharedSkeleton())
): StreetPeople {
  // Two-sided only to share the horse harness's compiled shader (every kind of shader counts against the budget); shadows as before.
  const cloth = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
  cloth.name = 'street-people';
  // Near, then one for each distance tier.
  const shapes = new Map<string, readonly THREE.BufferGeometry[]>();
  const shapesOf = (d: Dress, sits: boolean): readonly THREE.BufferGeometry[] => {
    const key = `${JSON.stringify(d)}${sits ? ' sits' : ''}`;
    let all = shapes.get(key);
    if (!all) {
      const shadow = buildFigure(d, SHADOW.outlineErrorM, SHADOW.hiddenRadiusM, sits);
      all = [
        buildFigure(d, NEAR.outlineErrorM, NEAR.hiddenRadiusM, sits),
        ...DRAW_RULES.tiers.map((t, i) => buildFigure(d, Math.min(t.outlineErrorM, FAR[i].outlineErrorM), Math.min(t.hiddenRadiusM, FAR[i].hiddenRadiusM), sits)),
      ].map((figure) => track(toGeometry(figure, shadow)));
      shapes.set(key, all);
    }
    return all;
  };
  let made = 0;

  const embody = (dress: Dress, motion: PersonMotion, name: string, first: MotionInput, sits = false): StreetPerson => {
    const rest = motion.joints.rest;
    const group = new THREE.Group();
    group.name = name;
    const bones: THREE.Bone[] = [];
    for (let i = 0; i < BONE_COUNT; i++) {
      const bone = new THREE.Bone();
      bone.name = BONE_NAMES[i];
      // Turned about its own length first, then swung, then lifted sideways: the order motion.ts reckons in.
      bone.rotation.order = 'ZXY';
      const p = BONE_PARENT[i];
      bone.position.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
      if (p >= 0) bone.position.sub(new THREE.Vector3(rest[p * 3], rest[p * 3 + 1], rest[p * 3 + 2]));
      (p >= 0 ? bones[p] : group).add(bone);
      bones.push(bone);
    }
    group.updateMatrixWorld(true);
    const ownBones = shared.enlist(bones, new THREE.Skeleton(bones).boneInverses);
    const [near, ...far] = shapesOf(dress, sits).map((g) => track(onBones([g], ownBones)[0]));
    // The distance tiers take these as they are (render/drawBudget.ts).
    setFarShapes(near, far);
    const mesh = new THREE.SkinnedMesh(near, cloth);
    mesh.name = 'body';
    throwSimpleShadow(mesh);
    group.add(mesh);
    group.updateMatrixWorld(true);
    mesh.bind(shared.skeleton, mesh.matrixWorld);
    // Room for raised arms and a stagger; the default sphere only fits the pose it was measured in. A seated man's origin is his seat.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, sits ? 0.2 : 0.95, 0), 1.45);

    const pose = motion.pose;
    const bodyRest = bones[BONE.body].position.clone();
    const apply = () => {
      bones[BONE.body].position.set(bodyRest.x + pose[POSE.bodyX], bodyRest.y + pose[POSE.bodyY], bodyRest.z + pose[POSE.bodyZ]);
      bones[BONE.body].rotation.z = pose[POSE.bodyRoll];
      bones[BONE.pelvis].rotation.set(pose[POSE.pelvisPitch], pose[POSE.pelvisYaw], pose[POSE.pelvisRoll]);
      bones[BONE.chest].rotation.set(pose[POSE.chestPitch], pose[POSE.chestYaw], pose[POSE.chestRoll]);
      bones[BONE.head].rotation.set(pose[POSE.headPitch], pose[POSE.headYaw], pose[POSE.headRoll]);
      for (const side of [0, 1] as const) {
        const a = POSE.arm[side];
        bones[BONE.arm[side]].rotation.set(pose[a], pose[a + 1], pose[a + 2]);
        bones[BONE.elbow[side]].rotation.x = pose[a + 3];
        bones[BONE.hand[side]].rotation.x = pose[a + 4];
        const l = POSE.leg[side];
        bones[BONE.leg[side]].rotation.set(pose[l], pose[l + 5], pose[l + 1]);
        bones[BONE.knee[side]].rotation.x = pose[l + 2];
        bones[BONE.ankle[side]].rotation.set(pose[l + 3], pose[l + 4], 0);
      }
    };
    const joint = (i: number) => bones[i] as unknown as THREE.Group;
    const person: StreetPerson = {
      group,
      bodyAndHeadGroup: joint(BONE.body),
      armsGroup: joint(BONE.chest),
      headPivot: joint(BONE.head),
      leftArm: joint(BONE.arm[0]),
      rightArm: joint(BONE.arm[1]),
      leftElbow: joint(BONE.elbow[0]),
      rightElbow: joint(BONE.elbow[1]),
      leftLeg: joint(BONE.leg[0]),
      rightLeg: joint(BONE.leg[1]),
      leftKnee: joint(BONE.knee[0]),
      rightKnee: joint(BONE.knee[1]),
      hands: [joint(BONE.hand[0]), joint(BONE.hand[1])],
      dress,
      motion,
      act: (input, watcherM = 0, rightArm) => {
        if (motion.step(input, rightArm ? 0 : poseEvery(watcherM))) apply();
        if (rightArm) {
          person.rightArm.rotation.set(rightArm[0], 0, 0.06);
          person.rightElbow.rotation.x = rightArm[1];
          person.hands[1].rotation.x = 0;
        }
      },
    };
    person.act(first);
    return person;
  };

  const create = (style: StreetStyle, variant: number): StreetPerson => {
    const dress = dressFor(style, variant);
    const motion = new PersonMotion(dress.build, MANNER[style], holdsOf(dress), 1 + made++);
    return embody(dress, motion, `street-${style}`, { action: 'stand', dt: 0, elapsed: 0 });
  };

  const carter = (id: CartKindId, cart: Pick<CartKind, 'driver'>) => {
    const { manner, hold, seed } = CARTERS[id];
    const dress = dressOf(CARTERS[id]);
    const motion = new PersonMotion(dress.build, manner, 'nothing', seed);
    const place = placeOn(cart);
    const reins = motion.takeReins(place, hold);
    return { person: embody(dress, motion, `carter-${id}`, { action: 'drive', dt: 0, elapsed: 0 }, place.sits), reins };
  };
  const rider = (id: RiderId, controls: RiderControls) => {
    const who: RiderRow = RIDERS[id];
    const dress = riderDress(who);
    const motion = new PersonMotion(dress.build, who.manner, 'nothing', who.seed);
    const seated = motion.takeControls(who, controls);
    return { person: embody(dress, motion, `rider-${id}`, { action: 'drive', dt: 0, elapsed: 0 }, true), rider: seated };
  };
  return { create, carter, rider };
}
