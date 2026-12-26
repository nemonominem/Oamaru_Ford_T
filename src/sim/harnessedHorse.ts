import * as THREE from 'three';
import { cloneFigure } from './figureClone';
import { loadModel, standInFor, type LoadedModel, type ModelId } from './assetModels';
import type { CharacterAssetPool } from './characterModels';
import { PIVOT_GAITS, pivotGaitPhase, pivotPhaseOf } from './gait';
import { createHorseMover, LEG_BONES, LEG_KEYS, legRest, pairLegs, type HorseMover, type LegKey, type LegRest, type Vec3 } from './horseGait';
import { fitHarness, HARNESS_BONES, HEAD_FRAME, type HarnessMesh } from './horseHarness';
import { HORSEBACK, RIDING_TACK } from './ridingTack';
import { DRAW_RULES, skinShapes, type TieredSkin } from './render/drawBudget';
import { shareIndex, throwSimpleShadow } from './render/shadowShape';
import { createSharedSkeleton, onBones, type SharedSkeleton } from './sharedSkeleton';
import { recolourCoat } from './skinnedFigure';

/**
 * Every horse that pulls a cart (U-062), and the one that a farmer rides in the Race (C-168, C-172, `ridden`: with a gallop, in bridle and saddle): the generated horse (public/models/horse-draught-1914.glb) in its own coat and a cart
 * harness, standing between the shafts of whatever `group` is put into. Two draw calls a horse. All horses hang on one
 * THREE.Skeleton, each on its own stretch of it, so the whole stable needs one bone texture instead of one a horse.
 *
 *   horseGait.ts      where the hooves go and how the legs reach them (numbers only)
 *   horseHarness.ts   the harness described and fitted to the skin (numbers only); ridingTack.ts: the same for bridle and saddle
 *   this file         puts both on the model's bones; head, neck and tail; the code-built horse until the model has loaded
 *
 * Two clocks. `move()` runs on the simulation tick and only notes speed and time. `drawFrame()` runs once before a picture is drawn
 * and poses the horses near that camera, from where their carts are drawn. So nothing here can change the simulation, a cart
 * shoved by a crash takes its horse's planted hooves out from under it as it should, and far horses cost nothing.
 *
 * The joint with a cart is CART_JOINT (cartKinds.ts), read by both sides; HARNESS_JOINTS says where the chains hook on.
 */
export interface HarnessedHorse {
  /** Put this in the cart, on the ground, facing +Z. */
  group: THREE.Group;
  /** Code-built horse only (until the model has loaded, or for good without it): other code may turn these. */
  headPivot: THREE.Object3D;
  tailPivot: THREE.Object3D;
  /** One tick of the simulation: forward speed over the ground. */
  move: (dt: number, speedMps: number) => void;
  /**
   * Radians of stride so far, for the street's sound (streetSounds.ts): diagonal pairs come down at a quarter and three quarters
   * of a trot stride, a walk's four hooves at its quarters. Undefined until it has moved.
   */
  gaitPhase: () => number | undefined;
  /** Frighten it for so many seconds (a horn, a crash): head up and tossing, tail lashing. */
  startle: (sec: number) => void;
  /** Where the reins end, in this group's frame: left and right hand of a driver, or the rail they are tied to. */
  setReins: (left: Vec3, right: Vec3) => void;
  /** For a rider: a ridden horse's back, which rocks, leaps and sinks with the gallop. Its frame is the horse's at rest. */
  back: THREE.Group;
  /** How far the back is tipped now, radians, nose down is plus. */
  rock: () => number;
}

export interface HorseReport {
  skinned: boolean;
  x: number;
  z: number;
  speedMps: number;
  /** 0 walk .. 1 trot. */
  trot: number;
  posed: number;
  /** Furthest any planted hoof was drawn from where it landed, since the last report (m). */
  slipM: number;
  plantedHooves: number;
}

export interface HorseStable {
  /** `ridden`: carries a man in the Race instead of pulling a cart (C-168, C-172). Bridle and saddle, and it may gallop. */
  add: (coatHex: number, seed?: number, ridden?: boolean) => HarnessedHorse;
  /** Pose the horses near `camera`. Call once a frame, before the picture is drawn. */
  drawFrame: (camera: THREE.Camera) => void;
  /** Filled when the model arrives; read by the distance tiers (render/drawBudget.ts). */
  skins: readonly TieredSkin[];
  report: () => HorseReport[];
  dispose: () => void;
}

/** Posed every frame up to the first distance, twenty times a second to the second, not at all beyond (a horse is then about 15 pixels high). */
const POSE_EVERY_FRAME_M = 60;
/** By the street's time, not by frames, so that a picture of the same moment is the same on a slow and a fast machine. */
const FAR_POSE_EVERY_SEC = 1 / 20;
const POSE_UP_TO_M = 170;
/** Where an empty cart's reins are tied: its front board. */
const TIED_REINS: [Vec3, Vec3] = [[0.3, 1.02, -1.27], [-0.3, 1.02, -1.27]];
/** The generated mesh lets the trunk pull on the hooves (up to a fifth of their weight), which stretches them at a trot. Below the
 * first height only the leg moves the leg; above the second the weights are the model's own. */
const LEG_ONLY_BELOW_M = 0.55;
const MODEL_WEIGHTS_ABOVE_M = 0.75;

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** What all horses share: bone rest poses, measured legs, the harness and one set of shapes per coat. */
interface Pattern {
  scene: THREE.Object3D;
  /** Parents before children. */
  bones: { name: string; parent: number; restQuat: THREE.Quaternion; restPos: THREE.Vector3; toLocal: THREE.Quaternion }[];
  legs: LegRest[];
  /** Its material has the same features as the horse's own, so both use one shader program. */
  harness: { shapes: THREE.BufferGeometry[]; material: THREE.Material };
  /** Bridle and saddle, laid on the skin as it gives in a gallop. */
  tack: () => THREE.BufferGeometry[];
  gallopSkin: () => ReturnType<typeof gallopWeights>;
  coat: (hex: number) => THREE.BufferGeometry[];
  geometries: THREE.BufferGeometry[];
}

function skinnedMeshOf(root: THREE.Object3D): THREE.SkinnedMesh {
  let found: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) found = o as THREE.SkinnedMesh;
  });
  if (!found) throw new Error('horse model has no skinned mesh');
  return found;
}

/** Skin weights with the trunk's pull on the legs taken off. */
export function legWeights(geo: THREE.BufferGeometry, boneNames: readonly string[]): THREE.BufferAttribute {
  const pos = geo.getAttribute('position');
  const joint = geo.getAttribute('skinIndex');
  const from = geo.getAttribute('skinWeight');
  const out = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const names = [0, 1, 2, 3].map((k) => boneNames[joint.getComponent(i, k)]);
    const w = [0, 1, 2, 3].map((k) => from.getComponent(i, k));
    const isLeg = names.map((n) => n.startsWith('front_') || n.startsWith('hind_'));
    const isTrunk = names.map((n) => n === 'chest' || n === 'hips');
    const leg = w.reduce((s, v, k) => s + (isLeg[k] ? v : 0), 0);
    const keep = THREE.MathUtils.clamp((pos.getY(i) - LEG_ONLY_BELOW_M) / (MODEL_WEIGHTS_ABOVE_M - LEG_ONLY_BELOW_M), 0, 1);
    if (leg > 0.02 && keep < 1) {
      const moved = w.reduce((s, v, k) => s + (isTrunk[k] ? v * (1 - keep) : 0), 0);
      for (let k = 0; k < 4; k++) w[k] = isLeg[k] ? (w[k] * (leg + moved)) / leg : isTrunk[k] ? w[k] * keep : w[k];
    }
    out.set(w, i * 4);
  }
  return new THREE.BufferAttribute(out, 4);
}

/** Where a galloping horse's skin has to give: between these heights the thighs and shoulders pull the trunk's skin along with them. */
const GALLOP_SKIN = { fromY: 0.62, fullFromY: 0.8, fullToY: 1.0, toY: 1.5, passes: 14, backFromZ: -0.5, backZ: -0.36 };

/**
 * Skin weights for the gallop (C-168). The model's weights change from trunk to thigh within a hand's breadth, which is enough for a
 * trot; a hind leg stretched out behind leaves the buttock standing as a ledge. Here every weight is evened out with its
 * neighbours along the skin, most at the top of the legs and not at all on the back and below the knees.
 */
export function gallopWeights(geo: THREE.BufferGeometry, boneCount: number): { skinIndex: THREE.BufferAttribute; skinWeight: THREE.BufferAttribute } {
  const [pos, joint, weight] = ['position', 'skinIndex', 'skinWeight'].map((n) => geo.getAttribute(n));
  // Points that lie on each other (seams of the colours and normals) are one point of the skin.
  const same = new Map<string, number>();
  const point = Array.from({ length: pos.count }, (_, i) => {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 1e4)).join();
    if (!same.has(key)) same.set(key, same.size);
    return same.get(key)!;
  });
  let now = new Float32Array(same.size * boneCount);
  const give = new Float32Array(same.size);
  const next: Set<number>[] = Array.from({ length: same.size }, () => new Set());
  const { smoothstep, lerp: mix } = THREE.MathUtils;
  for (let i = 0; i < pos.count; i++) {
    const p = point[i];
    const y = pos.getY(i);
    // Ahead of the loins the skin of the back stays with the trunk.
    const onBack = smoothstep(pos.getZ(i), GALLOP_SKIN.backFromZ, GALLOP_SKIN.backZ);
    give[p] = smoothstep(y, GALLOP_SKIN.fromY, GALLOP_SKIN.fullFromY) * (1 - smoothstep(y, GALLOP_SKIN.fullToY, mix(GALLOP_SKIN.toY, GALLOP_SKIN.fullToY + 0.05, onBack)));
    now.fill(0, p * boneCount, (p + 1) * boneCount);
    for (let k = 0; k < 4; k++) now[p * boneCount + joint.getComponent(i, k)] += weight.getComponent(i, k);
  }
  const index = geo.index!;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => point[index.getX(i + k)]);
    for (const [u, w] of [[a, b], [b, c], [c, a]]) if (u !== w) next[u].add(w), next[w].add(u);
  }
  for (let pass = 0; pass < GALLOP_SKIN.passes; pass++) {
    const after = now.slice();
    next.forEach((around, p) => {
      if (!give[p] || !around.size) return;
      for (let b = 0; b < boneCount; b++) {
        let sum = 0;
        for (const q of around) sum += now[q * boneCount + b];
        after[p * boneCount + b] += give[p] * 0.7 * (sum / around.size - now[p * boneCount + b]);
      }
    });
    now = after;
  }
  const skinIndex = new Uint16Array(pos.count * 4);
  const skinWeight = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const all = Array.from(now.subarray(point[i] * boneCount, (point[i] + 1) * boneCount), (w, b) => [w, b]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    const total = all.reduce((s, [w]) => s + w, 0);
    all.forEach(([w, b], k) => {
      skinIndex[i * 4 + k] = b;
      skinWeight[i * 4 + k] = w / total;
    });
  }
  return { skinIndex: new THREE.BufferAttribute(skinIndex, 4), skinWeight: new THREE.BufferAttribute(skinWeight, 4) };
}

/** The same shape on other weights. */
function withSkin(g: THREE.BufferGeometry, skin: ReturnType<typeof gallopWeights>): THREE.BufferGeometry {
  const own = new THREE.BufferGeometry();
  for (const n of Object.keys(g.attributes)) own.setAttribute(n, g.attributes[n]);
  own.setAttribute('skinIndex', skin.skinIndex);
  own.setAttribute('skinWeight', skin.skinWeight);
  shareIndex(g, own);
  return own;
}

/** Middle of a hoof on the ground: of the points near the ground by the end of its pastern. */
function hoofAt(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, near: THREE.Vector3): Vec3 {
  const box = new THREE.Box2();
  const p = new THREE.Vector2();
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0.05 && Math.hypot(pos.getX(i) - near.x, pos.getZ(i) - near.z) < 0.22) box.expandByPoint(p.set(pos.getX(i), pos.getZ(i)));
  }
  box.getCenter(p);
  return [p.x, 0, p.y];
}

function gearGeometry(fitted: HarnessMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(fitted.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(fitted.normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(fitted.color, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(fitted.joints, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(fitted.weights, 4));
  g.setIndex(new THREE.BufferAttribute(fitted.index, 1));
  return g;
}

function makePattern(model: LoadedModel): Pattern {
  const mesh = skinnedMeshOf(model.scene);
  const { bones, boneInverses } = mesh.skeleton;
  const rest = boneInverses.map((m) => m.clone().invert());
  const names = bones.map((b) => b.name);
  const at = (n: string): Vec3 => {
    const e = rest[names.indexOf(n)].elements;
    return [e[12], e[13], e[14]];
  };
  const quats = rest.map((m) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(m)));
  const order: number[] = [];
  const place = (i: number) => {
    if (order.includes(i)) return;
    const p = bones.indexOf(bones[i].parent as THREE.Bone);
    if (p >= 0) place(p);
    order.push(i);
  };
  bones.forEach((_, i) => place(i));

  const base = mesh.geometry.clone();
  base.setAttribute('skinWeight', legWeights(mesh.geometry, names));
  const position = base.getAttribute('position');
  const legs = pairLegs(
    LEG_KEYS.map((key: LegKey) => {
      const j = LEG_BONES.map((b) => at(`${key}_${b}`));
      return legRest(key, [j[0], j[1], j[2], j[3], hoofAt(position, new THREE.Vector3(...j[3]))]);
    })
  );

  const flat = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array => {
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    return out;
  };
  const bodyOf = (joint: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, weight: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => ({
    position: flat(position), index: base.index!.array, joints: flat(joint), weights: flat(weight), boneNames: names,
  });
  const harness = gearGeometry(fitHarness(bodyOf(base.getAttribute('skinIndex'), base.getAttribute('skinWeight'))));

  const plain = skinShapes(base);
  const harnessShapes = skinShapes(harness, DRAW_RULES.harnessErrorShare);
  const geometries = [...plain, ...harnessShapes];
  const coats = new Map<number, THREE.BufferGeometry[]>();
  let givingSkin: ReturnType<typeof gallopWeights> | null = null;
  const gallopSkin = () => (givingSkin ??= gallopWeights(base, names.length));
  let tack: THREE.BufferGeometry[] | null = null;
  return {
    gallopSkin,
    tack: () => {
      if (!tack) {
        const { skinIndex, skinWeight } = gallopSkin();
        geometries.push(...(tack = skinShapes(gearGeometry(fitHarness(bodyOf(skinIndex, skinWeight), RIDING_TACK)))));
      }
      return tack;
    },
    scene: model.scene,
    bones: order.map((i) => {
      const p = bones.indexOf(bones[i].parent as THREE.Bone);
      return {
        name: names[i],
        parent: p < 0 ? -1 : order.indexOf(p),
        restQuat: quats[i],
        restPos: new THREE.Vector3().setFromMatrixPosition(p < 0 ? rest[i] : new THREE.Matrix4().multiplyMatrices(boneInverses[p], rest[i])),
        toLocal: p < 0 ? new THREE.Quaternion() : quats[p].clone().invert(),
      };
    }),
    legs,
    harness: { shapes: harnessShapes, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05, side: (mesh.material as THREE.Material).side }) },
    geometries,
    coat: (hex) => {
      let shapes = coats.get(hex);
      if (!shapes) {
        // recolourCoat works on a mesh; the coloured vertices are then shared by all this coat's shapes.
        const dyed = new THREE.SkinnedMesh(base, mesh.material);
        recolourCoat(dyed, hex);
        shapes = plain.map((g) => {
          const own = new THREE.BufferGeometry();
          for (const n of Object.keys(g.attributes)) own.setAttribute(n, g.attributes[n]);
          own.setAttribute('color', dyed.geometry.getAttribute('color'));
          shareIndex(g, own);
          return own;
        });
        coats.set(hex, shapes);
        geometries.push(...shapes);
      }
      return shapes;
    },
  };
}

interface Kept extends HarnessedHorse {
  dress: (pattern: Pattern) => void;
  draw: (camera: THREE.Vector3) => void;
  report: () => HorseReport;
}

export const HORSE_MODEL: ModelId = 'horse-draught-1914';

export function createHorseStable(
  pool: Pick<CharacterAssetPool, 'buildHorse'>,
  options: {
    groundY?: (x: number, z: number) => number;
    load?: () => Promise<LoadedModel>;
    /** Both shared with other animals (animalFigures.ts) if given; the caller then disposes the skeleton. */
    shared?: SharedSkeleton;
    skins?: TieredSkin[];
  } = {}
): HorseStable {
  const horses: Kept[] = [];
  const skins: TieredSkin[] = options.skins ?? [];
  let pattern: Pattern | null = null;
  let closed = false;
  const shared = options.shared ?? createSharedSkeleton();
  const { skeleton, enlist, wear } = shared;
  (options.load ?? (() => loadModel(HORSE_MODEL)))().then(
    (model) => {
      if (closed) return;
      pattern = makePattern(model);
      horses.forEach((h) => h.dress(pattern!));
    },
    () => undefined // the code-built horses stay
  );

  const add = (coatHex: number, seed = horses.length, ridden = false): HarnessedHorse => {
    const fallback = pool.buildHorse(coatHex, !ridden);
    // A galloping body rocks and leaps inside the group that the traffic moves.
    if (!options.load && !pattern) standInFor(HORSE_MODEL, fallback.group);
    const group = ridden ? new THREE.Group() : fallback.group;
    if (ridden) group.add(fallback.group);
    const body3d = fallback.group;
    let speed = 0;
    let owed = 0;
    let fright = 0;
    let clock = seed * 7.3;
    let posed = 0;
    let worstSlip = 0;
    const back = new THREE.Group();
    body3d.add(back);
    const [out, up, ahead] = HORSEBACK.fist;
    let reins: [Vec3, Vec3] = ridden ? [[out, up, ahead], [-out, up, ahead]] : TIED_REINS;
    let body: { bones: THREE.Bone[]; hands: [THREE.Bone, THREE.Bone]; mover: HorseMover } | null = null;
    const turns = new Map<string, THREE.Quaternion>();
    const quats: THREE.Quaternion[] = [];

    const setReins = (left: Vec3, right: Vec3) => {
      reins = [left, right];
      body?.hands.forEach((h, i) => h.position.set(...reins[i]));
    };

    const dress = (p: Pattern) => {
      const scene = cloneFigure(p.scene);
      const mesh = skinnedMeshOf(scene);
      const bones = p.bones.map((b) => scene.getObjectByName(b.name) as THREE.Bone);
      const extra = HARNESS_BONES.map((name) => {
        const b = new THREE.Bone();
        b.name = name;
        scene.add(b);
        return b;
      });
      const hands: [THREE.Bone, THREE.Bone] = [extra[1], extra[2]];
      // Skin and harness on the same bones: the horse's in the model's order, then the harness's own.
      const first = enlist(
        [...mesh.skeleton.bones, ...extra],
        [...mesh.skeleton.boneInverses.map((m) => m.clone()), ...extra.map(() => new THREE.Matrix4())]
      );
      wear(mesh, first, mesh.bindMatrix);
      const gear = [ridden ? p.tack() : p.harness.shapes].map((shapes) => {
        const own = onBones(shapes, first);
        const m = new THREE.SkinnedMesh(own[0], p.harness.material);
        m.name = ridden ? 'riding-tack' : 'cart-harness';
        wear(m, first, new THREE.Matrix4());
        scene.add(m);
        return { mesh: m, shapes: own };
      });
      const coat = onBones(ridden ? p.coat(coatHex).map((g) => withSkin(g, p.gallopSkin())) : p.coat(coatHex), first);
      p.geometries.push(...coat, ...gear.flatMap((w) => w.shapes));
      mesh.geometry = coat[0];
      for (const m of [mesh, ...gear.map((w) => w.mesh)]) {
        throwSimpleShadow(m);
        m.receiveShadow = true;
        // Room for a trot, a tossed head and the reins; computing it from the posed skin costs more than the culling saves.
        m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.05, 0.15), 1.9);
      }
      skins.push({ mesh, shapes: coat }, ...gear);
      scene.name = 'harnessed-horse';
      body3d.clear();
      body3d.add(scene, back);
      for (const b of p.bones) turns.set(b.name, new THREE.Quaternion());
      quats.push(...p.bones.map(() => new THREE.Quaternion()));
      body = { bones, hands, mover: createHorseMover(p.legs, seed * 0.37, ridden) };
      setReins(...reins);
      owed = 0;
      pose(0);
    };

    const q = new THREE.Quaternion();
    const turn = (name: string, axis: THREE.Vector3, angle: number, then?: [THREE.Vector3, number]) => {
      const t = turns.get(name)!;
      t.setFromAxisAngle(axis, angle);
      if (then) t.multiply(q.setFromAxisAngle(...then));
    };

    /** Head, neck and tail, about the horse's own axes (+X nods down, +Y turns to its left). */
    const poseHead = (still: number, trot: number, nod: number, gallop: number) => {
      const s = Math.sin;
      const scared = Math.min(1, fright / 0.5);
      const calm = 1 - scared;
      // At work the neck leans a little into the collar; after a while standing it hangs.
      const rest = THREE.MathUtils.smoothstep(still, 5, 9) * 0.2;
      const idle = still > 0 ? 1 : 0.4;
      const neck = 0.2 * gallop + calm * (0.05 + rest + idle * 0.03 * s(clock * 0.9)) - scared * (0.26 + 0.1 * s(clock * 11));
      turn('neck1', X, neck + nod);
      turn('neck2', X, neck * 0.3, [Y, -0.4 * HEAD_FRAME.turned]);
      const look = calm * idle * 0.12 * s(clock * 0.31) * s(clock * 0.83) + scared * 0.16 * s(clock * 5.3);
      turn('head', Y, look - 0.6 * HEAD_FRAME.turned, [X, -0.3 * gallop - 0.7 * nod - rest * 0.5 + scared * 0.12 * s(clock * 11 + 0.8)]);
      const swish = calm * (0.05 + 0.16 * Math.max(0, s(clock * 0.47)) ** 3) + scared * 0.34;
      const rate = scared > 0 ? 9 : 4.2;
      turn('tail1', X, 0.04 + 0.14 * trot + 0.5 * gallop + 0.1 * scared, [Z, swish * s(clock * rate)]);
      turn('tail2', Z, swish * 0.9 * s(clock * rate - 0.8), [X, 0.05 * trot]);
      turn('tail3', Z, swish * 1.1 * s(clock * rate - 1.6));
    };

    const pose = (dt: number) => {
      if (!body || !pattern) return;
      clock += dt;
      fright = Math.max(0, fright - dt);
      const { mover, bones } = body;
      if (ridden) {
        body3d.rotation.x = mover.pose.rock;
        body3d.position.y = mover.pose.leap;
      }
      body3d.updateWorldMatrix(true, false);
      const p = mover.update(dt, body3d.matrixWorld.elements, speed, options.groundY);
      poseHead(p.standingSec, p.trot, p.nod, p.gallop);
      LEG_KEYS.forEach((key, i) => {
        const leg = p.legs[i];
        LEG_BONES.forEach((b, k) => turn(`${key}_${b}`, Z, leg.sideways, [X, leg.turn[k]]));
      });
      pattern.bones.forEach((b, i) => {
        // Turn away from the rest pose, in the horse's frame. A leg bone's is its own; the others add to their parent's.
        const own = turns.get(b.name)!;
        const isLeg = b.name.startsWith('front_') || b.name.startsWith('hind_');
        quats[i].copy(own);
        if (!isLeg && b.parent >= 0) quats[i].premultiply(quats[b.parent]);
        const bone = bones[i];
        // local = (parent turn * parent rest)^-1 * turn * rest
        bone.quaternion.copy(b.toLocal);
        if (b.parent >= 0) bone.quaternion.multiply(q.copy(quats[b.parent]).invert());
        bone.quaternion.multiply(quats[i]).multiply(b.restQuat);
        bone.position.copy(b.restPos);
        if (b.parent < 0) bone.position.y -= p.sink;
      });
      if (ridden) {
        back.position.y = -p.sink;
        body.hands.forEach((h, i) => (h.position.y = reins[i][1] - p.sink));
      }
      posed++;
    };

    const v = new THREE.Vector3();
    /** Where each planted hoof is drawn against where it landed. */
    const measure = (): number => {
      if (!body || !pattern) return 0;
      group.updateWorldMatrix(true, true);
      let worst = 0;
      body.mover.hooves().forEach((h, i) => {
        if (!h.planted) return;
        const k = pattern!.bones.findIndex((b) => b.name === `${LEG_KEYS[i]}_pastern`);
        const [pastern, hoof] = [pattern!.legs[i].joints[3], pattern!.legs[i].joints[4]];
        v.set(hoof[0] - pastern[0], hoof[1] - pastern[1], hoof[2] - pastern[2]).applyQuaternion(q.copy(pattern!.bones[k].restQuat).invert());
        body!.bones[k].localToWorld(v);
        worst = Math.max(worst, Math.hypot(v.x - h.world[0], v.y - h.world[1], v.z - h.world[2]));
      });
      return worst;
    };

    const horse: Kept = {
      group,
      headPivot: fallback.headPivot,
      tailPivot: fallback.tailPivot,
      move: (dt, speedMps) => {
        speed = speedMps;
        owed += dt;
        if (body) return;
        // The code-built horse: rigid legs swung by distance (gait.ts, P-14).
        const g = PIVOT_GAITS.draughtHorse;
        const swing = Math.sin(pivotGaitPhase(horse, speedMps * dt, dt, g, 1, seed)) * g.amp * Math.min(1, speedMps / 0.35);
        [1, -1, -1, 1].forEach((side, i) => {
          fallback.legPivots[i].rotation.x = swing * side;
          fallback.kneePivots[i].rotation.x = Math.max(0, -swing * side) * 0.42;
        });
        clock += dt;
        fright = Math.max(0, fright - dt);
        const scared = Math.min(1, fright / 0.5);
        fallback.headPivot.rotation.x = 0.1 - 0.35 * scared + Math.sin(clock * (scared > 0 ? 11 : 3.2)) * 0.12;
        fallback.tailPivot.rotation.z = Math.sin(clock * (scared > 0 ? 9 : 4.5)) * (0.22 + 0.2 * scared);
      },
      gaitPhase: () => (body ? 2 * Math.PI * (body.mover.pose.strides + 0.25) : pivotPhaseOf(horse)),
      startle: (sec) => {
        fright = sec;
      },
      setReins,
      back,
      rock: () => (ridden ? body3d.rotation.x : 0),
      dress,
      draw: (eye) => {
        if (!body || !group.visible) return;
        const d = Math.hypot(group.matrixWorld.elements[12] - eye.x, group.matrixWorld.elements[14] - eye.z);
        if (d > POSE_UP_TO_M || (d > POSE_EVERY_FRAME_M && owed < FAR_POSE_EVERY_SEC)) return;
        const dt = Math.min(owed, 0.5);
        owed = 0;
        pose(dt);
        worstSlip = Math.max(worstSlip, d < POSE_EVERY_FRAME_M ? measure() : 0);
      },
      report: () => {
        const e = group.matrixWorld.elements;
        const r: HorseReport = {
          skinned: !!body,
          x: e[12],
          z: e[14],
          speedMps: speed,
          trot: body?.mover.pose.trot ?? 0,
          posed,
          slipM: worstSlip,
          plantedHooves: body?.mover.hooves().filter((h) => h.planted).length ?? 0,
        };
        worstSlip = 0;
        return r;
      },
    };
    horses.push(horse);
    if (pattern) dress(pattern);
    return horse;
  };

  const eye = new THREE.Vector3();
  return {
    add,
    drawFrame: (camera) => {
      camera.getWorldPosition(eye);
      horses.forEach((h) => h.draw(eye));
    },
    skins,
    report: () => horses.map((h) => h.report()),
    dispose: () => {
      closed = true;
      pattern?.geometries.forEach((g) => g.dispose());
      pattern?.harness.material.dispose();
      if (!options.shared) skeleton.dispose();
      skins.length = 0;
    },
  };
}
