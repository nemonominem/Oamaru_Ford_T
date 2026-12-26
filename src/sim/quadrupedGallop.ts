import * as THREE from 'three';

/**
 * The gallop, made in code from a row of GALLOPS, of every four-legged model of tools/assets/builders/organic_quadruped.py: their skeletons
 * have the same bones. The sheep (sheepFigure.ts, C-145), dogs and cats (animalFigures.ts, U-083, C-175).
 * The race horse's is another thing: hooves planted one by one (horseGait.ts).
 */
const TAU = Math.PI * 2;

interface Bend {
  upper: number;
  lower: number;
  cannon: number;
  pastern: number;
}

/**
 * Turns about the animal's own left-right axis, radians; + takes a hanging leg back. Each leg lands at `lands` (share of
 * the stride), sweeps back evenly for `onGround` of the stride while it bears weight, then folds and comes forward. The
 * hind legs land as a pair, then the fore legs, and between them the animal is off the ground.
 */
export interface GallopRow {
  onGround: number;
  swing: number;
  /** Joint turns when a leg is folded most, coming forward, and when it gives most, under load. */
  hind: { fold: Bend; give: Bend };
  fore: { fold: Bend; give: Bend };
  /** The back rocks: rump high over the fore legs, chest high over the hind legs. Middle, swing to either side, and when it is furthest (share of the stride). */
  body: Record<'hips' | 'chest' | 'neck1' | 'head', readonly [number, number, number]>;
  /** Height of the leap for an animal `size` 1. */
  leapM: number;
  /** Height of the animal's back at the withers, `size` 1, m. */
  withersM: number;
  /** Strides a second it can manage; the Race runs faster than that. */
  maxHz: number;
}

const LEGS = [
  { bone: 'hind_L', lands: 0, hind: true },
  { bone: 'hind_R', lands: 0.07, hind: true },
  { bone: 'front_L', lands: 0.42, hind: false },
  { bone: 'front_R', lands: 0.5, hind: false },
] as const;
const KEYS = 32;

export const GALLOPS = {
  sheep: {
    onGround: 0.31,
    swing: 0.6,
    hind: { fold: { upper: -0.3, lower: 0.95, cannon: -0.75, pastern: 0.6 }, give: { upper: -0.16, lower: 0.32, cannon: -0.16, pastern: 0 } },
    fore: { fold: { upper: -0.25, lower: -0.35, cannon: 1.35, pastern: 0.5 }, give: { upper: 0, lower: -0.13, cannon: 0.13, pastern: 0 } },
    body: { hips: [0, -0.07, 0.22], chest: [0, 0.03, 0.22], neck1: [0.06, 0.08, 0.2], head: [-0.08, -0.04, 0.2] },
    leapM: 0.05,
    withersM: 0.66,
    maxHz: 4.2,
  },
  // A cat runs with its back: it folds and opens at every bound. Low to the ground, head forward and still.
  cat: {
    onGround: 0.27,
    swing: 0.72,
    hind: { fold: { upper: -0.35, lower: 0.95, cannon: -0.7, pastern: 0.5 }, give: { upper: -0.16, lower: 0.32, cannon: -0.16, pastern: 0 } },
    fore: { fold: { upper: -0.2, lower: -0.4, cannon: 1.1, pastern: 0.5 }, give: { upper: 0, lower: -0.13, cannon: 0.13, pastern: 0 } },
    body: { hips: [0, 0.16, 0], chest: [0, -0.24, 0], neck1: [0.12, 0.1, 0], head: [-0.12, -0.02, 0] },
    leapM: 0.03,
    withersM: 0.25,
    maxHz: 5,
  },
} satisfies Record<string, GallopRow>;
export type GallopId = keyof typeof GALLOPS;

/** Joint turns of one leg, `p` of a stride after it landed. */
function gallopLeg(row: GallopRow, p: number, hind: boolean): Record<'upper' | 'lower' | 'cannon' | 'pastern', number> {
  const { onGround, swing } = row;
  const { fold, give } = hind ? row.hind : row.fore;
  const bearing = p < onGround;
  const u = bearing ? p / onGround : (p - onGround) / (1 - onGround);
  const angle = bearing ? swing * (2 * u - 1) : swing * Math.cos(Math.PI * u);
  const bend = bearing ? give : fold;
  const much = Math.sin(Math.PI * u);
  return { upper: angle + bend.upper * much, lower: bend.lower * much, cannon: bend.cannon * much, pastern: bend.pastern * much };
}

export interface Gallop {
  /** One second a stride. */
  clip: THREE.AnimationClip;
  /** Ground covered per stride with the bearing feet still: how far back they sweep per stride. */
  strideM: number;
  /** Strides a second it can manage. */
  maxHz: number;
}

/** The gallop for this model's skeleton at rest. `size` is its height against the row's animal. */
export function makeGallop(scene: THREE.Object3D, row: GallopRow, size = 1): Gallop {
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
  if (!root) throw new Error('makeGallop: the model has no root bone');
  const hooves = LEGS.flatMap((l) => bones.get(`${l.bone}_pastern`)?.bone ?? []);
  const placeOf = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
  const heightOf = (o: THREE.Object3D) => placeOf(o).y;
  const restHeights = hooves.map(heightOf);
  const times: number[] = [];
  /** How far the body must rise for its lowest hoof to stand on the ground, and whether any hoof bears weight. */
  const needs: number[] = [];
  const bears: boolean[] = [];
  /** Per leg: where its foot was at the last key it bore weight, and all it swept back since. */
  const swept = LEGS.map(() => ({ z: NaN, back: 0, keys: 0 }));
  const x = new THREE.Vector3(1, 0, 0);
  const turned = new Set<string>();
  const turn = (name: string, angle: number) => {
    const b = bones.get(name)!;
    // A turn in the model's frame, in the bone's own frame: inverse(rest) x turn x rest, after the rest pose.
    const q = new THREE.Quaternion().setFromAxisAngle(x, angle);
    b.bone.quaternion.copy(b.restLocal).multiply(b.restWorld.clone().invert().multiply(q).multiply(b.restWorld));
    turned.add(name);
  };
  const missing = LEGS.flatMap((l) => ['upper', 'lower', 'cannon', 'pastern'].map((j) => `${l.bone}_${j}`)).concat(Object.keys(row.body)).filter((n) => !bones.has(n));
  // Checked before the shared model is posed, so that a failure leaves it at rest.
  if (missing.length) throw new Error(`makeGallop: the model has no bone ${missing.join(', ')}`);
  for (let k = 0; k <= KEYS; k++) {
    const t = k / KEYS;
    times.push(t);
    let bearing = false;
    for (const leg of LEGS) {
      const p = (t - leg.lands + 1) % 1;
      bearing ||= p < row.onGround;
      for (const [joint, angle] of Object.entries(gallopLeg(row, p, leg.hind))) turn(`${leg.bone}_${joint}`, angle);
    }
    for (const [name, angle] of Object.entries(row.body)) turn(name, angle[0] + angle[1] * Math.cos((t - angle[2]) * TAU));
    for (const name of turned) bones.get(name)!.track.push(...bones.get(name)!.bone.quaternion.toArray());
    scene.updateMatrixWorld(true);
    LEGS.forEach((leg, i) => {
      const s = swept[i];
      const down = (t - leg.lands + 1) % 1 < row.onGround;
      const z = placeOf(hooves[i]).z;
      if (down && !Number.isNaN(s.z)) {
        s.back += s.z - z;
        s.keys += 1;
      }
      s.z = down ? z : NaN;
    });
    needs.push(-Math.min(...hooves.map((h, i) => heightOf(h) - restHeights[i])));
    bears.push(bearing);
  }
  // Off the ground the body flies in an arc from where the last hooves left it to where the next ones take it.
  const lifts = needs.map((need, k) => {
    if (bears[k]) return need;
    let a = k;
    let b = k;
    while (!bears[(a + KEYS) % KEYS]) a--;
    while (!bears[b % KEYS]) b++;
    const u = (k - a) / (b - a);
    const from = needs[(a + KEYS) % KEYS];
    return Math.max(need, from + (needs[b % KEYS] - from) * u + row.leapM * size * Math.sin(Math.PI * u));
  });
  for (const name of turned) bones.get(name)!.bone.quaternion.copy(bones.get(name)!.restLocal);
  scene.updateMatrixWorld(true);
  const tracks: THREE.KeyframeTrack[] = [...turned].map(
    (name) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, bones.get(name)!.track)
  );
  const toParent = new THREE.Matrix4().multiplyMatrices(inv, root.bone.parent!.matrixWorld).invert();
  const up = new THREE.Vector3(0, 1, 0).transformDirection(toParent);
  tracks.push(new THREE.VectorKeyframeTrack('root.position', times, lifts.flatMap((h) => root.bone.position.clone().addScaledVector(up, h).toArray())));
  const sum = (of: (s: (typeof swept)[number]) => number) => swept.reduce((n, s) => n + of(s), 0);
  return { clip: new THREE.AnimationClip('gallop', 1, tracks), strideM: (sum((s) => s.back) / sum((s) => s.keys)) * KEYS, maxHz: row.maxHz };
}
