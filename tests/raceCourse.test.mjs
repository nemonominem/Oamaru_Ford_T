// A-031: Thames Street is 40 m from front to front, the Race course through it is roped off to the width it had. The rope bars the
// car on both crash engines, nobody stands on the wrong side of it, and outside the Race none of it is there.
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSE, COURSE_ROPES, COURSE_BALES, COURSE_ROPE_LABEL, courseCrowdX, raceCourseSolids } = await import('../src/sim/raceCourse.ts');
const { MAIN_LINE_Z } = await import('../src/sim/railway.ts');
const { THAMES_CENTRE_X, THAMES_KERB, behindKerb } = await import('../src/sim/thamesStreet.ts');
const { getActiveWorldColliders, SIDE_STREET_BLOCKADES, blockadeLocalToWorld, blockadeOpenDrayPose } = await import('../src/sim/terrain.ts');
const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { loadRapier, createRapierWorld } = await import('../src/sim/contacts/rapierWorld.ts');
const { tickCarAndContacts } = await import('../src/sim/contacts/contactWorld.ts');
const { COAST, ENV } = await import('../tools/contactTrial/scenes.mjs');
await loadRapier();

const solidAt = (solids, x, z) => solids.some((c) => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ);

test('A-031: the fronts of Thames Street stand two chains apart', () => {
  const wide = behindKerb('east', 3.5) - behindKerb('west', 3.5);
  assert.ok(Math.abs(wide - 40.23) < 0.3, `${wide} m`);
});

test('A-031: both ropes run without a gap but at the railway, in the Race only', () => {
  const race = getActiveWorldColliders('race');
  const [w, e] = [THAMES_CENTRE_X - COURSE.half, THAMES_CENTRE_X + COURSE.half];
  const atRails = (z) => Math.abs(z - MAIN_LINE_Z) < 2 - COURSE.solidM / 2;
  for (let z = -139.9; z <= 9; z += 0.1) assert.equal(solidAt(race, w, z), !atRails(z), `west rope at z ${z.toFixed(1)}`);
  for (let z = -155.9; z <= -7.6; z += 0.1) assert.equal(solidAt(race, e, z), !atRails(z), `east rope at z ${z.toFixed(1)}`);
  for (let x = w; x <= e; x += 0.1) assert.ok(solidAt(race, x, 12), `the south barricade is open at x ${x.toFixed(1)}`);
  assert.equal(getActiveWorldColliders('pre-race').filter((c) => c.label?.startsWith('Race course')).length, 0);
  assert.equal(raceCourseSolids().length, COURSE_ROPES.length + COURSE_BALES.length);
});

test('A-031: the crowd stands between rope and kerb', () => {
  assert.ok(courseCrowdX('west') < THAMES_CENTRE_X - COURSE.half - 1 && courseCrowdX('west') > THAMES_KERB.west);
  assert.ok(courseCrowdX('east') > THAMES_CENTRE_X + COURSE.half + 1 && courseCrowdX('east') < THAMES_KERB.east);
});

test('A-031: outside the Race the carts of the opened barricades stand by the kerb, not in the way', () => {
  SIDE_STREET_BLOCKADES.forEach((blk, idx) => {
    if (!blk.kerbHalf) return;
    const pose = blockadeOpenDrayPose(blk, idx);
    const { x } = blockadeLocalToWorld(blk, pose.localX, pose.localZ);
    const inStreet = blk.kerbHalf - Math.abs(x - THAMES_CENTRE_X);
    assert.ok(inStreet > 1 && inStreet < 3.5, `${blk.id}: ${inStreet.toFixed(1)} m from the kerb`);
  });
});

for (const [name, make] of [['built-in', () => null], ['Rapier', createRapierWorld]])
  test(`A-031: no car gets through the rope, ${name} rules`, () => {
    for (const [side, yaw] of [[-1, -Math.PI / 2], [1, Math.PI / 2], [-1, -0.6], [1, 0.6]]) {
      for (const z of [-80, -120, -30]) {
        const world = make();
        const car = createInitialVehicleState({ bestLapSec: null });
        Object.assign(car, { x: THAMES_CENTRE_X, z, yaw, vx: Math.sin(yaw) * 18, vz: Math.cos(yaw) * 18, speedMps: 18, engineRunning: true });
        let far = 0;
        for (let i = 0; i < 300; i++) {
          tickCarAndContacts(world, car, [], {}, (mover) => stepVehiclePhysics(car, { ...COAST }, 'standard', ENV, 1 / 120, 'race', false, mover));
          far = Math.max(far, (car.x - THAMES_CENTRE_X) * side);
        }
        world?.dispose();
        assert.ok(far > 4, `it never reached the rope (${far.toFixed(1)} m)`);
        assert.ok(far < COURSE.half, `${COURSE_ROPE_LABEL} crossed: the car's middle came ${far.toFixed(1)} m out at z ${z}, yaw ${yaw.toFixed(1)}`);
      }
    }
  });
