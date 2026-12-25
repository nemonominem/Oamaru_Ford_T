// C-165: what stands behind a building is not drawn. The rule may miss something hidden, but never hide something in view.
import { withTraffic } from './trafficHarness.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { hiddenBehind } = await import('../src/sim/render/behindBuildings.ts');
const { DRAW_RULES, createDistanceTiers } = await import('../src/sim/render/drawBudget.ts');

const block = (minX, maxX, minY, maxY, minZ, maxZ) => ({ minX, maxX, minY, maxY, minZ, maxZ });
const house = block(-10, 10, 0, 8, -60, -40);

test('a box is hidden only when one building stands before the whole of it', () => {
  const at = (x, y, z, r = 1) => block(x - r, x + r, y, y + 2, z - r, z + r);
  const seen = (solids, box, eye = [0, 2, 0]) => hiddenBehind(solids, ...eye, box);
  assert.equal(seen([house], at(0, 0, -90)), 0, 'behind the middle');
  assert.equal(seen([house], at(0, 0, -20)), -1, 'in front');
  assert.equal(seen([house], at(0, 0, -50)), -1, 'inside the walls is not behind');
  assert.equal(seen([house], at(40, 0, -90)), -1, 'beside');
  assert.equal(seen([house], at(22, 0, -90)), -1, 'half round the corner');
  assert.equal(seen([house], block(-1, 1, 0, 30, -91, -89)), -1, 'a tower looks over the roof');
  assert.equal(seen([house], at(0, 0, -90), [0, 40, 0]), -1, 'from above the roof');
  const halves = [block(-10, 0, 0, 8, -60, -40), block(0.2, 10, 0, 8, -60, -40)];
  assert.equal(seen(halves, at(0, 0, -90)), -1, 'a gap between two buildings');
});

test('nothing hidden has a point the eye can reach, over random houses and boxes', () => {
  let s = 7;
  const rnd = (a, b) => a + (b - a) * ((s = (s * 16807) % 2147483647) / 2147483647);
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  const [eye, point] = [new THREE.Vector3(), new THREE.Vector3()];
  let hidden = 0;
  for (let i = 0; i < 4000; i++) {
    const [x, z, w, d] = [rnd(-30, 30), rnd(-60, -30), rnd(4, 15), rnd(4, 15)];
    const h = block(x - w, x + w, -1, rnd(4, 12), z - d, z + d);
    const [bx, bz, r] = [rnd(-60, 60), rnd(-140, -60), rnd(0.3, 4)];
    const b = block(bx - r, bx + r, 0, rnd(1, 4), bz - r, bz + r);
    eye.set(rnd(-10, 10), rnd(1, 6), 0);
    if (hiddenBehind([h], eye.x, eye.y, eye.z, b) < 0) continue;
    hidden++;
    const solid = new THREE.Box3(new THREE.Vector3(h.minX, h.minY, h.minZ), new THREE.Vector3(h.maxX, h.maxY, h.maxZ));
    for (let k = 0; k < 20; k++) {
      point.set(rnd(b.minX, b.maxX), rnd(b.minY, b.maxY), rnd(b.minZ, b.maxZ));
      ray.origin.copy(eye);
      ray.direction.copy(point).sub(eye).normalize();
      assert.ok(ray.intersectBox(solid, hit) && hit.distanceTo(eye) < point.distanceTo(eye), 'a point of a hidden box is in view');
    }
  }
  assert.ok(hidden > 200, `${hidden} hidden boxes tried`);
});

test('in the traffic: the far crowd behind a building goes and comes back, and no actor outgrows the box it is judged by', async () => {
  await withTraffic((traffic) => {
    // A wall across the whole view, 20 m ahead of a camera on Thames Street that looks north.
    const wall = block(-400, 400, -20, 60, -50, -46);
    const tiers = createDistanceTiers(traffic.tieredSkins, [wall]);
    tiers.addActors(traffic.group);
    const camera = new THREE.PerspectiveCamera(50);
    camera.position.set(-105, 2, -26);
    const before = new Map();
    traffic.group.traverse((o) => o.isMesh && before.set(o, o.layers.mask));
    tiers.update(camera);
    assert.ok(tiers.hidden() > 20, `${tiers.hidden()} hidden`);
    const at = new THREE.Vector3();
    traffic.group.traverse((o) => {
      if (!o.isMesh || o.layers.mask) return;
      o.getWorldPosition(at);
      if (at.distanceTo(camera.position) < DRAW_RULES.tiers[0].fromM * 0.9) assert.fail(`${o.name} is left out at ${at.distanceTo(camera.position).toFixed(0)} m`);
    });
    tiers.update(camera, true);
    assert.equal(tiers.hidden(), 0);
    before.forEach((mask, mesh) => assert.equal(mesh.layers.mask, mask, `${mesh.name} did not come back`));
    for (const mode of ['pre-race', 'race']) {
      traffic.setTrialMode?.(mode);
      for (let i = 1; i <= 900; i++) {
        traffic.update(1 / 30, i / 30, 0, false);
        if (i % 90 === 0) assert.deepEqual(tiers.outgrown(), [], `${mode}, ${i / 30} s`);
      }
    }
    tiers.dispose();
  });
});
