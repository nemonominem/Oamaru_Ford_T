
import * as THREE from 'three';

// A gallop made in code for every four-legged model of tools/assets/builders/organic_quadruped.py, whose skeletons have the same bones:
// the sheep (sheepFigure.ts, C-145) and the dogs (dogFigures.ts, U-073).

const TAU = Math.PI * 2;

/**
 * Turns about the animal's own left-right axis, radians; + takes a hanging leg back. Each leg lands at `lands` (share of
 * the stride), sweeps back evenly for `onGround` of the stride while it bears weight, then folds and comes forward. The
 * hind legs land as a pair, then the fore legs, and between them the animal is off the ground.
 */
export const GALLOP = {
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
  /** Height of the leap for an animal the size of the sheep. */
  leapM: 0.05,
  /** Strides a second it can manage; the Race's ewe runs faster than that. */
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

export interface Gallop {
  /** One second a stride. */
  clip: THREE.AnimationClip;
  /** Ground covered per stride with the bearing feet still: how far back they sweep per stride. */
  strideM: number;
}

/** The gallop for this model's skeleton at rest. `size` is its height against the sheep's. */
export function makeGallop(scene: THREE.Object3D, size = 1): Gallop {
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
  const hooves = GALLOP.legs.flatMap((l) => bones.get(`${l.bone}_pastern`)?.bone ?? []);
  const placeOf = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
  const heightOf = (o: THREE.Object3D) => placeOf(o).y;
  const restHeights = hooves.map(heightOf);
  const times: number[] = [];
  /** How far the body must rise for its lowest hoof to stand on the ground, and whether any hoof bears weight. */
  const needs: number[] = [];
  const bears: boolean[] = [];
  /** Per leg: where its foot was at the last key it bore weight, and all it swept back since. */
  const swept = GALLOP.legs.map(() => ({ z: NaN, back: 0, keys: 0 }));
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
  if (missing.length) throw new Error(`makeGallop: the model has no bone ${missing.join(', ')}`);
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
    GALLOP.legs.forEach((leg, i) => {
      const s = swept[i];
      const down = (t - leg.lands + 1) % 1 < GALLOP.onGround;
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
    while (!bears[(a + GALLOP.keys) % GALLOP.keys]) a--;
    while (!bears[b % GALLOP.keys]) b++;
    const u = (k - a) / (b - a);
    const from = needs[(a + GALLOP.keys) % GALLOP.keys];
    return Math.max(need, from + (needs[b % GALLOP.keys] - from) * u + GALLOP.leapM * size * Math.sin(Math.PI * u));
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
  return { clip: new THREE.AnimationClip('gallop', 1, tracks), strideM: (sum((s) => s.back) / sum((s) => s.keys)) * GALLOP.keys };
}
