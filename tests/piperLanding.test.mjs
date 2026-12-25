// U-063: the knocked-down bagpiper never lies inside a crate, a post, a wall or the car.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { chooseFallSpot, chooseRecoverySpot, lyingFootprint, lyingClearOfProps, PIPER_LYING } = await import(
  '../src/sim/piperLanding.ts'
);
const { carPenetration } = await import('../src/sim/carFootprint.ts');
const { ROAD_OBSTRUCTIONS, getActiveWorldColliders } = await import('../src/sim/terrain.ts');
const { getStaticPropCollidersNear } = await import('../src/sim/propColliders.ts');

/** Same rule as oamaruTraffic.ts figureSpotIsFree: walls (pre-race) and declared prop colliders. */
function worldIsFree(x, z, r) {
  for (const b of getActiveWorldColliders('pre-race')) {
    if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return false;
  }
  for (const c of getStaticPropCollidersNear(x, z, r + 0.6)) {
    if (Math.hypot(c.x - x, c.z - z) < c.radius + r) return false;
  }
  return true;
}

const circlesFree = (circles, props) =>
  circles.every((c) => props.every((p) => Math.hypot(p.x - c.x, p.z - c.z) >= p.r + c.r));

test('the lying footprint covers the body from the feet along the head direction', () => {
  const c = lyingFootprint(0, 0, 0);
  assert.equal(c.length, 4);
  assert.ok(c[0].z > 0 && c[0].z < 0.3, 'first circle near the feet');
  assert.ok(Math.abs(c[3].z + c[3].r - PIPER_LYING.length) < 0.15, 'last circle reaches the head');
  for (const k of c) assert.ok(Math.abs(k.x) < 1e-9);
});

test('a crate 2 m out in the push direction: he lands clear of it, not inside it (Gilles 19 Dec)', () => {
  const car = { x: 0, z: 0, yaw: 0, vehicle: 'model-t' };
  // Piper hit dead ahead of the car; crate where the old code put his body.
  const crate = { x: 0, z: 2.6, r: 0.68 };
  const isFree = (x, z, r) => Math.hypot(crate.x - x, crate.z - z) >= crate.r + r;
  const fall = chooseFallSpot(car, 0, 1.6, isFree);
  const body = lyingFootprint(fall.x, fall.z, fall.headA);
  assert.ok(circlesFree(body, [crate]), 'lying body clear of the crate');
  for (const c of body) {
    assert.equal(carPenetration(car, { kind: 'circle', x: c.x, z: c.z, r: c.r }).depth, 0, 'clear of the car');
  }
  assert.equal(fall.inPlace, false);
  // The old placement (1.95 m along the push direction) overlapped the crate.
  const old = lyingFootprint(0, 1.95, 0);
  assert.equal(circlesFree(old, [crate]), false, 'the test crate sits where the old landing put him');
});

test('the yaw lays the body along headA (pivot rotated about x by a negative angle lies along local -z)', () => {
  const fall = chooseFallSpot({ x: 5, z: 5, yaw: 1, vehicle: 'model-t' }, 5 + Math.sin(1) * 1.8, 5 + Math.cos(1) * 1.8, () => true);
  // Local -z after a group yaw: (-sin yaw, -cos yaw) must equal the head direction.
  assert.ok(Math.abs(-Math.sin(fall.yaw) - Math.sin(fall.headA)) < 1e-9);
  assert.ok(Math.abs(-Math.cos(fall.yaw) - Math.cos(fall.headA)) < 1e-9);
  assert.ok(Math.abs(fall.headA - 1) < 1e-9, 'open ground: straight along the push direction');
});

test('boxed in on every side: he falls where he stood instead of into a prop', () => {
  const car = { x: 0, z: 0, yaw: 0, vehicle: 'model-t' };
  const fall = chooseFallSpot(car, 0, 1.9, () => false);
  assert.equal(fall.inPlace, true);
  assert.equal(fall.x, 0);
  assert.equal(fall.z, 1.9);
});

test('every road crate, sawhorse, churn and barrow: hit from any side at 5-15 mph he lies clear of props and walls', () => {
  let cases = 0;
  let inPlace = 0;
  for (const o of ROAD_OBSTRUCTIONS) {
    for (let k = 0; k < 8; k++) {
      // Car 2.2 m from the obstruction, the piper between them, hit towards the obstruction.
      const a = (k * Math.PI) / 4;
      const car = { x: o.x - Math.sin(a) * 2.6, z: o.z - Math.cos(a) * 2.6, yaw: a, vehicle: 'model-t' };
      const px = o.x - Math.sin(a) * 1.0;
      const pz = o.z - Math.cos(a) * 1.0;
      const fall = chooseFallSpot(car, px, pz, worldIsFree);
      cases++;
      if (fall.inPlace) {
        inPlace++;
        continue;
      }
      assert.ok(lyingClearOfProps(fall.x, fall.z, fall.headA, worldIsFree), `${o.id} at ${k * 45} deg`);
    }
  }
  assert.ok(inPlace <= cases * 0.1, `fell in place ${inPlace} of ${cases} times`);
});

test('the recovery jump lands on a free spot 3 m from the car, turning away from a crate', () => {
  const car = { x: 0, z: 0, yaw: 0, vehicle: 'model-t' };
  const crate = { x: 0, z: 3, r: 0.68 };
  const isFree = (x, z, r) => Math.hypot(crate.x - x, crate.z - z) >= crate.r + r;
  const up = chooseRecoverySpot(car, 0, 1.9, isFree);
  assert.equal(up.moved, true);
  assert.ok(Math.abs(Math.hypot(up.x, up.z) - 3) < 1e-9);
  assert.ok(isFree(up.x, up.z, 0.36));
  const stuck = chooseRecoverySpot(car, 0, 1.9, () => false);
  assert.deepEqual(stuck, { x: 0, z: 1.9, moved: false });
});
