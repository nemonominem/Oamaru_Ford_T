import * as THREE from 'three';
import type { ArticulatedHumanRig } from '../characterModels';
import { loadModel, type LoadedModel, type ModelId } from '../assetModels';
import { DRAW_RULES, setFarShapes, type TieredSkin } from '../render/drawBudget';
import { markSeen, throwSimpleShadow } from '../render/shadowShape';
import { finishInSlices, type Steps } from '../render/slices';
import { armClear, tooStoutToFold, trunkOf, type Trunk } from './armsClear';
import { BONE, BONE_COUNT, BONE_NAMES, BONE_PARENT, BUILDS, jointsOf } from './builds';
import type { CartKind, CartKindId } from '../cartKinds';
import { CARTERS, dressOf, placeOn } from './carters';
import type { Reinsman } from './driving';
import { buildFigure, buildProp, type BuiltOn } from './figure';
import {
  bareheaded, fitted, GENERATED_BODIES, GENERATED_HEADS, generatedFor, headAndBody, joinedModel, lightened, lighterOf, lighterSteps, PARTS_IN_ALPHA,
  SEATED_BODY, SEATED_HAT, SEATED_MODEL, SEATED_THROAT, without,
  type BodyModel, type Company, type GeneratedBody, type GeneratedBodyId, type GeneratedHeadId, type Layers, type Lighter, type SeatedLook,
} from './generatedBody';
import { riderDress, RIDERS, type Rider, type RiderControls, type RiderId, type RiderRow } from './riding';
import { PersonMotion, POSE, type Holds, type MannerId, type MotionInput } from './motion';
import { dressFor, type Dress, type StreetStyle } from './outfits';
import type { FigureMesh } from './shape';
import { createSharedSkeleton, onBones, type SharedSkeleton } from '../sharedSkeleton';

/**
 * Street people (C-141): the one place that turns numbers into something three.js draws. A person is one skinned mesh on 16
 * bones, so a figure costs one draw call (it was about 25). Layers: builds.ts (body) + outfits.ts (dress) -> figure.ts (mesh);
 * motion.ts (walks, stances, reactions), driving.ts (the men on the carts) and riding.ts (motorists, cyclists) -> bones here. Some
 * dresses are also worn by a generated body (generatedBody.ts): it takes the place of the built one, on the same bones, once its model has
 * loaded. The piper is still built by characterModels.ts.
 */
export interface StreetPerson extends ArticulatedHumanRig {
  dress: Dress;
  motion: PersonMotion;
  /** Right and left hand bones, for things they hold; the palm is about 0.07 m along -y. */
  hands: [THREE.Object3D, THREE.Object3D];
  /**
   * One step of what the person is doing. `watcherM`: distance to the player, which sets how often a far figure is posed.
   * `own` puts a part somewhere of its own. Whoever is on foot takes the pose only for a picture that shows them (C-204), so never turn a
   * joint from outside: it would be turned back.
   */
  act: (input: MotionInput, watcherM?: number, own?: OwnPose) => void;
}

/** The right arm (a flag, a signal): swing and elbow; where the head is turned. Radians, minus = forward. */
export interface OwnPose {
  rightArm: readonly [number, number];
  headYaw?: number;
}

export interface StreetPeople {
  /** `company`: the heads worn in a street group so far, one set for each group; whoever would be somebody's double there stays built. */
  create: (style: StreetStyle, variant: number, company?: Company) => StreetPerson;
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
/** onBones() for shapes that do not share their corners. */
const onEachBones = (shapes: readonly THREE.BufferGeometry[], firstBone: number) => shapes.map((g) => onBones([g], firstBone)[0]);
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

/** A piece of a generated figure (a body, a head) with its lighter versions: one per DRAW_RULES.skinTiers. */
interface Layer {
  model: BodyModel;
  lighter: Lighter[];
}
/** What a person wears of the generated models, still to be loaded, and what is built on it. */
interface Worn {
  name: string;
  /** All that tells two looks of one dress apart. */
  look: string;
  layers: readonly { piece: Promise<Layer>; row: Pick<GeneratedBody, 'build' | 'cloth'> }[];
  built: BuiltOn;
}

/** The numbers of a file made by tools/assets/streetBodies: the part of each corner is the fourth number of its colour. */
export function readBody({ scene }: Pick<LoadedModel, 'scene'>, name?: string): BodyModel {
  const found: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && (!name || o.name === name) && found.push(o as THREE.SkinnedMesh));
  if (found.length !== 1) throw new Error(`a street body is one skinned mesh, not ${found.length}`);
  const { geometry: g, skeleton } = found[0];
  if (skeleton.bones.length !== BONE_COUNT) throw new Error(`a street body has ${BONE_COUNT} bones, not ${skeleton.bones.length}`);
  const colour = g.getAttribute('color');
  const n = colour.count;
  return {
    positions: Float32Array.from(g.getAttribute('position').array),
    normals: Float32Array.from(g.getAttribute('normal').array),
    colors: Float32Array.from({ length: n * 3 }, (_, i) => colour.getComponent(Math.floor(i / 3), i % 3)),
    parts: Uint8Array.from({ length: n }, (_, i) => Math.round(colour.getW(i) * PARTS_IN_ALPHA)),
    skinIndices: Uint16Array.from(g.getAttribute('skinIndex').array),
    skinWeights: Float32Array.from(g.getAttribute('skinWeight').array),
    indices: Uint32Array.from(g.index!.array),
    rest: Float32Array.from({ length: BONE_COUNT * 3 }, (_, i) => -skeleton.boneInverses[Math.floor(i / 3)].elements[12 + (i % 3)]),
  };
}

/** `shared`: the skeleton everybody hangs on (sharedSkeleton.ts), so that a person costs no texture. Dress and body are drawn once for each dress. */
export function createStreetPeople(
  track: <T extends { dispose: () => void }>(item: T) => T,
  shared: SharedSkeleton = track(createSharedSkeleton()),
  /** `skins`: told the shapes of each generated body when its model arrives (render/drawBudget.ts). */
  { skins = [], load = loadModel }: { skins?: TieredSkin[]; load?: (id: ModelId) => Promise<LoadedModel> } = {}
): StreetPeople {
  let closed = false;
  track({ dispose: () => void (closed = true) });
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
  const pieces = new Map<string, Promise<Layer>>();
  /** A piece cut from the file of a model, once for everybody who wears it. */
  const pieceOf = (id: ModelId, kind: string, cut: (loaded: LoadedModel) => BodyModel): Promise<Layer> => {
    function* prepare(loaded: LoadedModel): Steps<Layer> {
      let model: BodyModel;
      try {
        model = cut(loaded);
      } catch (e) {
        console.warn(`${id}: not a street body, the built people stay`, e);
        throw e;
      }
      const lighter: Lighter[] = [];
      for (const index of yield* lighterSteps(model, model.rest[BONE.head * 3 + 1], DRAW_RULES.generatedPeople.errorM)) lighter.push(yield* lighterOf(model, index));
      return { model, lighter };
    }
    const key = `${id} ${kind}`;
    let p = pieces.get(key);
    if (!p) pieces.set(key, (p = load(id).then((loaded) => finishInSlices(prepare(loaded)))));
    return p;
  };
  /** The man who sits: body and head are one piece, their cut is closed in the file. */
  const seatedMan = (look: SeatedLook): Worn => ({
    name: SEATED_MODEL,
    look: `${SEATED_MODEL} ${look.head} ${look.hat}`,
    layers: [{
      row: SEATED_BODY,
      piece: pieceOf(SEATED_MODEL, `${look.head} ${look.hat}`, (loaded) => {
        const head = readBody(loaded, `head-${look.head}`);
        return joinedModel([readBody(loaded, 'body'), look.hat === 'dress' ? without(head, ['hat', 'band'], SEATED_HAT.hairline) : head]);
      }),
    }],
    built: { hat: look.hat === 'dress' ? SEATED_HAT : null, throat: SEATED_THROAT },
  });
  /** Somebody on foot: the body of one model, the head of one, and the hat of the dress unless the head was made with it. */
  const onFoot = ({ body, head }: Layers, d: Dress): Worn => {
    const row = GENERATED_HEADS[head as GeneratedHeadId];
    const own = d.hat === row.madeWith;
    return {
      name: body,
      look: `${body} ${head}`,
      layers: [
        { row: GENERATED_BODIES[body as GeneratedBodyId], piece: pieceOf(body, 'body', (loaded) => headAndBody(readBody(loaded)).body) },
        {
          row,
          piece: own
            ? pieceOf(head, 'head', (loaded) => headAndBody(readBody(loaded)).head)
            : pieceOf(head, 'bare head', (loaded) => bareheaded(headAndBody(readBody(loaded)).head, row)),
        },
      ],
      built: { hat: own ? null : row.fit, neck: body !== head },
    };
  };
  /** What a dress is drawn with, and where its trunk is in the way of the arms. */
  interface Shapes {
    shapes: readonly THREE.BufferGeometry[];
    trunk: Trunk;
  }
  const worn = new Map<string, Shapes>();
  /** The layers in this dress as one figure, near first and one shape for each distance, with what is built on and what the person carries. */
  function* generatedShapes(w: Worn, layers: readonly Layer[], d: Dress, key: string): Steps<Shapes> {
    let all = worn.get(key);
    if (!all) {
      const near = layers.map(({ model }, i) => ({ ...fitted(model, w.layers[i].row, d), indices: Uint16Array.from(model.indices) }));
      const builtOn = [NEAR, ...DRAW_RULES.generatedPeople.builtOn].map((e) => buildProp(d, e.outlineErrorM, e.hiddenRadiusM, w.built));
      const figures = [[...near, builtOn[0]].reduce(joined)];
      for (let t = 0; t < layers[0].lighter.length; t++) {
        yield;
        figures.push([...layers.map(({ lighter }, i) => lightened(near[i], lighter[t])), builtOn[t + 1]].reduce(joined));
      }
      const shadow = figures[DRAW_RULES.generatedPeople.shadow];
      all = { shapes: figures.map((f) => track(toGeometry(f, shadow))), trunk: trunkOf(near[0], layers[0].model, jointsOf(BUILDS[d.build]), d.legs === 'trousers') };
      worn.set(key, all);
    }
    return all;
  }
  /** One person after the other, a few milliseconds a frame: a model has a dozen wearers and arrives for all of them at once. */
  let dressing: Promise<unknown> = Promise.resolve();
  let made = 0;

  const embody = (dress: Dress, motion: PersonMotion, name: string, first: MotionInput, sits = false, generated: Worn | null = null): StreetPerson => {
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
    const [near, ...far] = onEachBones(shapesOf(dress, sits), ownBones).map(track);
    // The distance tiers take these as they are (render/drawBudget.ts).
    setFarShapes(near, far);
    const mesh = new THREE.SkinnedMesh(near, cloth);
    mesh.name = 'body';
    throwSimpleShadow(mesh);
    group.add(mesh);
    group.updateMatrixWorld(true);
    shared.wear(mesh, ownBones, mesh.matrixWorld);
    // Room for raised arms and a stagger; the default sphere only fits the pose it was measured in. A seated man's origin is his seat.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, sits ? 0.2 : 0.95, 0), 1.45);
    let trunkInTheWay: Trunk | null = null;
    if (generated) {
      const wornAs = JSON.stringify([dress, generated.look]);
      const wear = async (layers: Layer[]) => {
        if (closed) return;
        const { shapes, trunk } = await finishInSlices(generatedShapes(generated, layers, dress, wornAs));
        if (closed) return;
        if (!sits) {
          trunkInTheWay = trunk;
          motion.tooStoutToFold = tooStoutToFold(trunk, motion.joints);
        }
        const own = onEachBones(shapes, ownBones).map(track);
        const body = new THREE.SkinnedMesh(own[0], cloth);
        body.name = generated.name;
        throwSimpleShadow(body);
        group.add(body);
        shared.wear(body, ownBones, mesh.bindMatrix);
        body.boundingSphere = mesh.boundingSphere!.clone();
        skins.push({ mesh: body, shapes: own });
        mesh.removeFromParent();
        apply();
      };
      Promise.all(generated.layers.map((l) => l.piece)).then(
        (layers) => (dressing = dressing.then(() => wear(layers)).catch((e) => console.warn(`${generated.name}: the built body stays`, e))),
        () => undefined // the built body stays
      );
    }

    const pose = motion.pose;
    // Hands that hold reins or a wheel are led there; on foot the arms make way for the coat.
    const bodyRest = bones[BONE.body].position.clone();
    const apply = () => {
      bones[BONE.body].position.set(bodyRest.x + pose[POSE.bodyX], bodyRest.y + pose[POSE.bodyY], bodyRest.z + pose[POSE.bodyZ]);
      bones[BONE.body].rotation.z = pose[POSE.bodyRoll];
      bones[BONE.pelvis].rotation.set(pose[POSE.pelvisPitch], pose[POSE.pelvisYaw], pose[POSE.pelvisRoll]);
      bones[BONE.chest].rotation.set(pose[POSE.chestPitch], pose[POSE.chestYaw], pose[POSE.chestRoll]);
      bones[BONE.head].rotation.set(pose[POSE.headPitch], pose[POSE.headYaw], pose[POSE.headRoll]);
      for (const side of [0, 1] as const) {
        const a = POSE.arm[side];
        const clear = trunkInTheWay && armClear(pose, side, motion.joints, trunkInTheWay);
        bones[BONE.arm[side]].rotation.set(clear ? clear[0] : pose[a], clear ? clear[1] : pose[a + 1], clear ? clear[2] : pose[a + 2]);
        bones[BONE.elbow[side]].rotation.x = clear ? clear[3] : pose[a + 3];
        bones[BONE.hand[side]].rotation.x = pose[a + 4];
        const l = POSE.leg[side];
        bones[BONE.leg[side]].rotation.set(pose[l], pose[l + 5], pose[l + 1]);
        bones[BONE.knee[side]].rotation.x = pose[l + 2];
        bones[BONE.ankle[side]].rotation.set(pose[l + 3], pose[l + 4], 0);
      }
    };
    // The last thing asked for, with the time and the ground of all the steps since the last pose.
    let asked: { input: MotionInput; everyS: number; own?: OwnPose } | null = null;
    const takePose = () => {
      if (!asked) return;
      const { input, everyS, own } = asked;
      asked = null;
      if (motion.step(input, own ? 0 : everyS)) apply();
      if (!own) return;
      bones[BONE.arm[1]].rotation.set(own.rightArm[0], 0, 0.06);
      bones[BONE.elbow[1]].rotation.x = own.rightArm[1];
      bones[BONE.hand[1]].rotation.x = 0;
      if (own.headYaw !== undefined) bones[BONE.head].rotation.y = own.headYaw;
    };
    const waits = shared.posedByPicture(ownBones, takePose);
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
      act: (input, watcherM = 0, own) => {
        const since = asked?.input;
        asked = {
          input: since ? { ...input, dt: since.dt + input.dt, movedM: Math.abs(since.movedM ?? 0) + Math.abs(input.movedM ?? 0) } : input,
          everyS: poseEvery(watcherM),
          own,
        };
        // Whoever sits holds reins or a wheel that are led to their hands in the same step.
        if (sits || !waits()) takePose();
      },
    };
    person.act(first);
    return person;
  };

  const create = (style: StreetStyle, variant: number, company?: Company): StreetPerson => {
    const dress = dressFor(style, variant);
    const motion = new PersonMotion(dress.build, MANNER[style], holdsOf(dress), 1 + made++);
    const layers = generatedFor(dress, variant, company);
    return embody(dress, motion, `street-${style}`, { action: 'stand', dt: 0, elapsed: 0 }, false, layers && onFoot(layers, dress));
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
    return { person: embody(dress, motion, `rider-${id}`, { action: 'drive', dt: 0, elapsed: 0 }, true, who.body ? seatedMan(who.body) : null), rider: seated };
  };
  return { create, carter, rider };
}
