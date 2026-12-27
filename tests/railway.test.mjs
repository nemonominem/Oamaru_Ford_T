// C-026 part 2: main line, level crossings, timetable and train (src/sim/railway.ts). Pure checks under Node.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const R = await import('../src/sim/railway.ts');
const { harbourRailAt, HARBOUR_RAIL_S_QUAY } = await import('../src/sim/harbourRail.ts');
const T = await import('../src/sim/terrain.ts');

const FAR = { x: 0, z: 100 };
const DT = 1 / 120;
/** Steps the railway for `sec` seconds and returns the ids of the trains that ran. */
function run(railway, sec, input, onTick) {
  const seen = [];
  let last = null;
  for (let i = 0; i < sec / DT; i++) {
    railway.step(DT, { car: FAR, ...input });
    const t = railway.train();
    if (t && t !== last) seen.push(t.movement.id);
    last = t;
    onTick?.(t, i * DT);
  }
  return seen;
}

test('C-026: the main line and the harbour link are continuous, and the link joins both lines', () => {
  for (const path of [R.MAIN_LINE, R.HARBOUR_LINK]) {
    const pts = path.points(0.25);
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 0.26, `gap at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`);
      assert.ok(a.tx * b.tx + a.tz * b.tz > 0.99, `kink at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`);
    }
  }
  const linkStart = R.HARBOUR_LINK.at(0);
  const nearMain = Math.min(...R.MAIN_LINE.points(0.25).map((p) => Math.hypot(p.x - linkStart.x, p.z - linkStart.z)));
  assert.ok(nearMain < 0.2, `link starts ${nearMain.toFixed(2)} m from the main line`);
  const linkEnd = R.HARBOUR_LINK.at(1e6);
  const quay = harbourRailAt(HARBOUR_RAIL_S_QUAY);
  assert.ok(Math.hypot(linkEnd.x - quay.x, linkEnd.z - quay.z) < 0.05, 'link does not reach the quay rails');
});

test('C-026: the track clears every building, crosses Thames and Severn on the level, and both ends leave the map', () => {
  for (const p of R.MAIN_LINE.points(0.5)) {
    for (const b of T.WORLD_COLLIDERS) {
      const inside = p.x > b.minX - 1.4 && p.x < b.maxX + 1.4 && p.z > b.minZ - 1.4 && p.z < b.maxZ + 1.4;
      assert.ok(!inside, `track at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} meets ${b.label}`);
    }
    assert.ok(!T.isOnFootpath(p.x, p.z), `track on the raised footpath at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  }
  for (const c of R.createRailway().crossings) {
    const p = R.MAIN_LINE.at(c.s);
    assert.ok(Math.abs(p.x - c.x) < 0.01 && Math.abs(p.z - c.z) < 0.01, `${c.id}: arc length off`);
    assert.equal(T.getTerrainHeightAndSurface(c.x, c.z).surface, 'macadam');
  }
  const edge = T.WORLD_EDGE;
  for (const s of [0, 1e6]) {
    const p = R.MAIN_LINE.at(s);
    assert.ok(p.x < edge.minX || p.z < edge.minZ, `line ends inside the drivable map at ${p.x}, ${p.z}`);
  }
  const onLine = [-104.7, -60, 0, 60].every((x) => R.isNearRailway(x, R.MAIN_LINE_Z + 0.5));
  assert.ok(onLine && !R.isNearRailway(0, -110) && !T.checkTussockPlacement(0, -104.5).valid, 'grass on the track');
});

test('C-026: 12 to 16 weekday movements, lighter Saturday, busier afternoon, no Sunday trains (H-037)', () => {
  const week = R.movementsOn('Tuesday');
  const sat = R.movementsOn('Saturday');
  assert.ok(week.length >= 12 && week.length <= 16, `${week.length} weekday movements`);
  assert.ok(sat.length < week.length && sat.length > 0);
  assert.equal(R.movementsOn('Sunday').length, 0);
  const between = (a, b) => week.filter((m) => m.hour >= a && m.hour < b).length;
  assert.ok(between(12, 18) > between(6, 12), 'afternoon is not busier');
  assert.deepEqual(run(R.createRailway(), 900, { hour: 14, weekday: 'Sunday' }), []);
});

test('C-026: trains follow the timetable: same trains every run, never more often than the table allows', () => {
  const input = { hour: 14, weekday: 'Saturday' };
  // 450 s covers the three hours from 13:00 to 16:00 once.
  const once = run(R.createRailway(), 450, input);
  assert.deepEqual(once, run(R.createRailway(), 450, input));
  assert.deepEqual([...once].sort(), ['yard-in-pm', 'yard-out-pm']);
  // It passes Thames Street at its own hour on the railway clock.
  const railway = R.createRailway();
  let passedAt = null;
  run(railway, 300, input, (t) => {
    if (t && passedAt === null && (railway.crossings[0].s - t.s) * t.dir <= 0) passedAt = railway.clock();
  });
  assert.ok(Math.abs(passedAt - 15.25) < 0.02, `15:15 train passed at ${passedAt}`);
  // Nothing is launched for hours skipped in the menu.
  const jump = R.createRailway();
  jump.step(DT, { hour: 10, weekday: 'Saturday', car: FAR });
  jump.step(DT, { hour: 20, weekday: 'Saturday', car: FAR });
  assert.equal(jump.train(), null);
});

test('C-026: the road closes before the train and opens after the last wagon, in both directions', () => {
  for (const id of ['goods-pm', 'goods-up']) {
    const railway = R.createRailway();
    assert.ok(railway.runForQa(id, 150));
    const c = railway.crossings[0];
    let closedAt = null;
    let arrivedAt = null;
    let openedAt = null;
    for (let t = 0; t < 90; t += DT) {
      railway.step(DT, { hour: 12, weekday: 'Tuesday', car: FAR });
      const onRoad = railway.vehicles().some((v) => Math.abs(v.x - c.x) < v.box.front + 7.5);
      if (c.closed && closedAt === null) closedAt = t;
      if (onRoad) {
        arrivedAt ??= t;
        assert.ok(c.closed, `${id}: road open with the train on it`);
      }
      if (closedAt !== null && !c.closed && openedAt === null) openedAt = t;
    }
    assert.ok(arrivedAt - closedAt > 10 && arrivedAt - closedAt < 16, `${id}: closed ${(arrivedAt - closedAt).toFixed(1)} s before`);
    assert.ok(openedAt - closedAt < 28, `${id}: held ${(openedAt - closedAt).toFixed(1)} s`);
  }
});

test('C-026: a road user stops short of the closed crossing; one too close clears the rails instead', () => {
  const railway = R.createRailway();
  railway.runForQa('goods-pm', 60);
  const c = railway.crossings[0];
  for (const [dirZ, nose, v0] of [[1, 2, 9], [-1, 3.4, 3], [1, 1, 6]]) {
    let z = c.z - dirZ * 45;
    let v = v0;
    for (let t = 0; t < 25; t += DT) {
      const cap = R.crossingHoldSpeed(railway.crossings, c.x + 2, z, dirZ, v, nose);
      v += ((cap === null ? v0 : Math.min(v0, cap)) - v) * (1 - Math.exp(-4.5 * DT));
      z += dirZ * v * DT;
    }
    const noseGap = (c.z - z) * dirZ - nose;
    assert.ok(noseGap > 5 && noseGap < 7.5, `nose stops ${noseGap.toFixed(2)} m from the track`);
  }
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z - 9, 1, 9, 2), null, 'stops on the rails');
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z + 9, 1, 5, 2), null, 'held after the crossing');
  // Rammed over the stop line while waiting: he stands there instead of driving off into the train.
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z - 7, 1, 0, 2), 0, 'pushed over the line, he drives on');
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z - 3.8, 1, 0, 2), null, 'held with his nose on the rails and the train still coming');
  while (!c.trainHere) railway.step(DT, { hour: 12, weekday: 'Tuesday', car: { x: 0, z: 0 } });
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z - 3.8, 1, 0, 2), 0, 'drives into the side of the train');
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z - 1.7, 1, 0, 1.1), null, 'does not clear the rails before the train');
  while (c.trainPast.byM < 1) railway.step(DT, { hour: 12, weekday: 'Tuesday', car: { x: 0, z: 0 } });
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z - 1.7, 1, 0, 1.1), 0, 'pushed up against the wagons, he drives into them');
  assert.ok(R.crossingHoldSpeed(railway.crossings, c.x, c.z - 2.9, 1, 0, 2, true) < 0, 'a motor car with its nose at the wagons stays there');
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z - 4.2, 1, 0, 2, true), 0, 'backs off though it stands clear');
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z + 1, 1, 3, 2), null, 'held after the crossing');
  railway.reset();
  assert.equal(R.crossingHoldSpeed(railway.crossings, c.x, c.z - 30, 1, 9, 2), null, 'held at an open crossing');
});

test('C-026: the train slows for a car on the rails but never stops for good', () => {
  const railway = R.createRailway();
  railway.runForQa('goods-pm', 40);
  let slowest = Infinity;
  const ids = run(railway, 60, { hour: 12, weekday: 'Tuesday', car: { x: -104, z: -104 } }, (t) => {
    if (t) slowest = Math.min(slowest, t.speed);
  });
  assert.ok(slowest < 2.2 && slowest > 1.4, `slowest ${slowest}`);
  assert.equal(railway.train(), null, `train still on the line: ${ids}`);
});

test('C-026: the train keeps creeping while it pushes a car, wherever the car stands on the track', () => {
  for (const off of [0, 0.6, 1.2, 2]) {
    const railway = R.createRailway();
    railway.runForQa('goods-pm', 40);
    const car = { x: -104, z: R.MAIN_LINE_Z + off };
    let fastest = 0;
    let pushedSec = 0;
    for (let i = 0; i < 40 * 120 && railway.train(); i++) {
      railway.step(1 / 120, { hour: 12, weekday: 'Tuesday', car });
      const engine = railway.vehicles()[0];
      if (!engine) break;
      // A car stopped broadside is carried along just ahead of the engine's front.
      const dirX = Math.sign(engine.vx);
      const front = engine.x + dirX * (engine.box.front + 0.85);
      if ((front - car.x) * dirX > 0) {
        car.x = front;
        pushedSec += 1 / 120;
        fastest = Math.max(fastest, Math.abs(engine.vx));
      }
    }
    assert.ok(pushedSec > 5, `the train never met the car at ${off} m off the line`);
    assert.ok(fastest < 2.2, `pushing at ${fastest.toFixed(1)} m/s, ${off} m off the line`);
  }
});

test('C-026: the brewery dray stops behind whoever waits at the crossing, or behind the player', () => {
  const crossings = [{ id: 'thames', x: -104, z: R.MAIN_LINE_Z, halfWidth: 12, s: 0, closed: true, trainHere: false }];
  const drive = (others, startZ, dirZ) => {
    const me = { x: -101, z: startZ, radius: 1.75 };
    const list = [me, ...others];
    let speed = 3.1;
    for (let i = 0; i < 40 * 120; i++) {
      const hold = R.crossingHoldSpeed(crossings, me.x, me.z, dirZ, speed, 3.4);
      assert.notEqual(hold, null, 'no longer held');
      const want = Math.min(3.1, hold, R.roadQueueSpeed(list, me, me.x, me.z, dirZ, 3.4, 1.4));
      speed += (want - speed) * (1 - Math.exp(-4.5 / 120));
      me.z += dirZ * speed * (1 / 120);
    }
    return me.z;
  };
  const alone = drive([], -140, 1);
  assert.ok(Math.abs(alone - (R.MAIN_LINE_Z - 6 - 3.4)) < 0.6, `alone at ${alone}`);
  const grainDray = { x: -101.1, z: -113.2, radius: 1.75, yaw: 0, box: { front: 3.05, rear: 2.15 } };
  const behindDray = drive([grainDray], -140, 1);
  assert.ok(behindDray + 3.05 < grainDray.z - 2.15, `nose at ${behindDray + 3.05}`);
  const player = { x: -101, z: -110, radius: 1.7 };
  assert.ok(drive([player], -140, 1) + 3.05 < player.z - 1.6);
  // Someone in the other half of the road does not hold it.
  assert.ok(Math.abs(drive([{ x: -106.1, z: -113, radius: 1.75 }], -140, 1) - alone) < 0.01);
});
