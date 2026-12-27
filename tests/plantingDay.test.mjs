// H-068: the tree guards of Thames Street are solid from the day the trees are planted, on both kinds of crash rules.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { COAST, ENV, drive } = await import('../tools/contactTrial/scenes.mjs');
const { loadRapier, createRapierWorld } = await import('../src/sim/contacts/rapierWorld.ts');
const { getAllPropColliders, getStandingPropColliders, setPropDay } = await import('../src/sim/propColliders.ts');
const { STREET_TREES, THAMES_STREET_PLANTED_DAY: DAY } = await import('../src/sim/vegetation.ts');
const { carPenetration } = await import('../src/sim/carFootprint.ts');
await loadRapier();

const tree = STREET_TREES.find((t) => t.x < -104 && t.z === 40.5);
const inGuard = (car) => carPenetration(car, { kind: 'circle', x: tree.x, z: tree.z, r: 0.53 }).depth;
const engines = [['built-in', () => null], ['rapier', createRapierWorld]];
/** Along the footpath towards a guard, or standing where one will be. */
const go = (make, dayOfYear, at, each, secs = 3) => {
  const world = make();
  try {
    return drive(world, { at, env: { ...ENV, dayOfYear }, controls: COAST, secs, each }).end;
  } finally {
    world?.dispose();
  }
};

test('the list of what stands changes on that day and only then', () => {
  setPropDay(DAY - 1);
  const before = getStandingPropColliders();
  setPropDay(45);
  assert.equal(getStandingPropColliders(), before, 'the same list all through the days before');
  setPropDay(DAY);
  assert.equal(getStandingPropColliders().length - before.length, STREET_TREES.length);
  assert.equal(getStandingPropColliders().length, getAllPropColliders().length);
});

for (const [name, make] of engines) {
  test(`${name}: the day before a car rolls over the empty place, from that day it is stopped by the guard`, () => {
    const at = { x: tree.x, z: tree.z - 6, yaw: 0, mph: 12 };
    const before = go(make, DAY - 1, at);
    assert.ok(before.z > tree.z + 1, `day before: got to z ${before.z.toFixed(2)}, tree at ${tree.z}`);
    let deepest = 0;
    const after = go(make, DAY, at, (car) => { deepest = Math.max(deepest, inGuard(car)); });
    assert.ok(after.z < tree.z - 1, `that day: got to z ${after.z.toFixed(2)}, tree at ${tree.z}`);
    assert.ok(deepest < 0.03, `${deepest.toFixed(3)} m inside the guard`);
  });

  test(`${name}: a car standing where a tree is planted is put clear of the guard and not thrown`, () => {
    for (const [dx, dz] of [[0, 0], [0.5, 0.8], [-0.6, -1.4]]) {
      setPropDay(DAY - 1); // the date is moved in the menu while the car stands there
      let fastest = 0;
      let left = 1;
      const end = go(make, DAY, { x: tree.x + dx, z: tree.z + dz, yaw: 0, mph: 0 }, (car) => {
        fastest = Math.max(fastest, Math.hypot(car.vx, car.vz));
        left = inGuard(car);
      });
      const moved = Math.hypot(end.x - tree.x - dx, end.z - tree.z - dz);
      assert.ok(left === 0 && moved > 0 && moved < 3 && fastest < 0.5, `from ${dx}, ${dz}: ${left.toFixed(3)} m in, moved ${moved.toFixed(2)} m, up to ${fastest.toFixed(1)} m/s`);
    }
  });
}
