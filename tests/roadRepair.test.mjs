// C-175: the road repair (heap, trestle, hurricane lantern) is drawn and hit from one table.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { ROAD_REPAIR: R, roadLampGlow } = await import('../src/sim/roadRepair.ts');
const { roadRepairMeshes } = await import('../src/sim/render/roadRepairMesh.ts');
const { ROAD_OBSTRUCTIONS } = await import('../src/sim/terrain.ts');
const { LOOSE_PROP_PARTS } = await import('../src/sim/contacts/looseProps.ts');

const DROP = 0.05;
const meshes = roadRepairMeshes(new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial(), 11, DROP, (x) => x);
const boxes = meshes.map((m) => new THREE.Box3().setFromObject(m));

test('the lamp is out by day and lit by night (sunset to sunrise, H-109)', () => {
  assert.equal(roadLampGlow(0), 0);
  assert.ok(roadLampGlow(1) > 1);
});

test('every repair stays inside the circle that traffic steers round', () => {
  const placed = ROAD_OBSTRUCTIONS.filter((o) => o.kind === 'road-repair');
  assert.ok(placed.length > 0);
  for (const o of placed) assert.equal(o.radius, R.reachM, o.id);
  for (const m of meshes) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) assert.ok(Math.hypot(p.getX(i), p.getZ(i)) <= R.reachM, `${m.name} sticks out`);
  }
});

test('legs and heap reach the lowest ground; the lantern hangs clear of it, its globe inside the ironwork', () => {
  const [trestle, globe, heap] = boxes;
  for (const b of [trestle, heap]) assert.ok(b.min.y <= -DROP + 0.01 && b.min.y > -DROP - 0.05, String(b.min.y));
  assert.ok(R.lantern.bottomY > 0.2);
  assert.ok(R.lantern.topY <= R.trestle.rail.middleY - R.trestle.rail.height / 2);
  assert.ok(globe.min.y > R.lantern.bottomY + 0.05 && globe.max.y < R.lantern.topY - 0.1);
});

test('each mesh moves with one crash body, and the bodies lie inside what is drawn', () => {
  const parts = LOOSE_PROP_PARTS['road-repair'];
  assert.deepEqual(parts.flatMap((p) => p.meshes).sort(), meshes.map((_, i) => i));
  for (const part of parts) {
    const drawn = part.meshes.reduce((b, i) => b.union(boxes[i]), new THREE.Box3()).expandByScalar(0.01);
    for (const s of part.shapes)
      for (const k of [0, 1, 2]) {
        const c = ['x', 'y', 'z'][k];
        assert.ok(s.at[k] - s.half[k] >= drawn.min[c] && s.at[k] + s.half[k] <= drawn.max[c], `${c} of a body of ${part.meshes}`);
      }
  }
});
