import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BREAKWATER_LIGHT, CAPE_FOOT, HARBOUR_WORKS, HARBOUR_SHORE, HOLMES_WHARF, harbourWork, lineLength } from '../src/sim/harbour1914.ts';
import { buildHarbourWorks } from '../src/sim/harbourModel.ts';
import { HARBOUR_WATER_SURFACE_Y, getActiveWorldColliders, getRenderedGroundHeight, getTerrainHeightAndSurface } from '../src/sim/terrain.ts';
import { createStoneMaterial } from '../src/sim/render/stoneMaterial.ts';
import { drawStones } from '../src/sim/render/stonePicture.ts';
import { MOLE_LINK } from '../src/sim/railway.ts';

// C-190: the harbour works of 1914 against their record (H-114, H-115), and their drawing against its cost.
const built = buildHarbourWorks(new THREE.Texture(), { broken: createStoneMaterial('broken', 1, (item) => item), shingle: createStoneMaterial('shingle', 1, (item) => item) }, (item) => item);
built.group.updateMatrixWorld(true);
const box = (name) => new THREE.Box3().setFromObject(built.group.getObjectByName(name));

test('every work has the scaled length of the real one', () => {
  for (const work of HARBOUR_WORKS) {
    const scaled = work.realLengthM * work.scale;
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
  for (const name of ['breakwater', 'cape-foot', 'north-mole-stones']) assert.ok(box(name).min.y < HARBOUR_WATER_SURFACE_Y - 0.9, name);
  const ray = new THREE.Raycaster();
  // Seen from the town, from the sea and from above, the first thing met is a front face: a face turned inside is not met.
  for (const [from, dir] of [[[200, 0, 0], [1, 0, 0]], [[280, 0, 0], [-1, 0, 0]], [[243, 30, 0], [0, -1, 0]], [[239.3, 0, -160], [0, 0, 1]], [[200, 50, 95], [0, -1, 0]], [[200, 0.2, 40], [0, 0, 1]], [[150, 0, -140], [0, 0, 1]], [[159, 3, -80], [0, 0, -1]], [[120, 20, -116.7], [0, -1, 0]]]) {
    ray.set(new THREE.Vector3(...from), new THREE.Vector3(...dir));
    const hits = ray.intersectObject(built.group, true);
    assert.ok(hits.length > 0, `seen from ${from}`);
    assert.ok(hits[0].distance < 50, `${from}: ${hits[0].distance}`);
  }
});

test('the mole leaves the ships their way in, and Holmes Wharf lies along its inner side', () => {
  const mole = harbourWork('north-mole').line;
  const [ex, ez] = mole[1];
  const breakwater = harbourWork('breakwater').line;
  // The plan of 1914 shows about 177 m between the end of the mole and the breakwater, for 600 m from shore to breakwater.
  const share = (breakwater[1][0] - ex) / (breakwater[1][0] - mole[0][0]);
  assert.ok(share > 0.27 && share < 0.45, `${share}`);
  for (const [x, z] of harbourWork('holmes-wharf').line) {
    assert.ok(z > mole[0][1] + ((x - mole[0][0]) / (ex - mole[0][0])) * (ez - mole[0][1]), 'south of the mole');
  }
  assert.ok(HOLMES_WHARF.toM < lineLength(mole));
  assert.ok(box('north-mole').max.z < -80, 'clear of the steamer');
});

test('C-192: the shore joins the road without a step and goes under the sea everywhere', () => {
  for (const { zMin, zMax } of HARBOUR_SHORE.stretches) {
    for (let z = zMin + 0.5; z < zMax; z += 3) {
      const step = getRenderedGroundHeight(HARBOUR_SHORE.xFrom + 0.01, z) - getRenderedGroundHeight(HARBOUR_SHORE.xFrom - 0.05, z);
      // North of the boundary fence the hill rises along the beach and nobody can come there.
      assert.ok(Math.abs(step) < (z < -172 ? 0.3 : 0.2), `step ${step.toFixed(2)} m at z ${z}`);
      assert.equal(getTerrainHeightAndSurface(104, z).surface, 'gravel');
    }
  }
  for (const mesh of built.shore) assert.ok(new THREE.Box3().setFromObject(mesh).min.y < HARBOUR_WATER_SURFACE_Y - 0.9, mesh.name);
});

test('C-192: the ground mesh lies under the drawn shore', () => {
  const ray = new THREE.Raycaster();
  for (const { zMin, zMax } of HARBOUR_SHORE.stretches) {
    for (let z = zMin + 1; z < zMax - 1; z += 5.3) {
      for (const x of [103, 105]) {
        ray.set(new THREE.Vector3(x, 30, z), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObjects(built.shore)[0];
        assert.ok(hit, `no shore at (${x}, ${z})`);
        assert.ok(hit.point.y > getTerrainHeightAndSurface(x, z, true, true).height, `(${x}, ${z})`);
      }
    }
  }
});

test('C-192: the car stops at the top of the shore, and the mole\'s track meets the mole', () => {
  const stops = getActiveWorldColliders('pre-race').filter((c) => c.label?.includes('Harbour Shore'));
  for (let z = -165; z < 210; z += 5) {
    if (Math.abs(z) < 7.3) continue;
    assert.ok(stops.some((c) => z > c.minZ && z < c.maxZ && c.minX <= 102.5), `open at z ${z}`);
  }
  const end = MOLE_LINK.at(MOLE_LINK.length);
  const [[x0, z0], [x1, z1]] = harbourWork('north-mole').line;
  assert.ok(Math.hypot(end.x - x0, end.z - z0) < 0.01);
  const before = MOLE_LINK.at(MOLE_LINK.length - 1);
  assert.ok(Math.abs((before.x - x0) * (z1 - z0) - (before.z - z0) * (x1 - x0)) / Math.hypot(x1 - x0, z1 - z0) < 0.05, 'in line with the mole');
});

for (const which of ['broken', 'shingle']) test(`C-192: the picture of ${which} stone is the same in every run and repeats without a seam`, () => {
  const [a, b] = [drawStones(which), drawStones(which)];
  assert.deepEqual(a.data, b.data);
  const at = (x, y) => a.data[(y * a.size + x) * 4];
  /** Mean step from one pixel to the next, across a line. */
  const step = (x) => { let sum = 0; for (let y = 0; y < a.size; y++) sum += Math.abs(at(x, y) - at((x + 1) % a.size, y)); return sum / a.size; };
  const inside = Array.from({ length: a.size - 1 }, (_, i) => step(i));
  assert.ok(step(a.size - 1) <= Math.max(...inside), 'no seam');
  assert.ok(a.mean > 0.2 && a.mean < 0.7, `${a.mean}`);
});

test('one mesh a work and a stretch, one more for the stone of the mole, four materials, within 16,500 triangles near by', () => {
  const meshes = [];
  built.group.traverse((o) => o.isMesh && meshes.push(o));
  assert.equal(meshes.length, 5 + HARBOUR_SHORE.stretches.length);
  assert.equal(new Set(meshes.map((m) => m.material)).size, 4);
  const triangles = meshes.reduce((n, m) => n + (m.geometry.index ?? m.geometry.attributes.position).count / 3, 0);
  assert.ok(triangles < 16500, `${triangles}`);
});
