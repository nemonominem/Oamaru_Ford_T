/**
 * What a paddock sheep looks like on screen (C-145). The traffic moves `group` over the ground and tells the figure how
 * far it went; everything else here is presentation, done once per drawn frame and only for sheep the camera sees.
 *
 *   passenger-sheep-1914.glb -> withoutRosette() -> softenSkin() -> simplifySteps() -> one shared set of shapes, near to far
 *   then per sheep: skeleton, size, mirror, fleece, horns
 *
 * Gaits advance by distance, so planted hooves stay put: the model's own walk, and a gallop computed from
 * GALLOPS.sheep (quadrupedGallop.ts) on the model's skeleton. Until the GLB has loaded, or if it cannot, the hand-built sheep stands in.
 */
import * as THREE from 'three';
import { loadModel, standInFor, type LoadedModel, type ModelId } from './assetModels';
import type { ArticulatedAnimalRig } from './characterModels';
import { PIVOT_GAITS, pivotGaitPhase, walkClipAdvance } from './gait';
import { DRAW_RULES, type DrawFollower } from './render/drawBudget';
import { simplifySteps } from './render/meshSimplify';
import { finishInSlices, type Steps } from './render/slices';
import { sheepPose, SHEEP_STILL_BELOW_MPS, type SheepLook, type SheepPose } from './sheepFlock';
import { GALLOPS, makeGallop, type Gallop } from './quadrupedGallop';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';

export interface SheepFigure {
  /** On the ground under the sheep; the traffic sets its x, y, z and yaw. */
  group: THREE.Group;
  /** Tell the figure what the sheep did in this step of the simulation. A frightened sheep that cannot run on stands watching. */
  move: (distanceM: number, dt: number, frightened?: boolean) => void;
}

export interface SheepFigures {
  add: (look: SheepLook, seed: number, racing?: boolean) => SheepFigure;
  /** Poses and simplifies each sheep for this camera (createDistanceTiers().follow). */
  present: DrawFollower;
  /** Numbers for tests and QA: per sheep, the pose, the shape in use (-1 the full one) and whether the camera sees it. */
  report: () => { model: boolean; pose: SheepPose; tier: number; seen: boolean; triangles: number }[];
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

/** Where Baa-bara's collar and rosette are on the model, metres, standing. */
const ROSETTE_BOX = { minY: 0.38, maxY: 0.8, minZ: 0.3, maxZ: 0.56 };

/**
 * The ewe without her blue collar and rosette. They are part of her one skin, so the blue vertices and their neighbours
 * are let go: each settles at the average place and colour of its neighbours, held by the wool around the patch.
 */
export function withoutRosette(source: THREE.BufferGeometry): { geometry: THREE.BufferGeometry; patch: number[] } {
  const geo = source.clone();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const col = geo.getAttribute('color') as THREE.BufferAttribute;
  const index = geo.index!;
  const near: Set<number>[] = Array.from({ length: pos.count }, () => new Set<number>());
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    for (let k = 0; k < 3; k++) near[t[k]].add(t[(k + 1) % 3]).add(t[(k + 2) % 3]);
  }
  const picked = new Set<number>();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y < ROSETTE_BOX.minY || y > ROSETTE_BOX.maxY || z < ROSETTE_BOX.minZ || z > ROSETTE_BOX.maxZ) continue;
    // Wool is always redder than blue.
    if (col.getZ(i) > col.getX(i) * 0.92) picked.add(i);
  }
  const patch = new Set(picked);
  for (const v of picked) for (const n of near[v]) patch.add(n);
  const list = [...patch];
  for (let round = 0; round < 300; round++) {
    for (const v of list) {
      const s = [0, 0, 0, 0, 0, 0];
      for (const n of near[v]) {
        s[0] += pos.getX(n); s[1] += pos.getY(n); s[2] += pos.getZ(n);
        s[3] += col.getX(n); s[4] += col.getY(n); s[5] += col.getZ(n);
      }
      const k = near[v].size;
      pos.setXYZ(v, s[0] / k, s[1] / k, s[2] / k);
      col.setXYZ(v, s[3] / k, s[4] / k, s[5] / k);
    }
  }
  geo.computeVertexNormals();
  return { geometry: geo, patch: list };
}

/**
 * The model's skin follows the thigh and the shoulder with a hard line where the leg meets the body, which shows as a
 * crease in a gallop, and at the hock as a loose flap. Here every vertex above the fetlocks shares its neighbours' bones a little, so the skin stretches.
 */
export function* softenSkin(geo: THREE.BufferGeometry, rounds = 12): Steps<void> {
  const pos = geo.getAttribute('position');
  const joints = (geo.getAttribute('skinIndex') as THREE.BufferAttribute).clone();
  const weights = (geo.getAttribute('skinWeight') as THREE.BufferAttribute).clone();
  const index = geo.index!;
  const near: Set<number>[] = Array.from({ length: pos.count }, () => new Set<number>());
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    for (let k = 0; k < 3; k++) near[t[k]].add(t[(k + 1) % 3]).add(t[(k + 2) % 3]);
  }
  let shares = near.map((_, i) => {
    const m = new Map<number, number>();
    for (let k = 0; k < 4; k++) {
      const w = weights.getComponent(i, k);
      if (w > 0) m.set(joints.getComponent(i, k), (m.get(joints.getComponent(i, k)) ?? 0) + w);
    }
    return m;
  });
  for (let round = 0; round < rounds; round++) {
    yield;
    shares = shares.map((own, i) => {
      const give = 0.6 * THREE.MathUtils.clamp((pos.getY(i) - 0.15) / 0.08, 0, 1);
      if (!give) return own;
      const m = new Map<number, number>();
      own.forEach((w, j) => m.set(j, w * (1 - give)));
      for (const n of near[i]) shares[n].forEach((w, j) => m.set(j, (m.get(j) ?? 0) + (w * give) / near[i].size));
      return m;
    });
  }
  shares.forEach((m, i) => {
    const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0);
    for (let k = 0; k < 4; k++) {
      joints.setComponent(i, k, top[k]?.[0] ?? 0);
      weights.setComponent(i, k, (top[k]?.[1] ?? 0) / sum);
    }
  });
  geo.setAttribute('skinIndex', joints);
  geo.setAttribute('skinWeight', weights);
}

function withIndex(source: THREE.BufferGeometry, index: ArrayLike<number>): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  for (const name of Object.keys(source.attributes)) geo.setAttribute(name, source.attributes[name]);
  geo.setIndex(new THREE.BufferAttribute(Uint16Array.from(index), 1));
  return geo;
}

/** The model's head, standing: a point between the horns and the way it is turned. Measured on passenger-sheep-1914. */
const HEAD = { x: 0.047, y: 0.822, z: 0.545, yaw: 0.42 };
/** A merino ram's horn: from beside the poll back, down and round the ear. Metres and radians in the head's frame. */
const HORN = { fromAngle: 1.12, turns: 1.2, radius: [0.092, 0.05], out: [0.026, 0.185], outBy: 0.42, thick: [0.031, 0.006], centreY: -0.045, centreZ: -0.055, rings: 26, sides: 8 };

/** Both horns in the standing model's frame. */
export function ramHorns(): THREE.BufferGeometry {
  const { rings, sides } = HORN;
  const lerp = ([a, b]: readonly number[], t: number) => a + (b - a) * t;
  const positions: number[] = [];
  const index: number[] = [];
  const along = Array.from({ length: rings + 1 }, (_, k) => {
    const t = k / rings;
    const a = HORN.fromAngle + t * HORN.turns * Math.PI * 2;
    const r = lerp(HORN.radius, t);
    return new THREE.Vector3(lerp(HORN.out, t ** HORN.outBy), HORN.centreY + r * Math.sin(a), HORN.centreZ + r * Math.cos(a));
  });
  const toModel = new THREE.Matrix4().makeRotationY(HEAD.yaw).setPosition(HEAD.x, HEAD.y, HEAD.z);
  const t = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (const side of [1, -1]) {
    const first = positions.length / 3;
    for (let k = 0; k <= rings; k++) {
      t.subVectors(along[Math.min(rings, k + 1)], along[Math.max(0, k - 1)]).normalize();
      n.crossVectors(t, v.set(1, 0, 0)).normalize();
      b.crossVectors(t, n);
      const r = lerp(HORN.thick, k / rings) * (k % 2 ? 1.07 : 1); // Growth rings.
      for (let s = 0; s < sides; s++) {
        const w = (s / sides) * Math.PI * 2;
        v.copy(along[k]).addScaledVector(n, Math.cos(w) * r).addScaledVector(b, Math.sin(w) * r);
        v.x *= side;
        v.applyMatrix4(toModel);
        positions.push(v.x, v.y, v.z);
      }
    }
    for (let k = 0; k < rings; k++) {
      for (let s = 0; s < sides; s++) {
        const p = first + k * sides + s;
        const q = first + k * sides + ((s + 1) % sides);
        if (side > 0) index.push(p, q, p + sides, q, q + sides, p + sides);
        else index.push(p, p + sides, q, q, p + sides, q + sides);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Figures
// ---------------------------------------------------------------------------

interface SheepModel {
  gltf: LoadedModel;
  /** Shapes for DRAW_RULES.skinnedTiers, near first. */
  shapes: THREE.BufferGeometry[];
  full: THREE.BufferGeometry;
  horns: THREE.BufferGeometry;
  hornMaterial: THREE.Material;
  gallop: Gallop;
}

export function* prepareSheepModel(loaded: LoadedModel): Steps<SheepModel> {
  let body: THREE.SkinnedMesh | null = null;
  loaded.scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh;
  });
  if (!body) throw new Error('passenger-sheep-1914 has no skinned mesh');
  const skin = body as THREE.SkinnedMesh;
  const { geometry: full } = withoutRosette(skin.geometry);
  yield* softenSkin(full);
  yield;
  const shapes = (yield* simplifySteps(
    { positions: full.getAttribute('position').array, index: full.index!.array, colours: full.getAttribute('color').array },
    DRAW_RULES.skinnedTiers.map((t) => t.errorM)
  )).map((index) => withIndex(full, index));
  yield;
  const gallop = makeGallop(loaded.scene, GALLOPS.sheep);
  yield;
  const horns = ramHorns();
  const head = skin.skeleton.bones.findIndex((b) => b.name === 'head');
  // The horns hang on the head bone, so they are kept in its frame.
  horns.applyMatrix4(new THREE.Matrix4().multiplyMatrices(skin.skeleton.boneInverses[head], skin.bindMatrix));
  const hornMaterial = new THREE.MeshStandardMaterial({ color: 0x8f8062, roughness: 0.75 });
  return { gltf: { scene: loaded.scene, animations: [...loaded.animations, gallop.clip] }, shapes, full, horns, hornMaterial, gallop };
}

/** One preparation per loaded model, kept as long as the model itself: a rebuilt scene does not pay for it again. */
const prepared = new WeakMap<THREE.Object3D, Promise<SheepModel>>();
function preparedModel(loaded: LoadedModel): Promise<SheepModel> {
  let p = prepared.get(loaded.scene);
  if (!p) prepared.set(loaded.scene, (p = finishInSlices(prepareSheepModel(loaded))));
  return p;
}

interface Entry {
  look: SheepLook;
  seed: number;
  group: THREE.Group;
  /** Holds the stand-in, then the model. */
  body: THREE.Group;
  standIn: ArticulatedAnimalRig;
  /** In the Race: she stands and gallops, never grazes. */
  racing: boolean;
  figure: SkinnedFigure | null;
  mesh: THREE.SkinnedMesh | null;
  horns: THREE.Mesh | null;
  gallop: THREE.AnimationAction | null;
  gallopAt: number;
  gallopStrideM: number;
  pose: SheepPose;
  tier: number;
  seen: boolean;
  /** Since the last time it was posed. */
  movedM: number;
  passedSec: number;
  speed: number;
  stillSec: number;
}

/** A sheep in any pose, about its own origin (metres, at size 1). */
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0.1), 0.95);

const SHEEP_MODEL: ModelId = 'passenger-sheep-1914';
const loadSheep = () => loadModel(SHEEP_MODEL);

export function createSheepFigures(
  buildStandIn: (ram: boolean) => ArticulatedAnimalRig,
  load: () => Promise<LoadedModel> = loadSheep
): SheepFigures {
  const entries: Entry[] = [];
  const owned: { dispose: () => void }[] = [];
  let model: SheepModel | null = null;
  /** Each brings its stand-in into sight after all. */
  const standIns: (() => void)[] = [];
  let disposed = false;

  const shapeAt = (m: SheepModel, tier: number) => (tier < 0 ? m.full : m.shapes[tier]);
  const showsHorns = (tier: number) => tier < DRAW_RULES.skinnedTiers.length - 1;

  const dress = (e: Entry, m: SheepModel) => {
    const { look } = e;
    e.figure = attachSkinnedFigure({ group: e.body, headPivot: e.standIn.headPivot }, m.gltf, 'graze', {
      offset: new THREE.Vector3(),
      scale: look.scale,
      layer: [],
    });
    e.standIn.group.removeFromParent();
    e.figure.root.scale.x *= look.girth * (look.mirrored ? -1 : 1);
    e.figure.root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) (e.mesh = o as THREE.SkinnedMesh).userData.layer = 'sheep';
    });
    const mesh = e.mesh!;
    const fleece = (mesh.material as THREE.MeshStandardMaterial).clone();
    fleece.color.setRGB(look.fleece[0], look.fleece[1], look.fleece[2], THREE.LinearSRGBColorSpace);
    fleece.roughness = 0.95;
    owned.push(fleece);
    mesh.material = fleece;
    // The tier was chosen for the stand-in already; present() changes the shape only when the tier changes.
    mesh.geometry = shapeAt(m, e.tier);
    mesh.boundingSphere = REACH.clone();
    if (look.ram) {
      e.horns = new THREE.Mesh(m.horns, m.hornMaterial);
      e.horns.castShadow = true;
      e.horns.receiveShadow = true;
      e.horns.visible = showsHorns(e.tier);
      mesh.skeleton.getBoneByName('head')!.add(e.horns);
    }
    // Out of step from the start.
    e.figure.mixer.setTime((e.seed * 1.37) % 4);
    e.gallop = e.figure.mixer.clipAction(m.gallop.clip);
    e.gallopStrideM = m.gallop.strideM;
    e.gallopAt = (e.seed * 0.37) % 1;
    e.pose = 'graze';
  };

  function* dressAll(m: SheepModel): Steps<void> {
    for (const e of [...entries]) {
      if (!disposed && !e.figure) dress(e, m);
      yield;
    }
  }

  load().then(
    async (loaded) => {
      try {
        const m = await preparedModel(loaded);
        if (disposed) return;
        // Freed from the graphics card with the scene; the prepared model itself is kept.
        owned.push(m.horns, m.hornMaterial, m.full, ...m.shapes);
        model = m;
        await finishInSlices(dressAll(m));
      } catch (error) {
        standIns.forEach((show) => show());
        console.error('The paddock sheep keep their stand-ins: the model could not be prepared.', error);
      }
    },
    () => undefined // Not fetched: the stand-ins stay.
  );

  const add: SheepFigures['add'] = (look, seed, racing = false) => {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const standIn = buildStandIn(look.ram);
    standIn.group.scale.multiplyScalar(look.scale);
    body.add(standIn.group);
    if (load === loadSheep && !model) standIns.push(standInFor(SHEEP_MODEL, standIn.group));
    group.add(body);
    const e: Entry = {
      look, seed, group, body, standIn, racing, figure: null, mesh: null, horns: null, gallop: null, gallopAt: 0, gallopStrideM: 1,
      pose: 'graze', tier: 0, seen: false, movedM: 0, passedSec: 0, speed: 0, stillSec: 60 + seed * 7,
    };
    entries.push(e);
    if (model) dress(e, model);
    return {
      group,
      move: (distanceM, dt, frightened = false) => {
        e.movedM += distanceM;
        e.passedSec += dt;
        if (dt > 0) e.speed += (distanceM / dt - e.speed) * Math.min(1, dt * 12);
        e.stillSec = frightened || e.speed > SHEEP_STILL_BELOW_MPS ? 0 : e.stillSec + dt;
      },
    };
  };

  const poseModel = (e: Entry, fig: SkinnedFigure) => {
    if (e.pose === 'walk') fig.walk(e.movedM);
    else fig.play(e.pose, e.pose === 'graze' ? 0.9 : 0.25);
    if (e.pose === 'gallop' && e.gallop) {
      // Like the walk, the gallop is moved on by distance and not by the clock.
      e.gallop.timeScale = 0;
      const strides = Math.min(walkClipAdvance(e.movedM, e.gallopStrideM, 1, e.look.scale), GALLOPS.sheep.maxHz * e.passedSec);
      e.gallopAt = (e.gallopAt + strides) % 1;
      e.gallop.time = e.gallopAt;
    }
    fig.update(e.passedSec);
  };

  /** The hand-built sheep: straight legs swinging in pairs, as before the model. */
  const poseStandIn = (e: Entry) => {
    const { legPivots: legs, kneePivots: knees, headPivot, tailPivot } = e.standIn;
    const g = PIVOT_GAITS.sheep;
    const phase = pivotGaitPhase(e, e.movedM, e.passedSec, g, e.look.scale, e.seed);
    const moving = e.pose === 'walk' || e.pose === 'gallop';
    const swing = moving ? Math.sin(phase) * g.amp : 0;
    legs.forEach((leg, i) => (leg.rotation.x = i < 2 ? swing : -swing));
    knees.forEach((knee, i) => (knee.rotation.x = Math.max(0, i < 2 ? -swing : swing) * 0.45));
    headPivot.rotation.x = e.pose === 'graze' ? 0.55 : moving ? -0.14 + Math.sin(phase) * 0.12 : 0;
    tailPivot.rotation.x = moving ? Math.sin(phase * 1.3) * 0.28 : 0;
    e.body.position.y = e.pose === 'gallop' ? Math.abs(Math.sin(phase)) * 0.11 : 0;
  };

  const frustum = new THREE.Frustum();
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const sphere = new THREE.Sphere();
  const inView = (e: Entry) => {
    e.group.updateWorldMatrix(true, false);
    return frustum.intersectsSphere(sphere.copy(REACH).applyMatrix4(e.group.matrixWorld));
  };
  const present: DrawFollower = (camera, zoom, full, picked) => {
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const e of entries) {
      const wasSeen = e.seen;
      // Not the Race's ewe before the Race.
      e.seen = e.group.visible && inView(e);
      // Each skeleton has a small texture on the graphics card; three.js makes it again when the sheep is next drawn.
      if (wasSeen && !e.seen) e.mesh?.skeleton.dispose();
      if (!e.group.visible) continue;
      const distance = at.setFromMatrixPosition(e.group.matrixWorld).distanceTo(camera.getWorldPosition(sphere.center)) * zoom;
      const tiers = DRAW_RULES.skinnedTiers;
      let tier = 0;
      for (let i = 1; i < tiers.length; i++) {
        if (distance >= tiers[i].fromM * (e.tier >= i ? 1 - DRAW_RULES.hysteresis : 1 + DRAW_RULES.hysteresis)) tier = i;
      }
      if (full || (e.mesh && picked?.(e.mesh))) tier = -1;
      if (e.mesh && model && tier !== e.tier) e.mesh.geometry = shapeAt(model, tier);
      if (e.horns) e.horns.visible = showsHorns(tier);
      e.tier = tier;
      // Animated only on screen, and less often where a frame's difference cannot be seen. Its shadow, when the sheep
      // itself is just out of view, keeps the last pose.
      if (!e.seen || e.passedSec < tiers[Math.max(0, tier)].poseEverySec) continue;
      e.pose = sheepPose(e.speed, e.stillSec, e.seed, e.pose, !e.racing);
      if (e.figure) poseModel(e, e.figure);
      else poseStandIn(e);
      e.movedM = 0;
      e.passedSec = 0;
    }
  };

  return {
    add,
    present,
    report: () =>
      entries.map((e) => ({
        model: !!e.figure, pose: e.pose, tier: e.tier, seen: e.seen, triangles: e.mesh ? e.mesh.geometry.index!.count / 3 : 0,
      })),
    dispose: () => {
      disposed = true;
      entries.forEach((e) => {
        e.figure?.mixer.stopAllAction();
        e.mesh?.skeleton.dispose();
      });
      owned.forEach((o) => o.dispose());
      entries.length = 0;
    },
  };
}
