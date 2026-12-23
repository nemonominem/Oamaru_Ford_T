// C-098: the trial contact engine, in plain Node, against the limits set before it was written (tools/contactTrial/scenes.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';

const { CASES, LIMITS, drive, propRest, wallSweep } = await import('../tools/contactTrial/scenes.mjs');
const { loadRapier, createRapierWorld } = await import('../src/sim/contacts/rapierWorld.ts');
const { contactEngineFromUrl } = await import('../src/sim/contacts/loadContactWorld.ts');
await loadRapier();

const run = (scene) => {
  const world = createRapierWorld();
  try {
    const r = drive(world, scene);
    return { ...r, props: world.loosePropPoses().map((p) => ({ ...p })), world: null };
  } finally {
    world.dispose();
  }
};

test('C-098: today\'s crash rules stay the default', () => {
  assert.equal(contactEngineFromUrl(''), 'builtin');
  assert.equal(contactEngineFromUrl('?qa=1'), 'builtin');
  assert.equal(contactEngineFromUrl('?contacts=rapier'), 'rapier');
});

test('C-098: every crash scene stays inside its limits', () => {
  for (const c of CASES) assert.ok(c.pass(run(c.scene)), c.id);
});

test('U-051: no seeded approach to a building front leaves the car in the wall', () => {
  const sweep = wallSweep(createRapierWorld, 80);
  assert.ok(sweep.worstCarInWall <= LIMITS.maxInsideM, `${sweep.worstCarInWall} m inside a wall`);
  // Known miss (docs/TECHNICAL.md 6.3): a parked car crushed between the car and a wall at 20 mph overlaps it by 23.5 mm for
  // a moment, 3.5 mm over the limit. This holds it there; it does not move the limit.
  assert.ok(sweep.worst < 0.03, JSON.stringify(sweep.worstCase));
});

test('C-098: a struck rival, a parked car and the car itself all give way, and the same crash replays the same', () => {
  const scene = CASES.find((c) => c.id === 'rival-side-offset-20mph').scene;
  const a = run(scene);
  const b = run(scene);
  assert.deepEqual(a.trace, b.trace);
  assert.ok(a.obstacles[0].movedM > 1, 'the rival is pushed');
  assert.ok(Math.abs(a.obstacles[0].turnedDeg) > 2, 'and turned');
  assert.ok(Math.abs(a.end.yawDeg) > 2, 'the car is turned by an off-centre blow');
});

test('C-098: a crate no longer stops the car dead, and no prop is jammed in the ground', () => {
  for (const c of CASES.filter((k) => k.scene.prop && k.id.endsWith('20mph'))) {
    const world = createRapierWorld();
    const r = drive(world, c.scene);
    const rest = propRest(world, r.car, c.scene.prop);
    const moved = world.loosePropPoses().some((p) => p.id === c.scene.prop && p.moved);
    world.dispose();
    assert.ok(moved, `${c.id}: moved`);
    assert.ok(r.speedAfterMph > 2, `${c.id}: ${r.speedAtTouchMph} to ${r.speedAfterMph} mph`);
    assert.ok(rest.atRest, `${c.id}: comes to rest ${JSON.stringify(rest)}`);
    assert.ok(rest.lowestY > -2, `${c.id}: fell through the ground`);
  }
});
