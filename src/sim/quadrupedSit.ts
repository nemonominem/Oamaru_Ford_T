import * as THREE from 'three';

/** A foreleg goes no further forward than this for it, x height of the chest's joint at rest. */
const MOST = 0.15;
/** Sitting, the breast may stand out this share of what it does standing: tipped up, its keel shows under it, which hangs between the legs when standing. */
const SHARE = 0.75;
const FORELEGS = ['front_L_upper', 'front_R_upper'] as const;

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
 * The sitUp clip of organic_quadruped.py leans the trunk back about the shoulders, so the breast swings out ahead of the fore legs. A dog has
 * no collarbone: its shoulder blades slide on the ribs. So both fore legs go forward, paws on the ground, until the breast stands out
 * no more than its share (SHARE) of the same dog standing. Returns the clip as it is where the breast is no further out than standing.
 */
export function easeSit(scene: THREE.Object3D, skin: THREE.SkinnedMesh, clip: THREE.AnimationClip): THREE.AnimationClip {
  const legs = FORELEGS.map((name) => scene.getObjectByName(name));
  const chest = scene.getObjectByName('chest');
  if (!chest || legs.some((leg) => !leg) || !scene.getObjectByName('front_L_cannon')) return clip;
  const standing = breastAhead(scene, skin);
  const most = MOST * chest.getWorldPosition(new THREE.Vector3()).y;
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  mixer.setTime(0);
  const ahead = breastAhead(scene, skin);
  // One that stands out no more than standing is left alone.
  const slide = ahead < standing + 0.005 ? 0 : Math.min(most, ahead - SHARE * standing);
  const tracks = legs.map((leg) => {
    const inParent = leg!.parent!.worldToLocal(leg!.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, slide))).toArray();
    return new THREE.VectorKeyframeTrack(`${leg!.name}.position`, [0, clip.duration], [...inParent, ...inParent]);
  });
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
  scene.updateMatrixWorld(true);
  return slide === 0 ? clip : new THREE.AnimationClip(clip.name, clip.duration, [...clip.tracks.filter((t) => !tracks.some((n) => n.name === t.name)), ...tracks]);
}
