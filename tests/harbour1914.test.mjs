import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BREAKWATER_LIGHT, CAPE_FOOT, HARBOUR_WORKS, LENGTH_SCALE, lineLength } from '../src/sim/harbour1914.ts';
import { buildHarbourWorks } from '../src/sim/harbourModel.ts';
import { HARBOUR_WATER_SURFACE_Y } from '../src/sim/terrain.ts';

// C-190: the harbour works of 1914 against their record (H-114, H-115), and their drawing against its cost.
const built = buildHarbourWorks(new THREE.Texture(), (item) => item);
built.group.updateMatrixWorld(true);
const box = (name) => new THREE.Box3().setFromObject(built.group.getObjectByName(name));

test('every work has the scaled length of the real one', () => {
  for (const work of HARBOUR_WORKS) {
    const scaled = work.realLengthM * LENGTH_SCALE;
    assert.ok(Math.abs(lineLength(work.line) - scaled) < scaled * 0.03, `${work.id}: ${lineLength(work.line)} m for ${scaled} m`);
  }
});

test('the breakwater runs along the shore, a little west of north, and stands clear of the wharf and the steamer', () => {
  const [[x0, z0], [x1, z1]] = HARBOUR_WORKS.find((w) => w.id === 'breakwater').line;
  assert.ok(z1 < z0 && x1 < x0, 'from the cape northwards, drawing in to the west');
  assert.ok(Math.abs(x1 - x0) < Math.abs(z1 - z0) * 0.1);
  // Sumpter Wharf ends at about x 171; the steamer needs room to swing.
  assert.ok(box('breakwater').min.x > 171 + 50);
});

test('the breakwater meets the cape, and the light stands 7.9 m over its top', () => {
  assert.ok(box('breakwater').intersectsBox(box('cape-foot')));
  const top = HARBOUR_WORKS[0].topY;
  assert.ok(Math.abs(box('breakwater').max.y - (top + BREAKWATER_LIGHT.heightM)) < 0.15, `${box('breakwater').max.y - top} m`);
  assert.ok(top > HARBOUR_WATER_SURFACE_Y + 2);
  assert.ok(CAPE_FOOT.quayY > HARBOUR_WATER_SURFACE_Y + 2);
});

test('no gap shows under the skins, and every wall faces outwards', () => {
  for (const name of ['breakwater', 'cape-foot']) assert.ok(box(name).min.y < HARBOUR_WATER_SURFACE_Y - 0.9, name);
  const ray = new THREE.Raycaster();
  // Seen from the town, from the sea and from above, the first thing met is a front face: a face turned inside is not met.
  for (const [from, dir] of [[[200, 0, 0], [1, 0, 0]], [[280, 0, 0], [-1, 0, 0]], [[243, 30, 0], [0, -1, 0]], [[239.3, 0, -160], [0, 0, 1]], [[200, 30, 95], [0, -1, 0]], [[200, 0.2, 40], [0, 0, 1]]]) {
    ray.set(new THREE.Vector3(...from), new THREE.Vector3(...dir));
    const hits = ray.intersectObject(built.group, true);
    assert.ok(hits.length > 0, `seen from ${from}`);
    assert.ok(hits[0].distance < 45, `${from}: ${hits[0].distance}`);
  }
});

test('two meshes and a lamp, on one material, within 2,500 triangles', () => {
  const meshes = [];
  built.group.traverse((o) => o.isMesh && meshes.push(o));
  assert.equal(meshes.length, 3);
  assert.equal(new Set(meshes.map((m) => m.material)).size, 2);
  const triangles = meshes.reduce((n, m) => n + (m.geometry.index ?? m.geometry.attributes.position).count / 3, 0);
  assert.ok(triangles < 2500, `${triangles}`);
});
