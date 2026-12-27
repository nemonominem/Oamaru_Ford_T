// C-231: a street may lie at an angle. Whatever is asked about a rectangle in its frame has the same answer as the same rectangle in a
// street along the axes, asked about the same place.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const F = await import('../src/sim/streetFrame.ts');
const { TOWN_PLACE, toGame, PLAN_FRONT_HALF } = await import('../src/sim/townPlan.ts');
const { carPenetration, solidFootprint } = await import('../src/sim/carFootprint.ts');
const { ROAD_RIBBON_SPECS, FOOTPATH_RECTS, WORLD_COLLIDERS } = await import('../src/sim/terrain.ts');

const frame = F.streetFrame(TOWN_PLACE.corner, TOWN_PLACE.thamesLeanDeg);
const straight = { minX: -124.1, maxX: -104, minZ: -200, maxZ: -150 };
const slanting = { ...straight, frame };
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} and ${b}`);
const places = [];
for (let x = -130; x <= -98; x += 1.7) for (let z = -206; z <= -144; z += 2.3) places.push([x, z]);

test('there and back is the same place, and the frame is the one of the town plan', () => {
  for (const [x, z] of places) {
    const [wx, wz] = [F.worldX(frame, x, z), F.worldZ(frame, x, z)];
    near(F.localX(frame, wx, wz), x, 'x');
    near(F.localZ(frame, wx, wz), z, 'z');
  }
  const [cx, cz] = [TOWN_PLACE.corner.x, TOWN_PLACE.corner.z];
  const plan = toGame('thames', PLAN_FRONT_HALF, 97);
  near(F.worldX(frame, cx + PLAN_FRONT_HALF, cz - 97), plan.x, 'x of the plan');
  near(F.worldZ(frame, cx + PLAN_FRONT_HALF, cz - 97), plan.z, 'z of the plan');
});

test('inside, distance and way out are the same in a slanting street', () => {
  for (const [x, z] of places) {
    const [wx, wz] = [F.worldX(frame, x, z), F.worldZ(frame, x, z)];
    assert.equal(F.rectHas(slanting, wx, wz, 0.5), F.rectHas(straight, x, z, 0.5), `${x}, ${z}`);
    near(F.rectDistSq(slanting, wx, wz), F.rectDistSq(straight, x, z), 'distance');
    const [a, b] = [F.pushOut(straight, x, z, 0.65), F.pushOut(slanting, wx, wz, 0.65)];
    assert.equal(a === null, b === null);
    if (!a) continue;
    near(b.x, F.worldX(frame, a.x, a.z), 'way out, x');
    near(b.z, F.worldZ(frame, a.x, a.z), 'way out, z');
    near(Math.hypot(b.along.x, b.along.z), 1, 'along the wall');
  }
});

test('a car is pushed out of a slanting wall square to it, as deep as out of a straight one', () => {
  for (const yaw of [0, 0.4, 1.9]) {
    const car = { x: -103.4, z: -170, yaw, vehicle: 'model-t' };
    const there = { x: F.worldX(frame, car.x, car.z), z: F.worldZ(frame, car.x, car.z), yaw: yaw + frame.yaw, vehicle: 'model-t' };
    const [a, b] = [carPenetration(car, solidFootprint(straight)), carPenetration(there, solidFootprint(slanting))];
    assert.ok(a.depth > 0);
    near(b.depth, a.depth, 'depth');
    near(b.nx, a.nx * frame.cos - a.nz * frame.sin, 'push, x');
    near(b.nz, a.nx * frame.sin + a.nz * frame.cos, 'push, z');
  }
});

test('nothing in the game lies at an angle yet', () => {
  for (const r of [...ROAD_RIBBON_SPECS, ...FOOTPATH_RECTS, ...WORLD_COLLIDERS]) assert.equal(r.frame, undefined);
});
