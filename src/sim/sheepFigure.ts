/**
 * What a paddock sheep looks like on screen (C-145). The traffic moves `group` over the ground and tells the figure how
 * far it went; everything else here is presentation, done once per drawn frame and only for sheep the camera sees.
 *
 *   passenger-sheep-1914.glb -> withoutRosette() -> softenSkin() -> simplifySteps() -> one shared set of shapes, near to far
 *   then per sheep: skeleton, size, mirror, fleece, horns, race cloth
 *
 * Gaits advance by distance, so planted hooves stay put: the model's own walk, and a gallop computed here from the
 * table GALLOP on the model's skeleton. Until the GLB has loaded, or if it cannot, the hand-built sheep stands in.
 */
import * as THREE from 'three';
import { loadModel, type LoadedModel } from './assetModels';
import type { ArticulatedAnimalRig } from './characterModels';
import { PIVOT_GAITS, pivotGaitPhase, walkClipAdvance } from './gait';
import { DRAW_RULES, type DrawFollower } from './render/drawBudget';
import { simplifySteps } from './render/meshSimplify';
import { finishInSlices, type Steps } from './render/slices';
import { sheepPose, SHEEP_STILL_BELOW_MPS, type SheepLook, type SheepPose } from './sheepFlock';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';

export interface SheepFigure {
  /** On the ground under the sheep; the traffic sets its x, y, z and yaw. */
  group: THREE.Group;
  /** Tell the figure what the sheep did in this step of the simulation. A frightened sheep that cannot run on stands watching. */
  move: (distanceM: number, dt: number, frightened?: boolean) => void;
}

/** The Race's ewe: a cloth and number plate over the model, the same as boxes on the stand-in, and no grazing. */
export interface RaceDress {
  clothMaterial: THREE.Material;
  plateMaterial: THREE.Material;
  dressStandIn: (standIn: THREE.Group) => void;
}

export interface SheepFigures {
  add: (look: SheepLook, seed: number, race?: RaceDress) => SheepFigure;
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

/** The race cloth, standing: from z0 to z1 along the back and `angle` down each side of the line through the body at y. */
const CLOTH = { z0: -0.13, z1: 0.1, y: 0.49, angle: 1.95, liftM: 0.012, along: 8, around: 26 };
/** The number plate on each side, in cells of the cloth: from the middle of the back outwards, and along it. */
const PLATE = { fromMid: 4, toMid: 11, fromAlong: 2, toAlong: 6 };

/**
 * A cloth laid over the back, moving with the body: a net of points found by looking outwards from inside the body,
 * smoothed over the folds of the fleece and lifted off it. The same net gives the cloth and, on each side, the plate.
 */
export function raceCloth(body: THREE.BufferGeometry): { cloth: THREE.BufferGeometry; plate: THREE.BufferGeometry } {
  const { z0, z1, y, angle, liftM, along, around } = CLOTH;
  const pos = body.getAttribute('position');
  const index = body.index!;
  const near: THREE.Triangle[] = [];
  const corners = new Set<number>();
  for (let i = 0; i < index.count; i += 3) {
    const f = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const zs = f.map((v) => pos.getZ(v));
    if (Math.max(...zs) < z0 || Math.min(...zs) > z1) continue;
    near.push(new THREE.Triangle(...(f.map((v) => new THREE.Vector3().fromBufferAttribute(pos, v)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3])));
    f.forEach((v) => corners.add(v));
  }
  const cols = around + 1;
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  let out: number[] = [];
  const turn = (c: number) => ((c / around) * 2 - 1) * angle;
  for (let a = 0; a <= along; a++) {
    for (let c = 0; c < cols; c++) {
      ray.origin.set(0, y, THREE.MathUtils.lerp(z0, z1, a / along));
      ray.direction.set(Math.sin(turn(c)), Math.cos(turn(c)), 0);
      let far = 0;
      for (const t of near) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) far = Math.max(far, hit.distanceTo(ray.origin));
      out.push(far);
    }
  }
  const around3 = (list: number[], pick: (near: number[]) => number) =>
    list.map((_, i) => {
      const a = Math.floor(i / cols);
      const c = i % cols;
      const seen: number[] = [];
      for (let da = -1; da <= 1; da++) for (let dc = -1; dc <= 1; dc++) {
        if (a + da >= 0 && a + da <= along && c + dc >= 0 && c + dc < cols) seen.push(list[(a + da) * cols + c + dc]);
      }
      return pick(seen);
    });
  const mean = (l: number[]) => l.reduce((p, q) => p + q, 0) / l.length;
  // It lies on the ridges of the fleece, not in its folds.
  out = around3(around3(around3(out, (l) => Math.max(...l)), mean), mean);
  const positions: number[] = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const v = new THREE.Vector3();
  const other = new THREE.Vector3();
  out.forEach((far, i) => {
    const c = i % cols;
    v.set(Math.sin(turn(c)) * (far + liftM), y + Math.cos(turn(c)) * (far + liftM), THREE.MathUtils.lerp(z0, z1, Math.floor(i / cols) / along));
    positions.push(v.x, v.y, v.z);
    let best = -1;
    let bestM = Infinity;
    for (const k of corners) {
      const d = other.fromBufferAttribute(pos, k).distanceToSquared(v);
      if (d < bestM) [best, bestM] = [k, d];
    }
    for (let k = 0; k < 4; k++) {
      joints.push(body.getAttribute('skinIndex').getComponent(best, k));
      weights.push(body.getAttribute('skinWeight').getComponent(best, k));
    }
  });
  const net = (lift: number, wanted: (a: number, fromMid: number) => boolean) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    const faces: number[] = [];
    for (let a = 0; a < along; a++) for (let c = 0; c < around; c++) {
      if (!wanted(a, c < around / 2 ? around / 2 - 1 - c : c - around / 2)) continue;
      const i = a * cols + c;
      faces.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
    }
    geo.setIndex(faces);
    geo.computeVertexNormals();
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    if (lift) for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * lift, p.getY(i) + n.getY(i) * lift, p.getZ(i) + n.getZ(i) * lift);
    return geo;
  };
  return {
    cloth: net(0, () => true),
    plate: net(0.006, (a, m) => a >= PLATE.fromAlong && a < PLATE.toAlong && m >= PLATE.fromMid && m < PLATE.toMid),
  };
}

// ---------------------------------------------------------------------------
// The gallop
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2;

/**
 * Turns about the sheep's own left-right axis, radians; + takes a hanging leg back. Each leg lands at `lands` (share of
 * the stride), sweeps back evenly for `onGround` of the stride while it bears weight, then folds and comes forward. The
 * hind legs land as a pair, then the fore legs, and between them the sheep is off the ground.
 */
const GALLOP = {
  legs: [
    { bone: 'hind_L', lands: 0, hind: true },
    { bone: 'hind_R', lands: 0.07, hind: true },
    { bone: 'front_L', lands: 0.42, hind: false },
    { bone: 'front_R', lands: 0.5, hind: false },
  ],
  onGround: 0.31,
  swing: 0.6,
  /** Joint turns when a leg is folded most, coming forward, and when it gives most, under load. */
  hind: { fold: { upper: -0.3, lower: 0.95, cannon: -0.75, pastern: 0.6 }, give: { upper: -0.16, lower: 0.32, cannon: -0.16, pastern: 0 } },
  fore: { fold: { upper: -0.25, lower: -0.35, cannon: 1.35, pastern: 0.5 }, give: { upper: 0, lower: -0.13, cannon: 0.13, pastern: 0 } },
  /** The back rocks: rump high over the fore legs, chest high over the hind legs. */
  body: {
    hips: (t: number) => -0.07 * Math.cos((t - 0.22) * TAU),
    chest: (t: number) => 0.03 * Math.cos((t - 0.22) * TAU),
    neck1: (t: number) => 0.06 + 0.08 * Math.cos((t - 0.2) * TAU),
    head: (t: number) => -0.08 - 0.04 * Math.cos((t - 0.2) * TAU),
  } as Record<string, (t: number) => number>,
  leapM: 0.05,
  /** Ground covered per stride with the bearing hooves still: how far back they sweep per stride (tested). */
  strideM: 1.53,
  /** Strides a second a sheep can manage; the Race runs faster than that. */
  maxHz: 4.2,
  keys: 32,
} as const;

/** Joint turns of one leg, `p` of a stride after it landed. */
function gallopLeg(p: number, hind: boolean): Record<'upper' | 'lower' | 'cannon' | 'pastern', number> {
  const { onGround, swing } = GALLOP;
  const { fold, give } = hind ? GALLOP.hind : GALLOP.fore;
  const bearing = p < onGround;
  const u = bearing ? p / onGround : (p - onGround) / (1 - onGround);
  const angle = bearing ? swing * (2 * u - 1) : swing * Math.cos(Math.PI * u);
  const bend = bearing ? give : fold;
  const much = Math.sin(Math.PI * u);
  return { upper: angle + bend.upper * much, lower: bend.lower * much, cannon: bend.cannon * much, pastern: bend.pastern * much };
}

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
  const hooves = GALLOP.legs.flatMap((l) => bones.get(`${l.bone}_pastern`)?.bone ?? []);
  const heightOf = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)).y;
  const restHeights = hooves.map(heightOf);
  const times: number[] = [];
  /** How far the body must rise for its lowest hoof to stand on the ground, and whether any hoof bears weight. */
  const needs: number[] = [];
  const bears: boolean[] = [];
  const x = new THREE.Vector3(1, 0, 0);
  const turned = new Set<string>();
  const turn = (name: string, angle: number) => {
    const b = bones.get(name)!;
    // A turn in the model's frame, in the bone's own frame: inverse(rest) x turn x rest, after the rest pose.
    const q = new THREE.Quaternion().setFromAxisAngle(x, angle);
    b.bone.quaternion.copy(b.restLocal).multiply(b.restWorld.clone().invert().multiply(q).multiply(b.restWorld));
    turned.add(name);
  };
  const missing = GALLOP.legs.flatMap((l) => ['upper', 'lower', 'cannon', 'pastern'].map((j) => `${l.bone}_${j}`)).concat(Object.keys(GALLOP.body)).filter((n) => !bones.has(n));
  // Checked before the shared model is posed, so that a failure leaves it at rest.
  if (missing.length) throw new Error(`gallopClip: the model has no bone ${missing.join(', ')}`);
  for (let k = 0; k <= GALLOP.keys; k++) {
    const t = k / GALLOP.keys;
    times.push(t);
    let bearing = false;
    for (const leg of GALLOP.legs) {
      const p = (t - leg.lands + 1) % 1;
      bearing ||= p < GALLOP.onGround;
      for (const [joint, angle] of Object.entries(gallopLeg(p, leg.hind))) turn(`${leg.bone}_${joint}`, angle);
    }
    for (const [name, angle] of Object.entries(GALLOP.body)) turn(name, angle(t));
    for (const name of turned) bones.get(name)!.track.push(...bones.get(name)!.bone.quaternion.toArray());
    scene.updateMatrixWorld(true);
    needs.push(-Math.min(...hooves.map((h, i) => heightOf(h) - restHeights[i])));
    bears.push(bearing);
  }
  // Off the ground the body flies in an arc from where the last hooves left it to where the next ones take it.
  const lifts = needs.map((need, k) => {
    if (bears[k]) return need;
    let a = k;
    let b = k;
    while (!bears[(a + GALLOP.keys) % GALLOP.keys]) a--;
    while (!bears[b % GALLOP.keys]) b++;
    const u = (k - a) / (b - a);
    const from = needs[(a + GALLOP.keys) % GALLOP.keys];
    return Math.max(need, from + (needs[b % GALLOP.keys] - from) * u + GALLOP.leapM * Math.sin(Math.PI * u));
  });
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
  race: ReturnType<typeof raceCloth>;
  gallop: THREE.AnimationClip;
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
  const gallop = gallopClip(loaded.scene);
  yield;
  const race = raceCloth(shapes[0]);
  const horns = ramHorns();
  const head = skin.skeleton.bones.findIndex((b) => b.name === 'head');
  // The horns hang on the head bone, so they are kept in its frame.
  horns.applyMatrix4(new THREE.Matrix4().multiplyMatrices(skin.skeleton.boneInverses[head], skin.bindMatrix));
  const hornMaterial = new THREE.MeshStandardMaterial({ color: 0x8f8062, roughness: 0.75 });
  return { gltf: { scene: loaded.scene, animations: [...loaded.animations, gallop] }, shapes, full, horns, hornMaterial, race, gallop };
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
  race: RaceDress | null;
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
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) e.mesh = o as THREE.SkinnedMesh;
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
    if (e.race) {
      for (const [shape, material] of [[m.race.cloth, e.race.clothMaterial], [m.race.plate, e.race.plateMaterial]] as const) {
        const over = new THREE.SkinnedMesh(shape, material);
        over.bind(mesh.skeleton, mesh.bindMatrix);
        over.boundingSphere = REACH.clone();
        over.castShadow = shape === m.race.cloth;
        mesh.parent!.add(over);
      }
    }
    // Out of step from the start.
    e.figure.mixer.setTime((e.seed * 1.37) % 4);
    e.gallop = e.figure.mixer.clipAction(m.gallop);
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
        owned.push(m.horns, m.hornMaterial, m.full, m.race.cloth, m.race.plate, ...m.shapes);
        model = m;
        await finishInSlices(dressAll(m));
      } catch (error) {
        console.error('The paddock sheep keep their stand-ins: the model could not be prepared.', error);
      }
    },
    () => undefined // Not fetched: the stand-ins stay.
  );

  const add: SheepFigures['add'] = (look, seed, race) => {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const standIn = buildStandIn(look.ram);
    standIn.group.scale.multiplyScalar(look.scale);
    race?.dressStandIn(standIn.group);
    body.add(standIn.group);
    group.add(body);
    const e: Entry = {
      look, seed, group, body, standIn, race: race ?? null, figure: null, mesh: null, horns: null, gallop: null, gallopAt: 0,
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
  const inView = (e: Entry) => {
    e.group.updateWorldMatrix(true, false);
    return frustum.intersectsSphere(sphere.copy(REACH).applyMatrix4(e.group.matrixWorld));
  };
  const present: DrawFollower = (camera, zoom, full) => {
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
      if (full) tier = -1;
      if (e.mesh && model && tier !== e.tier) e.mesh.geometry = shapeAt(model, tier);
      if (e.horns) e.horns.visible = showsHorns(tier);
      e.tier = tier;
      // Animated only on screen, and less often where a frame's difference cannot be seen. Its shadow, when the sheep
      // itself is just out of view, keeps the last pose.
      if (!e.seen || e.passedSec < tiers[Math.max(0, tier)].poseEverySec) continue;
      e.pose = sheepPose(e.speed, e.stillSec, e.seed, e.pose, !e.race);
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
