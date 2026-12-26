// The back of Gilles's coat in a stride (U-074): what the coat covers when he stands, its lining and his trousers, stays covered at every
// moment of the walk. The vent in the middle is a real one and may open.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { halfBones } from '../src/sim/halfBones.ts';
import { settleShape } from '../src/sim/seatedShape.ts';
import { loadGlb } from './loadGlb.mjs';

const STEP = 0.005; // metres between the places looked at
const SEAT = { up: [0.64, 0.92], out: [0.035, 0.13] }; // heights, and how far from the middle: beside the vent, short of the hips' sides
const COVERED = 0.004; // metres of cloth over a place that make it covered

test('nothing comes through the back of the coat when he walks', async () => {
  const { scene, animations } = await loadGlb('public/models/driver-gilles-1914.glb');
  settleShape(scene, false);
  let mesh;
  scene.traverse((o) => { if (o.isSkinnedMesh) mesh ??= o; });
  const index = mesh.geometry.index;
  const places = () => {
    scene.updateMatrixWorld(true);
    mesh.skeleton.update();
    return Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
  };
  const faces = [];
  for (let i = 0; i < index.count; i += 3) faces.push([index.getX(i), index.getX(i + 1), index.getX(i + 2)]);
  const near = (at) => faces.filter((f) => f.some((v) => at[v].z < 0.02) && f.some((v) => at[v].y > 0.55) && f.some((v) => at[v].y < 1.0));
  /** The first face met from behind at this place, and where on it. */
  const seen = (at, among, x, y) => {
    const ray = new THREE.Ray(new THREE.Vector3(x, y, -2), new THREE.Vector3(0, 0, 1));
    let first = null;
    for (const f of among) {
      const [a, b, c] = f.map((v) => at[v]);
      if (Math.min(a.x, b.x, c.x) > x || Math.max(a.x, b.x, c.x) < x || Math.min(a.y, b.y, c.y) > y || Math.max(a.y, b.y, c.y) < y) continue;
      const hit = ray.intersectTriangle(a, b, c, false, new THREE.Vector3());
      if (hit && (!first || hit.z < first.hit.z)) first = { f, hit };
    }
    return first;
  };
  const rest = places();
  const restNear = near(rest);
  const hips = scene.getObjectByName('hips');
  const restHips = hips.getWorldPosition(new THREE.Vector3());

  const clip = animations.find((a) => a.name === 'walk');
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const half = halfBones(scene);
  let worst = 0;
  for (let phase = 0; phase < 8; phase++) {
    mixer.setTime((clip.duration * phase) / 8);
    half();
    const at = places();
    const among = near(at);
    const moved = hips.getWorldPosition(new THREE.Vector3()).sub(restHips);
    let through = 0;
    for (const side of [-1, 1]) for (let out = SEAT.out[0]; out < SEAT.out[1]; out += STEP) for (let y = SEAT.up[0]; y < SEAT.up[1]; y += STEP) {
      const now = seen(at, among, side * out + moved.x, y + moved.y);
      if (!now) continue;
      const own = THREE.Triangle.getInterpolation(now.hit, ...now.f.map((v) => at[v]), ...now.f.map((v) => rest[v]), new THREE.Vector3());
      if (!own) continue;
      const over = seen(rest, restNear, own.x, own.y);
      if (over && Math.abs(own.x) > 0.03 && own.z - over.hit.z > COVERED) through++;
    }
    worst = Math.max(worst, through);
  }
  assert.equal(worst, 0);
});
