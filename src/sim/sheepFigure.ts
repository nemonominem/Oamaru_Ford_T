/**
 * What a paddock sheep looks like on screen (C-145). The traffic moves `group` over the ground and tells the figure how
 * far it went; everything else here is presentation, done once per drawn frame and only for sheep the camera sees.
 *
 *   passenger-sheep-1914.glb -> withoutRosette() -> simplifyMesh() -> one shared set of shapes, lighter with distance
 *                                                                  -> per sheep: skeleton, size, mirror, fleece, horns
 *
 * Gaits advance by distance, so planted hooves stay put: the model's own walk, and a gallop computed here from the
 * table GALLOP on the model's skeleton. Until the GLB has loaded, or if it cannot, the hand-built sheep stands in.
 */
import * as THREE from 'three';
import { loadModel, type LoadedModel } from './assetModels';
import type { ArticulatedAnimalRig } from './characterModels';
import { PIVOT_GAITS, pivotGaitPhase, walkClipAdvance } from './gait';
import { DRAW_RULES, type DrawFollower } from './render/drawBudget';
import { simplifyMesh } from './render/meshSimplify';
import { sheepPose, SHEEP_STILL_BELOW_MPS, type SheepLook, type SheepPose } from './sheepFlock';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';

export interface SheepFigure {
  /** On the ground under the sheep; the traffic sets its x, y, z and yaw. */
  group: THREE.Group;
  /** Tell the figure what the sheep did in this step of the simulation. */
  move: (distanceM: number, dt: number) => void;
}

export interface SheepFigures {
  add: (look: SheepLook, seed: number, opts?: { clothMaterial?: THREE.Material; plateMaterial?: THREE.Material }) => SheepFigure;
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

function withIndex(source: THREE.BufferGeometry, index: ArrayLike<number>): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  for (const name of Object.keys(source.attributes)) geo.setAttribute(name, source.attributes[name]);
  geo.setIndex(new THREE.BufferAttribute(Uint16Array.from(index), 1));
  return geo;
}

/** The model's head, standing: a point between the horns and the way it is turned. Measured on passenger-sheep-1914. */
const HEAD = { x: 0.047, y: 0.822, z: 0.545, yaw: 0.42 };
/** A merino ram's horn: from beside the poll back, down and round the ear. Metres and radians in the head's frame. */
const HORN = { fromAngle: 1.0, turns: 1.3, radius: [0.088, 0.04], out: [0.058, 0.15], thick: [0.03, 0.005], centreY: -0.055, centreZ: -0.05, rings: 22, sides: 7 };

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
    return new THREE.Vector3(lerp(HORN.out, t ** 0.8), HORN.centreY + r * Math.sin(a), HORN.centreZ + r * Math.cos(a));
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

/**
 * A cloth over the back, cut from the fleece itself so that it moves with the body: the faces between z0 and z1 above y0,
 * smoothed, trimmed straight at those lines and lifted `liftM` off the wool.
 */
export function backCloth(source: THREE.BufferGeometry, z0: number, z1: number, y0: number, liftM: number): THREE.BufferGeometry {
  const pos = source.getAttribute('position');
  const index = source.index!;
  const inside = (i: number) => pos.getZ(i) > z0 && pos.getZ(i) < z1 && pos.getY(i) > y0;
  const used = new Map<number, number>();
  const faces: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const f = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!f.some(inside)) continue;
    for (const v of f) {
      if (!used.has(v)) used.set(v, used.size);
      faces.push(used.get(v)!);
    }
  }
  const from = [...used.keys()];
  const p = from.map((v) => new THREE.Vector3().fromBufferAttribute(pos, v));
  const near = p.map(() => new Set<number>());
  for (let i = 0; i < faces.length; i += 3) {
    for (let k = 0; k < 3; k++) near[faces[i + k]].add(faces[i + ((k + 1) % 3)]).add(faces[i + ((k + 2) % 3)]);
  }
  const trim = (v: THREE.Vector3) => v.set(v.x, Math.max(y0, v.y), THREE.MathUtils.clamp(v.z, z0, z1));
  p.forEach(trim);
  for (let round = 0; round < 6; round++) {
    const next = p.map((_, i) => {
      const s = new THREE.Vector3();
      near[i].forEach((n) => s.add(p[n]));
      return s.divideScalar(near[i].size);
    });
    // Smooth across the body only, so the trimmed edges stay where they are.
    next.forEach((s, i) => (inside(from[i]) ? p[i].lerp(s, 0.6) : p[i].setX(THREE.MathUtils.lerp(p[i].x, s.x, 0.6))));
    p.forEach(trim);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap((v) => [v.x, v.y, v.z]), 3));
  for (const name of ['skinIndex', 'skinWeight']) {
    const a = source.getAttribute(name);
    const out = new Float32Array(from.length * 4);
    from.forEach((v, i) => { for (let k = 0; k < 4; k++) out[i * 4 + k] = a.getComponent(v, k); });
    geo.setAttribute(name, name === 'skinIndex' ? new THREE.Uint16BufferAttribute(out, 4) : new THREE.Float32BufferAttribute(out, 4));
  }
  geo.setIndex(faces);
  geo.computeVertexNormals();
  const nor = geo.getAttribute('normal');
  const lifted = geo.getAttribute('position');
  for (let i = 0; i < p.length; i++) {
    lifted.setXYZ(i, p[i].x + nor.getX(i) * liftM, p[i].y + nor.getY(i) * liftM, p[i].z + nor.getZ(i) * liftM);
  }
  return geo;
}

// ---------------------------------------------------------------------------
// The gallop
// ---------------------------------------------------------------------------

const wave = (t: number) => Math.sin(t * Math.PI * 2);

/**
 * Turns about the sheep's own left-right axis, radians, at a point of the stride (0 to 1); + takes a hanging leg back.
 * The two fore legs land nearly together, then the two hind legs, and each folds as it comes forward.
 */
const GALLOP = {
  legs: [
    { bone: 'front_L', at: 0, swing: 0.62, rest: 0.02, fold: { upper: -0.25, lower: -0.35, cannon: 1.35, pastern: 0.5 } },
    { bone: 'front_R', at: 0.09, swing: 0.62, rest: 0.02, fold: { upper: -0.25, lower: -0.35, cannon: 1.35, pastern: 0.5 } },
    { bone: 'hind_L', at: 0.52, swing: 0.6, rest: 0.05, fold: { upper: -0.35, lower: 0.95, cannon: -0.75, pastern: 0.6 } },
    { bone: 'hind_R', at: 0.6, swing: 0.6, rest: 0.05, fold: { upper: -0.35, lower: 0.95, cannon: -0.75, pastern: 0.6 } },
  ],
  body: {
    hips: (t: number) => 0.075 * wave(t + 0.02),
    chest: (t: number) => -0.05 * wave(t + 0.02),
    neck1: (t: number) => 0.1 - 0.1 * wave(t + 0.05),
    head: (t: number) => -0.1 + 0.05 * wave(t),
  } as Record<string, (t: number) => number>,
  /** Height of the leap, stretched out between the hind legs' push and the fore legs' landing. */
  leapM: 0.05,
  leapAt: 0.65,
  /**
   * Ground covered per stride with no hoof sliding: the hooves pass under the body at swing x 2 pi x leg length per stride.
   */
  strideM: 1.63,
  /** Strides a second a sheep can manage; the Race runs faster than that. */
  maxHz: 4.2,
  keys: 16,
} as const;

/** The gallop as a clip of one second a stride, for this model's skeleton at rest. */
export function gallopClip(scene: THREE.Object3D): THREE.AnimationClip {
  scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert();
  const bones = new Map<string, { bone: THREE.Object3D; restWorld: THREE.Quaternion; restLocal: THREE.Quaternion; track: number[] }>();
  scene.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    const restWorld = new THREE.Quaternion();
    new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld).decompose(new THREE.Vector3(), restWorld, new THREE.Vector3());
    bones.set(o.name, { bone: o, restWorld, restLocal: o.quaternion.clone(), track: [] });
  });
  const root = bones.get('root');
  if (!root) throw new Error('gallopClip: the model has no root bone');
  const hooves = GALLOP.legs.map((l) => bones.get(`${l.bone}_pastern`)!.bone);
  const heightOf = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)).y;
  const restHeights = hooves.map(heightOf);
  const times: number[] = [];
  const lifts: number[] = [];
  const x = new THREE.Vector3(1, 0, 0);
  const turned = new Set<string>();
  const turn = (name: string, angle: number) => {
    const b = bones.get(name);
    if (!b) throw new Error(`gallopClip: the model has no bone ${name}`);
    // A turn in the model's frame, in the bone's own frame: inverse(rest) x turn x rest, after the rest pose.
    const q = new THREE.Quaternion().setFromAxisAngle(x, angle);
    b.bone.quaternion.copy(b.restLocal).multiply(b.restWorld.clone().invert().multiply(q).multiply(b.restWorld));
    turned.add(name);
  };
  for (let k = 0; k <= GALLOP.keys; k++) {
    const t = k / GALLOP.keys;
    times.push(t);
    for (const leg of GALLOP.legs) {
      const at = t + leg.at;
      const fold = Math.max(0, -Math.cos(at * Math.PI * 2));
      turn(`${leg.bone}_upper`, leg.rest + leg.swing * wave(at) + leg.fold.upper * fold);
      turn(`${leg.bone}_lower`, leg.fold.lower * fold);
      turn(`${leg.bone}_cannon`, leg.fold.cannon * fold);
      turn(`${leg.bone}_pastern`, leg.fold.pastern * fold);
    }
    for (const [name, angle] of Object.entries(GALLOP.body)) turn(name, angle(t));
    for (const name of turned) bones.get(name)!.track.push(...bones.get(name)!.bone.quaternion.toArray());
    // The lowest hoof stays on the ground, but for the leap.
    scene.updateMatrixWorld(true);
    const lowest = Math.min(...hooves.map((h, i) => heightOf(h) - restHeights[i]));
    lifts.push(-lowest + GALLOP.leapM * Math.max(0, Math.cos((t - GALLOP.leapAt) * Math.PI * 2)));
  }
  for (const name of turned) bones.get(name)!.bone.quaternion.copy(bones.get(name)!.restLocal);
  scene.updateMatrixWorld(true);
  const tracks: THREE.KeyframeTrack[] = [...turned].map(
    (name) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, bones.get(name)!.track)
  );
  const toParent = new THREE.Matrix4().multiplyMatrices(inv, root.bone.parent!.matrixWorld).invert();
  const up = new THREE.Vector3(0, 1, 0).transformDirection(toParent);
  tracks.push(new THREE.VectorKeyframeTrack('root.position', times, lifts.flatMap((h) => root.bone.position.clone().addScaledVector(up, h).toArray())));
  return new THREE.AnimationClip('gallop', 1, tracks);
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
  gallop: THREE.AnimationClip;
}

export function prepareSheepModel(loaded: LoadedModel): SheepModel {
  let body: THREE.SkinnedMesh | null = null;
  loaded.scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh;
  });
  if (!body) throw new Error('passenger-sheep-1914 has no skinned mesh');
  const skin = body as THREE.SkinnedMesh;
  const { geometry: full } = withoutRosette(skin.geometry);
  const shapes = simplifyMesh(
    { positions: full.getAttribute('position').array, index: full.index!.array, colours: full.getAttribute('color').array },
    DRAW_RULES.skinnedTiers.map((t) => t.errorM)
  ).map((index) => withIndex(full, index));
  const gallop = gallopClip(loaded.scene);
  const horns = ramHorns();
  const head = skin.skeleton.bones.findIndex((b) => b.name === 'head');
  // The horns hang on the head bone, so they are kept in its frame.
  horns.applyMatrix4(new THREE.Matrix4().multiplyMatrices(skin.skeleton.boneInverses[head], skin.bindMatrix));
  const hornMaterial = new THREE.MeshStandardMaterial({ color: 0xa8956c, roughness: 0.7 });
  return { gltf: { scene: loaded.scene, animations: [...loaded.animations, gallop] }, shapes, full, horns, hornMaterial, gallop };
}

interface Entry {
  look: SheepLook;
  seed: number;
  group: THREE.Group;
  /** Holds the stand-in, then the model. */
  body: THREE.Group;
  standIn: ArticulatedAnimalRig;
  cloths: { material: THREE.Material; plate: boolean }[];
  figure: SkinnedFigure | null;
  mesh: THREE.SkinnedMesh | null;
  horns: THREE.Mesh | null;
  gallop: THREE.AnimationAction | null;
  gallopAt: number;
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

export function createSheepFigures(
  buildStandIn: (ram: boolean) => ArticulatedAnimalRig,
  load: () => Promise<LoadedModel> = () => loadModel('passenger-sheep-1914')
): SheepFigures {
  const entries: Entry[] = [];
  const owned: { dispose: () => void }[] = [];
  let model: SheepModel | null = null;
  let disposed = false;
  let cloth: { cloth: THREE.BufferGeometry; plate: THREE.BufferGeometry } | null = null;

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
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) e.mesh = o as THREE.SkinnedMesh;
    });
    const mesh = e.mesh!;
    const fleece = (mesh.material as THREE.MeshStandardMaterial).clone();
    fleece.color.setRGB(look.fleece[0], look.fleece[1], look.fleece[2], THREE.LinearSRGBColorSpace);
    fleece.roughness = 0.95;
    owned.push(fleece);
    mesh.material = fleece;
    mesh.geometry = m.shapes[0];
    mesh.boundingSphere = REACH.clone();
    if (look.ram) {
      e.horns = new THREE.Mesh(m.horns, m.hornMaterial);
      e.horns.castShadow = true;
      e.horns.receiveShadow = true;
      mesh.skeleton.getBoneByName('head')!.add(e.horns);
    }
    for (const c of e.cloths) {
      cloth ??= { cloth: backCloth(m.full, -0.13, 0.1, 0.36, 0.022), plate: backCloth(m.full, -0.085, 0.055, 0.46, 0.03) };
      const over = new THREE.SkinnedMesh(c.plate ? cloth.plate : cloth.cloth, c.material);
      over.bind(mesh.skeleton, mesh.bindMatrix);
      over.boundingSphere = REACH.clone();
      over.castShadow = !c.plate;
      mesh.parent!.add(over);
    }
    // Out of step from the start.
    e.figure.mixer.setTime((e.seed * 1.37) % 4);
    e.gallop = e.figure.mixer.clipAction(m.gallop);
    e.gallopAt = (e.seed * 0.37) % 1;
    e.pose = 'graze';
  };

  load().then(
    (loaded) => {
      if (disposed) return;
      model = prepareSheepModel(loaded);
      owned.push(model.horns, model.hornMaterial, model.full, ...model.shapes);
      entries.forEach((e) => dress(e, model!));
    },
    () => undefined // The stand-ins stay.
  );

  const add: SheepFigures['add'] = (look, seed, opts = {}) => {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const standIn = buildStandIn(look.ram);
    standIn.group.scale.multiplyScalar(look.scale);
    body.add(standIn.group);
    group.add(body);
    const cloths: Entry['cloths'] = [];
    if (opts.clothMaterial) cloths.push({ material: opts.clothMaterial, plate: false });
    if (opts.plateMaterial) cloths.push({ material: opts.plateMaterial, plate: true });
    const e: Entry = {
      look, seed, group, body, standIn, cloths, figure: null, mesh: null, horns: null, gallop: null, gallopAt: 0,
      pose: 'graze', tier: 0, seen: false, movedM: 0, passedSec: 0, speed: 0, stillSec: 60 + seed * 7,
    };
    entries.push(e);
    if (model) dress(e, model);
    return {
      group,
      move: (distanceM, dt) => {
        e.movedM += distanceM;
        e.passedSec += dt;
        if (dt > 0) e.speed += (distanceM / dt - e.speed) * Math.min(1, dt * 12);
        e.stillSec = e.speed > SHEEP_STILL_BELOW_MPS ? 0 : e.stillSec + dt;
      },
    };
  };

  const poseModel = (e: Entry, fig: SkinnedFigure) => {
    if (e.pose === 'walk') fig.walk(e.movedM);
    else fig.play(e.pose, e.pose === 'graze' ? 0.9 : 0.25);
    if (e.pose === 'gallop' && e.gallop) {
      // Like the walk, the gallop is moved on by distance and not by the clock.
      e.gallop.timeScale = 0;
      const strides = Math.min(walkClipAdvance(e.movedM, GALLOP.strideM, 1, e.look.scale), GALLOP.maxHz * e.passedSec);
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
  const present: DrawFollower = (camera, zoom, full) => {
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const e of entries) {
      e.seen = false;
      if (!e.group.visible) continue; // The Race's ewe before the Race.
      e.group.updateWorldMatrix(true, false);
      sphere.copy(REACH).applyMatrix4(e.group.matrixWorld);
      e.seen = frustum.intersectsSphere(sphere);
      const distance = at.setFromMatrixPosition(e.group.matrixWorld).distanceTo(camera.getWorldPosition(sphere.center)) * zoom;
      const tiers = DRAW_RULES.skinnedTiers;
      let tier = 0;
      for (let i = 1; i < tiers.length; i++) {
        if (distance >= tiers[i].fromM * (e.tier >= i ? 1 - DRAW_RULES.hysteresis : 1 + DRAW_RULES.hysteresis)) tier = i;
      }
      if (full) tier = -1;
      if (e.mesh && model && tier !== e.tier) e.mesh.geometry = tier < 0 ? model.full : model.shapes[tier];
      if (e.horns) e.horns.visible = tier < tiers.length - 1;
      e.tier = tier;
      // Animated only on screen, and less often where a frame's difference cannot be seen. Its shadow, when the sheep
      // itself is just out of view, keeps the last pose.
      if (!e.seen || e.passedSec < tiers[Math.max(0, tier)].poseEverySec) continue;
      e.pose = sheepPose(e.speed, e.stillSec, e.seed, e.pose);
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
      cloth?.cloth.dispose();
      cloth?.plate.dispose();
      entries.length = 0;
    },
  };
}
