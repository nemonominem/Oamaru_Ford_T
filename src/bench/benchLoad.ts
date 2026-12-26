import * as THREE from 'three';
import type { BenchStep } from './benchPlan';

/** What the viewport lends to the phone test. `frame()` runs the game by `dtSec` and draws it once. */
export interface BenchStage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  frame: (dtSec: number, pushUi: boolean) => void;
  quiet: () => void;
}

type Draw = THREE.WebGLRenderer['renderBufferDirect'];

/** A still thing of at most so many triangles may stand for a draw call. */
const SMALL_THING_TRIANGLES = 100;
/** So many different ones, the smallest on the screen, take turns: they should cost calls, not pixels. */
const SMALL_THINGS = 200;

const cornersDrawn = (geo: THREE.BufferGeometry): { from: number; count: number } => {
  const all = geo.index ? geo.index.count : geo.attributes.position.count;
  return { from: geo.drawRange.start, count: Math.min(geo.drawRange.count, all - geo.drawRange.start) };
};

const isOneOpaque = (material: THREE.Material, group: unknown): boolean => !group && !material.transparent && !(material as { transmission?: number }).transmission;

/**
 * Puts a step's extra load on the street and returns the function that takes it off again.
 *
 * Triangles: every figure (skinned mesh) is drawn with its own triangles several times over in the same draw call, in the picture and in
 * the shadow. They lie on one another and are shaded again, so this is the dear end of what as many new triangles would cost.
 * Draw calls: small still things of the street once more in their places, as objects of their own.
 */
export function addLoad(stage: BenchStage, step: BenchStep): () => void {
  const { renderer, scene } = stage;
  if (step.triangles) return repeatFigures(stage, step.triangles);
  if (step.calls) {
    const things = smallThings(stage);
    if (!things.length) return () => {};
    const extra = new THREE.Group();
    extra.name = 'bench-draw-calls';
    for (let i = 0; i < step.calls; i++) {
      const from = things[i % things.length];
      const copy = new THREE.Mesh(from.geometry, from.material);
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(from.matrixWorld);
      copy.receiveShadow = from.receiveShadow;
      // Round after round, each through all materials again, as the street does; sorted by material they would cost next to nothing.
      copy.renderOrder = 1 + Math.floor(i / things.length);
      extra.add(copy);
    }
    scene.add(extra);
    return () => scene.remove(extra);
  }
  if (step.pixels) {
    const was = renderer.getPixelRatio();
    renderer.setPixelRatio(was * Math.sqrt(step.pixels));
    return () => renderer.setPixelRatio(was);
  }
  return () => {};
}

/** Runs one frame with `seen` told of every draw. */
function watchFrame(stage: BenchStage, seen: (...args: Parameters<Draw>) => void): void {
  const { renderer } = stage;
  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (...args) {
    seen(...args);
    return draw.apply(renderer, args);
  };
  try {
    stage.frame(1 / 60, false);
  } finally {
    renderer.renderBufferDirect = draw;
  }
}

function repeatFigures(stage: BenchStage, triangles: number): () => void {
  const { renderer } = stage;
  const isFigure = (geo: THREE.BufferGeometry, material: THREE.Material, object: THREE.Object3D, group: unknown) =>
    (object as THREE.SkinnedMesh).isSkinnedMesh && isOneOpaque(material, group) && cornersDrawn(geo).count > 0;
  let own = 0;
  watchFrame(stage, (_cam, _scene, geo, material, object, group) => {
    if (isFigure(geo, material, object, group)) own += cornersDrawn(geo).count / 3;
  });
  if (!own) return () => {};
  const times = 1 + triangles / own;

  const repeated = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();
  const repeat = (geo: THREE.BufferGeometry): THREE.BufferGeometry => {
    const { from, count } = cornersDrawn(geo);
    let shapes = repeated.get(geo);
    if (!shapes) repeated.set(geo, (shapes = new Map()));
    const key = `${from}/${count}/${geo.index?.version}`;
    let heavy = shapes.get(key);
    if (!heavy) {
      const corners = new Uint32Array(Math.round((count / 3) * times) * 3);
      for (let i = 0; i < corners.length; i++) {
        const corner = from + (i % count);
        corners[i] = geo.index ? geo.index.getX(corner) : corner;
      }
      heavy = new THREE.BufferGeometry();
      for (const name of Object.keys(geo.attributes)) heavy.setAttribute(name, geo.attributes[name]);
      heavy.setIndex(new THREE.BufferAttribute(corners, 1));
      shapes.set(key, heavy);
    }
    return heavy;
  };

  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (cam, scn, geo, material, object, group) {
    draw.call(renderer, cam, scn, isFigure(geo, material, object, group) ? repeat(geo) : geo, material, object, group);
  };
  return () => {
    renderer.renderBufferDirect = draw;
  };
}

function smallThings(stage: BenchStage): THREE.Mesh[] {
  const found = new Map<THREE.Mesh, number>();
  const eye = new THREE.Vector3();
  const centre = new THREE.Vector3();
  watchFrame(stage, (cam, _scene, geo, material, object, group) => {
    const mesh = object as THREE.Mesh;
    // The shadow pass draws with a camera of its own that sees in parallel lines.
    if (!(cam as THREE.PerspectiveCamera).isPerspectiveCamera || !mesh.isMesh || !isOneOpaque(material, group) || mesh.material !== material) return;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || mesh.morphTargetInfluences) return;
    if (cornersDrawn(geo).count / 3 > SMALL_THING_TRIANGLES) return;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const { center, radius } = geo.boundingSphere!;
    const distance = centre.copy(center).applyMatrix4(mesh.matrixWorld).distanceTo(eye.setFromMatrixPosition(cam.matrixWorld));
    found.set(mesh, (radius * mesh.matrixWorld.getMaxScaleOnAxis()) / distance);
  });
  return [...found].sort((a, b) => a[1] - b[1]).slice(0, SMALL_THINGS).map(([mesh]) => mesh);
}
