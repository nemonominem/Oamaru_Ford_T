// C-175: the road repair (heap, trestle, hurricane lantern) is drawn and hit from one table.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { COAST, drive } from '../tools/contactTrial/scenes.mjs';
import { createRapierWorld, loadRapier } from '../src/sim/contacts/rapierWorld.ts';

const { ROAD_REPAIR: R, heapHeight, roadLampGlow } = await import('../src/sim/roadRepair.ts');
const { roadRepairMeshes } = await import('../src/sim/render/roadRepairMesh.ts');
const { ROAD_OBSTRUCTIONS } = await import('../src/sim/terrain.ts');
const { LOOSE_PROP_PARTS } = await import('../src/sim/contacts/looseProps.ts');

const DROP = 0.05;
const mat = new THREE.MeshStandardMaterial();
const meshes = roadRepairMeshes({ paint: mat, glass: mat, gravel: mat }, 11, DROP, (x) => x);
const boxes = meshes.map((m) => new THREE.Box3().setFromObject(m));

test('the lamp is out by day and lit by night (sunset to sunrise, H-109)', () => {
  assert.equal(roadLampGlow(0), 0);
  assert.equal(roadLampGlow(1), 1);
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

test('the heap is a rounded mound 18 inches high, with no crease and a soft foot', () => {
  const H = R.heap;
  let top = 0;
  for (let x = -0.8; x <= 0.8; x += 0.02)
    for (let z = -0.9; z <= 0.3; z += 0.02) {
      const h = heapHeight(x, z);
      top = Math.max(top, h);
      for (const [dx, dz] of [[0.02, 0], [0, 0.02]]) assert.ok(Math.abs(heapHeight(x + dx, z + dz) - h) < 0.04, `step at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  assert.ok(Math.abs(top - H.height) < 0.03, `top ${top}`);
  const n = meshes[2].geometry.attributes.normal;
  for (let i = 0; i < n.count; i++) assert.ok(n.getY(i) > 0, 'a face of the heap looks down');
});

test('driven into at 4 to 42 mph: the car stops or shoves past, is never thrown up, and the heap stays about where it lay', async () => {
  await loadRapier();
  for (const o of ROAD_OBSTRUCTIONS.filter((p) => p.kind === 'road-repair'))
    for (const mph of [4, 20, 42])
      for (const yaw of [Math.PI / 2, -Math.PI / 2, Math.PI])
        for (const aside of [0, 0.7]) {
          const at = { x: o.x - 7 * Math.sin(yaw) + aside * Math.cos(yaw), z: o.z - 7 * Math.cos(yaw) + aside * Math.sin(yaw), yaw, mph };
          const world = createRapierWorld();
          let last = null;
          let tilt = 0;
          let jump = 0;
          drive(world, {
            at, secs: 6, controls: COAST, brakeAfterTouchS: 0.6, prop: o.id, propKind: o.kind,
            each: (car) => {
              const speed = Math.hypot(car.vx, car.vz);
              if (last) jump = Math.max(jump, Math.hypot(car.x - last.x, car.z - last.z) - Math.max(speed, last.speed) / 120);
              tilt = Math.max(tilt, Math.abs(car.pitch), Math.abs(car.roll));
              last = { x: car.x, z: car.z, speed };
            },
          });
          const heap = world.loosePropPoses().find((p) => p.id === o.id && p.part === 1);
          const moved = Math.hypot(heap.x - o.x, heap.z - o.z);
          world.dispose();
          const name = `${o.id} at ${mph} mph, yaw ${yaw.toFixed(1)}, ${aside} m aside`;
          assert.ok(last.speed < 0.2, `${name}: still at ${last.speed.toFixed(1)} m/s`);
          assert.ok(jump < 0.04, `${name}: jumped ${jump.toFixed(3)} m`);
          assert.ok(tilt < 0.2, `${name}: tilted ${tilt.toFixed(2)} rad`);
          assert.ok(moved < 2.5, `${name}: the heap slid ${moved.toFixed(1)} m`);
          if (mph === 4) assert.ok(moved < 0.2, `${name}: pushed ${moved.toFixed(2)} m`);
        }
});
