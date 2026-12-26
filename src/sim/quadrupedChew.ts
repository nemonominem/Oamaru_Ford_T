import * as THREE from 'three';
import { poseQuadruped } from './quadrupedPose';

/**
 * Lying down to chew something held between the fore paws (U-087), made in code for a dog of tools/assets/builders/organic_quadruped.py.
 * The joints are solved on the model's own bones and skin: the belly on the ground, elbows under the shoulders, forearms flat ahead,
 * the hind legs folded beside the flank with hock and paw on the ground, the muzzle down at the wrists.
 */
export const CHEW = {
  /** The coat gives this much under the belly, x height of the chest's joint. */
  sink: 0.03,
  /** A paw, wrist or hock lies with its joint this high, x that height. */
  sole: 0.08,
  elbow: 0.13,
  /** Hip to hock, folded, x thigh and shin together. */
  fold: 0.4,
  /** The muzzle: how far down the head hangs from level, radians, and the mouth's height over the ground, m (a ball under it). */
  headDown: 0.6,
  mouthM: 0.055,
  /** Bites a second, and how far the head goes with a bite, radians. */
  bites: 2,
  bite: 0.055,
  /** It turns its head on the side, to chew with the back teeth: first one side, then the other, once each clip. */
  tilt: 0.3,
  sec: 4,
  keys: 64,
} as const;

const Z = new THREE.Vector3(0, 0, 1);
/** Angle of a bone in the side plane, forward 0, up positive. `turn()` with + takes a hanging leg back, so it lowers this angle by as much. */
const lie = (v: THREE.Vector3) => Math.atan2(v.y, v.z);
const LEG = ['upper', 'lower', 'cannon', 'pastern'] as const;

/** `mouth`: where it holds a thing in its teeth, in the model's frame at rest. */
export function makeChew(scene: THREE.Object3D, skin: THREE.SkinnedMesh, mouth: THREE.Vector3): THREE.AnimationClip {
  const pose = poseQuadruped(scene);
  const missing = pose.missing([...['front', 'hind'].flatMap((l) => ['L', 'R'].flatMap((s) => LEG.map((j) => `${l}_${s}_${j}`))), 'hips', 'chest', 'neck1', 'neck2', 'head']);
  if (missing.length) throw new Error(`makeChew: the model has no bone ${missing.join(', ')}`);
  const unit = pose.placeOf('chest').y;
  const sole = CHEW.sole * unit;

  // The belly: the lowest skin that goes with the trunk.
  const corners = skin.geometry.getAttribute('position');
  const [index, weight] = [skin.geometry.getAttribute('skinIndex'), skin.geometry.getAttribute('skinWeight')];
  const trunk = new Set(['hips', 'chest'].map((n) => skin.skeleton.bones.findIndex((b) => b.name === n)));
  const at = new THREE.Vector3();
  const low: number[] = [];
  for (let i = 0; i < corners.count; i++) {
    let share = 0;
    for (let k = 0; k < 4; k++) if (trunk.has(index.getComponent(i, k))) share += weight.getComponent(i, k);
    if (share > 0.9) low.push(at.fromBufferAttribute(corners, i).applyMatrix4(skin.bindMatrix).y);
  }
  const drop = low.reduce((a, b) => Math.min(a, b), Infinity) + CHEW.sink * unit;

  /** Turns the bones of a leg, one after the other, to these angles in the side plane. */
  const set = (leg: string, want: readonly (number | null)[]) => {
    const joints = LEG.map((j) => pose.placeOf(`${leg}_${j}`));
    let before = 0;
    LEG.forEach((j, i) => {
      const w = want[i];
      // The paw is the last bone: it keeps its sole as at rest.
      const now = w === null ? 0 : lie(joints[i + 1].clone().sub(joints[i])) - w;
      pose.turn(`${leg}_${j}`, now - before);
      before = now;
    });
  };
  for (const side of ['L', 'R']) {
    const front = LEG.map((j) => pose.placeOf(`front_${side}_${j}`));
    const length = (P: THREE.Vector3[], i: number) => P[i + 1].distanceTo(P[i]);
    // The elbow comes down behind the shoulder; from there the forearm lies ahead.
    const elbow = CHEW.elbow * unit;
    const down = THREE.MathUtils.clamp((elbow - (front[0].y - drop)) / length(front, 0), -1, 1);
    const wrist = THREE.MathUtils.clamp((sole - Math.max(elbow, front[0].y - drop - length(front, 0))) / length(front, 1), -1, 1);
    set(`front_${side}`, [-Math.PI - Math.asin(down), Math.asin(wrist), 0, null]);

    const hind = LEG.map((j) => pose.placeOf(`hind_${side}_${j}`));
    const [thigh, shin] = [length(hind, 0), length(hind, 1)];
    const fall = sole - (hind[0].y - drop);
    const reach = Math.min(0.98 * (thigh + shin), Math.max(Math.abs(fall), Math.abs(thigh - shin) * 1.02, CHEW.fold * (thigh + shin)));
    const base = Math.atan2(fall, Math.sqrt(Math.max(0, reach * reach - fall * fall)));
    // Of the two ways to fold, the one with the stifle in front and up.
    const up = base + Math.acos(THREE.MathUtils.clamp((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach), -1, 1));
    const low2 = Math.atan2(fall - Math.sin(up) * thigh, Math.cos(base) * reach - Math.cos(up) * thigh);
    set(`hind_${side}`, [up, low2, 0, null]);
  }

  // The neck: bent by as much as brings the mouth down to a ball on the ground, the head hanging as told.
  const neck = pose.placeOf('neck1');
  const skull = pose.placeOf('head').sub(neck);
  const jaw = mouth.clone().sub(pose.placeOf('head'));
  const heightAt = (bend: number) => neck.y - drop + skull.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), bend).y + jaw.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), CHEW.headDown).y;
  let bend = 0;
  while (bend < 2 && heightAt(bend) > CHEW.mouthM) bend += 0.01;

  const times: number[] = [];
  const track = new Map<string, number[]>();
  for (let k = 0; k <= CHEW.keys; k++) {
    const t = k / CHEW.keys;
    times.push(t * CHEW.sec);
    const nod = CHEW.bite * Math.sin(t * CHEW.sec * CHEW.bites * 2 * Math.PI);
    pose.turn('neck1', bend);
    pose.turn('neck2', CHEW.headDown - bend + nod);
    pose.turn('head', CHEW.tilt * Math.sin(t * 2 * Math.PI), Z);
    for (const name of pose.turned()) track.set(name, [...(track.get(name) ?? []), ...pose.bone(name).quaternion.toArray()]);
  }
  pose.reset();
  const tracks: THREE.KeyframeTrack[] = [...track].map(([name, keys]) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, keys));
  tracks.push(new THREE.VectorKeyframeTrack('root.position', [0, CHEW.sec], [0, 0].flatMap(() => pose.rootAt(-drop).toArray())));
  return new THREE.AnimationClip('chew', CHEW.sec, tracks);
}
