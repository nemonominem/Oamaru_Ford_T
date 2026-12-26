import * as THREE from 'three';
import { shareIndex } from './render/shadowShape';

/**
 * One THREE.Skeleton for many skinned figures (horses, dogs, everybody in the street), each on its own stretch of it. three.js keeps a skeleton's bones in a texture, so a
 * figure with a skeleton of its own costs a texture and one that joins here costs none (C-164: 259 textures to 100 on Thames Street).
 * So every new skinned figure that stands in the street for good joins the traffic's one (oamaruTraffic.ts).
 */
export interface SharedSkeleton {
  skeleton: THREE.Skeleton;
  /** Adds one figure's bones and says where they start; its shapes then go through onBones() with that number. */
  enlist: (bones: readonly THREE.Bone[], inverses: readonly THREE.Matrix4[]) => number;
  /** Hangs a mesh on the figure that starts at `first`. Always this, never mesh.bind(): a figure is awake only for the meshes known here. */
  wear: (mesh: THREE.SkinnedMesh, first: number, bindMatrix: THREE.Matrix4) => void;
  /** Before every picture: figures none of whose meshes will be drawn rest, and their bones cost nothing (C-199). */
  rest: (drawn: (mesh: THREE.SkinnedMesh) => boolean) => void;
  /**
   * The figure that starts at `first` takes its pose when a picture is about to show it and not before: `pose` is called by rest(), at most once a
   * picture, never while it rests. Returns whether that can be counted on: until the first rest() nobody asks, and the caller poses at once.
   */
  posedByPicture: (first: number, pose: () => void) => () => boolean;
  /** How many figures there are, and how many rest. */
  counts: () => { figures: number; resting: number };
  dispose: () => void;
}

interface Member {
  first: number;
  count: number;
  meshes: THREE.SkinnedMesh[];
  /** Things that are not bones and hang on them (a drum, a flag): they are drawn from the bones' places, so the figure never rests. */
  carried: number;
  resting: boolean;
  pose?: () => void;
}

/** Where a figure's bones begin in the scene. three.js places it, and all below it, only while the figure is awake. */
function letRest(root: THREE.Bone, member: Member) {
  root.updateMatrixWorld = function (force?: boolean) {
    // Nothing is lost by leaving it out: every bone works its place out anew from its parent's when it is next asked.
    if (!member.resting) THREE.Bone.prototype.updateMatrixWorld.call(this, force);
  };
}

class RestingSkeleton extends THREE.Skeleton {
  readonly members: Member[] = [];
  update() {
    if (!this.boneMatrices) return;
    for (const { first, count, resting } of this.members) {
      if (resting) continue;
      for (let i = first; i < first + count; i++) _m.multiplyMatrices(this.bones[i].matrixWorld, this.boneInverses[i]).toArray(this.boneMatrices, i * 16);
    }
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}
const _m = new THREE.Matrix4();

export function createSharedSkeleton(): SharedSkeleton {
  const skeleton = new RestingSkeleton([], []);
  const { members } = skeleton;
  let pictures = false;
  return {
    skeleton,
    enlist: (bones, inverses) => {
      const first = skeleton.bones.length;
      skeleton.bones.push(...bones);
      skeleton.boneInverses.push(...inverses);
      skeleton.boneMatrices = new Float32Array(skeleton.bones.length * 16);
      skeleton.boneTexture?.dispose();
      skeleton.boneTexture = null; // three.js makes a new one at the next frame
      const member: Member = { first, count: bones.length, meshes: [], carried: 0, resting: false };
      members.push(member);
      const own = new Set<THREE.Object3D>(bones);
      const roots = bones.filter((b) => !b.parent || !own.has(b.parent));
      // Bones are never drawn. Hidden, three.js does not walk through them in search of something to draw, twice a picture.
      const show = () => roots.forEach((r) => (r.visible = member.carried > 0));
      for (const bone of bones) {
        member.carried += bone.children.filter((c) => !own.has(c)).length;
        bone.addEventListener('childadded', ({ child }) => {
          if (!own.has(child)) member.carried++;
          show();
        });
        bone.addEventListener('childremoved', ({ child }) => {
          if (!own.has(child)) member.carried--;
          show();
        });
      }
      roots.forEach((r) => letRest(r, member));
      show();
      return first;
    },
    wear: (mesh, first, bindMatrix) => {
      mesh.bind(skeleton, bindMatrix);
      members.find((m) => m.first === first)!.meshes.push(mesh);
    },
    rest: (drawn) => {
      pictures = true;
      for (const m of members) {
        m.resting = m.carried === 0 && m.meshes.length > 0 && !m.meshes.some(drawn);
        if (!m.resting) m.pose?.();
      }
    },
    posedByPicture: (first, pose) => {
      members.find((m) => m.first === first)!.pose = pose;
      return () => pictures;
    },
    counts: () => ({ figures: members.length, resting: members.filter((m) => m.resting).length }),
    dispose: () => skeleton.dispose(),
  };
}

/** The same shapes on another stretch of the shared skeleton: everything but the bone numbers is shared. */
export function onBones(shapes: readonly THREE.BufferGeometry[], firstBone: number): THREE.BufferGeometry[] {
  const from = shapes[0].getAttribute('skinIndex');
  const joints = new Uint16Array(from.count * 4);
  for (let i = 0; i < from.count; i++) for (let k = 0; k < 4; k++) joints[i * 4 + k] = from.getComponent(i, k) + firstBone;
  const skinIndex = new THREE.BufferAttribute(joints, 4);
  return shapes.map((g) => {
    const own = new THREE.BufferGeometry();
    for (const n of Object.keys(g.attributes)) own.setAttribute(n, n === 'skinIndex' ? skinIndex : g.attributes[n]);
    shareIndex(g, own);
    return own;
  });
}
