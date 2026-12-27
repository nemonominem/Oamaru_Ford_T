// C-098: the Rapier contact world, in plain Node, against the limits set before it was written (tools/contactTrial/scenes.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';

const { CASES, COAST, ENV, LIMITS, drive, insideStatics, propRest, wallSweep } = await import('../tools/contactTrial/scenes.mjs');
const { loadRapier, createRapierWorld } = await import('../src/sim/contacts/rapierWorld.ts');
const { contactEngineFromUrl } = await import('../src/sim/contacts/loadContactWorld.ts');
const { tickCarAndContacts } = await import('../src/sim/contacts/contactWorld.ts');
const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { TROOPERS_MEMORIAL } = await import('../src/sim/troopersMemorial.ts');
const { VEHICLE_SPECS } = await import('../src/sim/vehicles/vehicleSpecs.ts');
const { KEEPER_POST, MAIN_LINE_Z } = await import('../src/sim/railway.ts');
const { carPenetration } = await import('../src/sim/carFootprint.ts');
const MODEL_T_FOOTPRINT = VEHICLE_SPECS['model-t'].footprint;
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

test('C-098: Rapier is the default, the built-in rules are the way back', () => {
  assert.equal(contactEngineFromUrl(''), 'rapier');
  assert.equal(contactEngineFromUrl('?qa=1'), 'rapier');
  assert.equal(contactEngineFromUrl('?contacts=builtin'), 'builtin');
});

test('C-098: Rapier may take over at any moment of a crash: no jump, nobody left inside anything', () => {
  // The car drives on the built-in rules until Rapier has loaded, so the change can fall before, during or after a hit.
  for (const id of ['facade-15mph-30deg', 'pinned-parked-car-25mph', 'rival-side-offset-20mph', 'dray-tail-15mph', 'prop-sacktruck-harbour-20mph']) {
    const scene = CASES.find((c) => c.id === id).scene;
    const hit = Math.round(drive(null, scene).firstTouchS * 120);
    for (const atTick of [0, hit - 5, hit, hit + 1, hit + 20, hit + 90]) {
      const world = createRapierWorld();
      let last = null;
      let jump = 0;
      let left = 0;
      const { inside } = drive(null, {
        ...scene,
        swap: { atTick, make: () => world },
        each: (car, obs, i) => {
          const speed = Math.max(Math.hypot(car.vx, car.vz), last?.speed ?? 0);
          if (last && i >= atTick) jump = Math.max(jump, Math.hypot(car.x - last.x, car.z - last.z) - speed / 120);
          if (i > atTick + 30) left = Math.max(left, insideStatics(car, 'pre-race', true).depth);
          last = { x: car.x, z: car.z, speed };
        },
      });
      world.dispose();
      assert.ok(jump < 0.04, `${id}, change at tick ${atTick} (hit ${hit}): the car jumped ${jump.toFixed(3)} m`);
      assert.ok(left <= LIMITS.maxInsideM, `${id}, change at tick ${atTick}: ${left.toFixed(3)} m inside a wall afterwards (worst ${inside})`);
    }
  }
});

test('C-098: a prop put back by restore() is solid again', () => {
  const scene = CASES.find((c) => c.id === 'prop-sacktruck-harbour-20mph').scene;
  const world = createRapierWorld();
  const crate = () => ({ ...world.loosePropPoses().find((p) => p.id === 'obs-sacktruck-harbour') });
  drive(world, CASES.find((c) => c.id === 'facade-15mph-30deg').scene); // long enough for the untouched props to fall asleep
  const before = world.capture();
  for (const go of ['first', 'second', 'third']) {
    assert.equal(crate().moved, false, `${go} run: the crate is home`);
    drive(world, scene);
    assert.ok(crate().moved, `${go} run: the car went through the crate`);
    world.restore(before);
  }
  world.dispose();
});

test('C-098: a contact world that breaks down hands the car back unharmed', () => {
  const broken = { beginTick: () => {}, moveCar: () => { throw new Error('gone'); } };
  let world = broken;
  let failed = 0;
  const car = createInitialVehicleState({ bestLapSec: null });
  Object.assign(car, { x: -60, z: 2, yaw: Math.PI / 2, vx: 5, speedMps: 5, engineRunning: true });
  for (let i = 0; i < 120; i++)
    tickCarAndContacts(world, car, [], {}, (mover) => stepVehiclePhysics(car, { ...COAST }, 'standard', ENV, 1 / 120, 'pre-race', false, mover), () => {
      failed += 1;
      world = null;
    });
  assert.equal(failed, 1);
  assert.ok(car.x > -57 && Number.isFinite(car.z), `drives on: x ${car.x}`);
  assert.throws(() => tickCarAndContacts(broken, car, [], {}, (m) => m.moveCar()), /gone/);
});

test('C-161: an animal walking on behind a standing car does not press it into the memorial, but still moves it in the open', () => {
  const { x, z: middle, half } = TROOPERS_MEMORIAL;
  const start = middle - half - MODEL_T_FOOTPRINT.front - 0.02;
  // The race horse as the traffic hands it over; the second time the street ahead of the car is empty.
  const walkOn = (z) => {
    const world = createRapierWorld();
    const car = createInitialVehicleState({ bestLapSec: null });
    Object.assign(car, { x, z, yaw: 0 });
    const animal = { x, z: z - 3.2, vx: 0, vz: 1.4, radius: 0.9, kind: 'animal', actorType: 'race-animal', actorIdx: 0, restitution: 0.8 };
    let [touches, inWall] = [0, 0];
    for (let i = 0; i < 360; i++) {
      tickCarAndContacts(world, car, [animal], { strikeActor: () => (touches += 1) }, (mover) =>
        stepVehiclePhysics(car, { ...COAST }, 'standard', ENV, 1 / 120, 'race', false, mover));
      animal.z += animal.vz / 120;
      inWall = Math.max(inWall, insideStatics(car, 'race', true).depth);
    }
    world.dispose();
    return { touches, inWall, movedM: car.z - z };
  };
  const pinned = walkOn(start);
  assert.ok(pinned.touches > 10, `the animal reached the car: ${pinned.touches} touches`);
  assert.ok(pinned.inWall <= LIMITS.maxInsideM, `${pinned.inWall.toFixed(3)} m inside the memorial`);
  const open = walkOn(start - 14);
  assert.ok(open.movedM > 0.3 && open.inWall === 0, `in the open it gives way: ${JSON.stringify(open)}`);
});

test('C-178: the crossing keeper does not press a car that steers at him, beside a moving train, into the wagon', () => {
  const box = { halfWidth: 1.08, front: 2.665, rear: 2.665 };
  for (const throttleInput of [0, 1])
    for (const vz of [0.5, 1]) {
      const world = createRapierWorld();
      const car = createInitialVehicleState({ bestLapSec: null });
      // As it came about in a race (rammer, seed 1914): running along between the second wagon and the keeper at his post.
      Object.assign(car, { x: KEEPER_POST.x - 0.94, z: -106.16, yaw: -4.624, vx: 5.01, vz, yawRate: 1.17, speedMps: 5.01, engineRunning: true });
      const wagon = { x: KEEPER_POST.x - 0.76, z: MAIN_LINE_Z, yaw: Math.PI / 2, vx: 6, vz: 0, radius: 3, kind: 'vehicle', restitution: 0.2, box };
      const keeper = { ...KEEPER_POST, radius: 0.44, kind: 'pedestrian', restitution: 0.92 };
      const met = new Set();
      let inWagon = 0;
      for (let i = 0; i < 120; i++) {
        tickCarAndContacts(world, car, [keeper, wagon], { onTouch: (o) => met.add(o), strikeActor: () => {} }, (mover) => {
          stepVehiclePhysics(car, { ...COAST, steer: 1, throttleInput }, 'standard', ENV, 1 / 120, 'race', false, mover);
          wagon.x += wagon.vx / 120;
        });
        inWagon = Math.max(inWagon, carPenetration(car, { kind: 'box', x: wagon.x, z: wagon.z, yaw: wagon.yaw, shape: box }).depth);
      }
      world.dispose();
      assert.equal(met.size, 2, 'the car met the keeper and the wagon');
      assert.ok(inWagon <= LIMITS.maxInsideM, `${inWagon.toFixed(3)} m inside the wagon (throttle ${throttleInput}, ${vz} m/s towards it)`);
    }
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
