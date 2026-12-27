// C-234: a road and a footpath in a slanting street are the straight ones, turned: same pieces, same pictures, lying on the ground where they are.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { footpathBlock, roadRibbon } = await import('../src/sim/render/streetGround.ts');
const { hiddenBehind } = await import('../src/sim/render/behindBuildings.ts');
const { groundHas, localX, localZ, streetFrame, worldX, worldZ } = await import('../src/sim/streetFrame.ts');

const frame = streetFrame({ x: -104, z: -68 }, 7.8);
const road = { xMin: -120, xMax: -88, zMin: -200, zMax: -80 };
const path = { xMin: -88, xMax: -83, zMin: -200, zMax: -80, kerbEdge: 'west' };
const hills = (x, z) => 0.3 * Math.sin(x / 40) + 0.8 * Math.sin(z / 50);
const mat = new THREE.MeshBasicMaterial();
const mats = { ground: () => mat, skirt: mat, kerb: mat };
const side = { surface: 'gravel', kerb: 'stone', kerbM: 0.2 };

/** The corners of a mesh in the world. */
function corners(mesh) {
  mesh.updateMatrixWorld(true);
  const p = mesh.geometry.attributes.position;
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
}

test('every corner of a slanting road lies in its rectangle, on the ground of that place', () => {
  const at = corners(roadRibbon({ ...road, frame }, [6, 40], hills, mat, 0.03));
  assert.ok(at.length > 20);
  for (const v of at) {
    assert.ok(groundHas({ ...road, frame }, v.x, v.z, 1e-3), `${v.x} ${v.z}`);
    assert.ok(Math.abs(v.y - hills(v.x, v.z) - 0.03) < 1e-3, `height at ${v.x} ${v.z}`);
  }
  // It reaches all four of its corners.
  for (const [x, z] of [[-120, -200], [-88, -200], [-120, -80], [-88, -80]]) {
    const [wx, wz] = [worldX(frame, x, z), worldZ(frame, x, z)];
    assert.ok(at.some((v) => Math.hypot(v.x - wx, v.z - wz) < 1e-3));
  }
});

test('road, footpath, skirts and kerb are the straight ones turned about the corner, pictures and all', () => {
  const seenFromStreet = (x, z) => hills(localX(frame, x, z), localZ(frame, x, z)); // the same hills, turned with the street
  const both = (f, height) => {
    const { top, edges } = footpathBlock({ ...path, frame: f }, side, height, mats);
    return [roadRibbon({ ...road, frame: f }, [6, 40], height, mat, 0.03, { zOrigin: -200, zSpan: 14 }), top, ...edges];
  };
  const [straight, turned] = [both(undefined, hills), both(frame, seenFromStreet)];
  assert.equal(straight.length, 7);
  straight.forEach((mesh, i) => {
    const [a, b] = [corners(mesh), corners(turned[i])];
    assert.equal(a.length, b.length);
    a.forEach((v, k) => assert.ok(Math.hypot(worldX(frame, v.x, v.z) - b[k].x, v.y - b[k].y, worldZ(frame, v.x, v.z) - b[k].z) < 1e-3, `mesh ${i}, corner ${k}`));
    const [ua, ub] = [mesh, turned[i]].map((m) => m.geometry.attributes.uv.array);
    ua.forEach((u, k) => assert.ok(Math.abs(u - ub[k]) < 1e-4));
  });
});

test('a building in a slanting street hides what a straight one hides, and no more', () => {
  const house = { minX: -10, maxX: 10, minY: 0, maxY: 8, minZ: -60, maxZ: -40 };
  const f = streetFrame({ x: 0, z: 0 }, 20);
  const box = (x, z, r = 0.5) => ({ minX: x - r, maxX: x + r, minY: 0, maxY: 2, minZ: z - r, maxZ: z + r });
  const slanting = (x, z) => hiddenBehind([{ ...house, frame: f }], 0, 2, 0, box(worldX(f, x, z), worldZ(f, x, z)));
  assert.equal(slanting(0, -90), 0);
  assert.equal(slanting(0, -20), -1);
  assert.equal(slanting(40, -90), -1);
  // Straight behind a house that stood square, but beside the turned one.
  assert.equal(hiddenBehind([house], 0, 2, 0, box(-12, -90)), 0);
  assert.equal(hiddenBehind([{ ...house, frame: f }], 0, 2, 0, box(-12, -90)), -1);
});

test('an errand on a slanting footpath runs along it', async () => {
  const { alongErrand, errandFor } = await import('../src/sim/people/crowd.ts');
  const [plain, slanting] = [undefined, frame].map((f) => errandFor(3, 0, 0, 0, false, () => true, f));
  const [a, b] = [plain, slanting].map((e) => alongErrand(e, e.lengthM));
  assert.ok(Math.abs(Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)) < 1e-9);
  assert.ok(Math.abs(localX(frame, frame.x + b.x, frame.z + b.z) - frame.x - a.x) < 1e-9);
});
