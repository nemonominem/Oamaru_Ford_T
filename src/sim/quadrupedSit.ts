import * as THREE from 'three';

/** Sitting, the breast may stand out this share of what it does standing: tipped up, its keel shows under it, which hangs between the legs when standing. */
const SHARE = 0.75;
/** An upper arm follows the leaning chest by no more than this, radians. */
const MOST = 0.7;
/** Keep their direction in the world while the trunk leans further: a planted leg, a level head, a tail on the ground. */
const HELD = ['hind_L_upper', 'hind_R_upper', 'head', 'tail1', 'front_L_lower', 'front_R_lower'] as const;
const ARMS = ['front_L_upper', 'front_R_upper'] as const;
const X = new THREE.Vector3(1, 0, 0);

/** How far the breast stands out ahead of the forearms, in the pose the bones are in, m. */
export function breastAhead(scene: THREE.Object3D, skin: THREE.SkinnedMesh): number {
  scene.updateMatrixWorld(true);
  skin.skeleton.update();
  const joint = (name: string) => new THREE.Vector3().setFromMatrixPosition(scene.getObjectByName(name)!.matrixWorld);
  const half = (joint('front_L_lower').y + joint('front_L_cannon').y) / 2;
  const [index, weight] = [skin.geometry.getAttribute('skinIndex'), skin.geometry.getAttribute('skinWeight')];
  const fore = new Set(skin.skeleton.bones.flatMap((b, i) => (b.name.startsWith('front_') ? [i] : [])));
  const trunk = skin.skeleton.bones.findIndex((b) => b.name === 'chest');
  const at = new THREE.Vector3();
  let [breast, arm] = [-Infinity, -Infinity];
  for (let i = 0; i < index.count; i++) {
    let [ofLeg, ofTrunk] = [0, 0];
    for (let k = 0; k < 4; k++) {
      if (fore.has(index.getComponent(i, k))) ofLeg += weight.getComponent(i, k);
      else if (index.getComponent(i, k) === trunk) ofTrunk += weight.getComponent(i, k);
    }
    if (ofTrunk <= 0.5 && ofLeg <= 0.8) continue;
    skin.getVertexPosition(i, at).applyMatrix4(skin.matrixWorld);
    if (ofTrunk > 0.5) breast = Math.max(breast, at.z);
    else if (Math.abs(at.y - half) < 0.02) arm = Math.max(arm, at.z);
  }
  return breast - arm;
}

/**
 * The sitUp clip of organic_quadruped.py leans the trunk back about the shoulders while the upper arms stay as on a standing dog. So the breast
 * swings out ahead of the fore legs, and the skin of the shoulders shears against it. Here the upper arms follow the chest, elbows forward under
 * the breast, until it stands out no more than its share (SHARE) of the same dog standing; the arm is then more upright, and the trunk leans back about the hips by as
 * much as keeps the paws on the ground. Returns the clip as it is where the breast is no further out than standing.
 */
export function easeSit(scene: THREE.Object3D, skin: THREE.SkinnedMesh, clip: THREE.AnimationClip): THREE.AnimationClip {
  const bone = (name: string) => scene.getObjectByName(name)!;
  if ([...HELD, ...ARMS, 'root', 'hips', 'chest', 'front_L_cannon', 'front_L_pastern'].some((name) => !bone(name))) return clip;
  const standing = breastAhead(scene, skin);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  mixer.setTime(0);
  scene.updateMatrixWorld(true);
  let eased = clip;
  if (breastAhead(scene, skin) > standing + 0.005) {
    const place = (name: string) => bone(name).getWorldPosition(new THREE.Vector3());
    const facing = (name: string) => bone(name).getWorldQuaternion(new THREE.Quaternion());
    /** Nose up by `angle`, in the world. */
    const tipped = (q: THREE.Quaternion, angle: number) => new THREE.Quaternion().setFromAxisAngle(X, -angle).multiply(q);
    const face = (name: string, q: THREE.Quaternion) => {
      const b = bone(name);
      b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
      b.updateWorldMatrix(false, true);
    };
    const held = HELD.map((name) => [name, facing(name)] as const);
    const arms = ARMS.map((name) => [name, facing(name)] as const);
    const [hips, hip, paw, root] = [facing('hips'), place('hind_L_upper'), place('front_L_pastern').y, place('root')];
    const pose = (follow: number, lean: number) => {
      bone('root').position.copy(bone('root').parent!.worldToLocal(root.clone()));
      scene.updateMatrixWorld(true);
      face('hips', tipped(hips, lean));
      const off = hip.clone().sub(place('hind_L_upper'));
      bone('root').position.copy(bone('root').parent!.worldToLocal(root.clone().add(off)));
      scene.updateMatrixWorld(true);
      for (const [name, q] of arms) face(name, tipped(q, follow));
      for (const [name, q] of held) face(name, q);
      return place('front_L_pastern').y - paw;
    };
    /** The value between 0 and `most` at which `wrong` turns from true to false. */
    const solve = (most: number, wrong: (at: number) => boolean) => {
      let [lo, hi] = [0, most];
      for (let i = 0; i < 16; i++) {
        const mid = (lo + hi) / 2;
        if (wrong(mid)) lo = mid;
        else hi = mid;
      }
      return hi;
    };
    const planted = (follow: number) => pose(follow, solve(0.5, (lean) => pose(follow, lean) < 0));
    planted(
      solve(MOST, (follow) => {
        planted(follow);
        return breastAhead(scene, skin) > SHARE * standing;
      }),
    );
    const keep = (values: number[]) => [...values, ...values];
    const times = [0, clip.duration];
    const tracks: THREE.KeyframeTrack[] = ['hips', ...ARMS, ...HELD].map((name) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, keep(bone(name).quaternion.toArray())));
    tracks.push(new THREE.VectorKeyframeTrack('root.position', times, keep(bone('root').position.toArray())));
    eased = new THREE.AnimationClip(clip.name, clip.duration, [...clip.tracks.filter((t) => !tracks.some((n) => n.name === t.name)), ...tracks]);
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
  scene.updateMatrixWorld(true);
  return eased;
}
