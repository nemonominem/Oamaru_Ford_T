// The ball game on the green (src/sim/dogPlay.ts): the ball obeys gravity and stays on the green, somebody fetches every throw, and each
// dog keeps to its temper. Dogs here are points that go where they are told; in the
// traffic: tests/streetDogs.test.mjs.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { BALL_RADIUS_M, GREEN, TEMPERS, createBallGame, keepApart, landing, throwerByCar, throwerOnFoot } = await import('../src/sim/dogPlay.ts');
const { DOG_SPOTS } = await import('../src/sim/streetDogs.ts');
const T = await import('../src/sim/terrain.ts');

const five = DOG_SPOTS.filter((d) => d.temper);
const DT = 1 / 60;

/** Plays for `sec`; `each` sees every tick. */
const play = (game, players, thrower, sec, each = () => {}) => {
  for (let i = 0; i < sec * 60; i++) {
    const orders = game.step(DT, thrower, players);
    for (const p of players) {
      const o = orders.get(p.id);
      const off = o ? Math.hypot(o.x - p.x, o.z - p.z) : 0;
      if (off > 0.05) {
        const go = Math.min(off, o.speedMps * DT) / off;
        p.x += (o.x - p.x) * go;
        p.z += (o.z - p.z) * go;
      }
    }
    each(orders, i * DT);
  }
};
const team = () => five.map((d) => ({ id: d.id, temper: d.temper, x: d.x, z: d.z, radius: d.radius, runMps: d.runMps, walkMps: d.stroll.speedMps }));

test('the green is grass: no wall, no road, and next to flat', () => {
  for (let x = GREEN.minX; x <= GREEN.maxX; x += 1) for (let z = GREEN.minZ; z <= GREEN.maxZ; z += 1) {
    const wall = T.WORLD_COLLIDERS.find((c) => x > c.minX - 0.4 && x < c.maxX + 0.4 && z > c.minZ - 0.4 && z < c.maxZ + 0.4);
    assert.ok(!wall, `${x}, ${z} is in ${wall?.label}`);
    for (const r of T.ROAD_RIBBON_SPECS) assert.ok(x < r.xMin || x > r.xMax || z < r.zMin || z > r.zMax, `${x}, ${z} is on ${r.id}`);
  }
});

test('Teddy, Bibi and Lili live for the ball, Satchi does her own thing, Chloe is deaf and slow to notice', () => {
  const who = (t) => five.filter((d) => d.temper === t).map((d) => d.id).sort();
  assert.deepEqual([who('ball'), who('own'), who('old')], [['bibi', 'lili', 'teddy'], ['satchi'], ['chloe']]);
  assert.equal(TEMPERS.old.hearsHorn, false);
  const fetched = { bibi: 0, teddy: 0, lili: 0 };
  const game = createBallGame(() => 0);
  const players = team();
  let was = 'held';
  let chloeSetsOff = 0;
  let chloeGoing = false;
  let thrownAt = 0;
  let throws = 0;
  play(game, players, throwerOnFoot(-48, 204), 240, (orders, t) => {
    assert.ok(!orders.has('satchi'), 'nobody tells Satchi what to do');
    if (game.throws > throws) [throws, thrownAt] = [game.throws, t];
    const going = orders.has('chloe');
    if (going) assert.ok(t - thrownAt > 3, 'Chloe noticed at once');
    if (going && !chloeGoing) chloeSetsOff += 1;
    chloeGoing = going;
    if (game.ball.phase === 'carried' && was !== 'carried') fetched[game.ball.carrier] += 1;
    was = game.ball.phase;
  });
  assert.ok(throws >= 12, `${throws} throws in four minutes`);
  assert.ok(Object.values(fetched).reduce((a, b) => a + b) >= throws - 1, `${JSON.stringify(fetched)} of ${throws}`);
  assert.ok(Object.values(fetched).filter((n) => n > 0).length >= 2, `one dog has it every time: ${JSON.stringify(fetched)}`);
  assert.ok(chloeSetsOff >= 3 && chloeSetsOff < throws, `${chloeSetsOff} of ${throws}`);
});

test('the ball flies in a curve, never goes under the grass and never leaves the green', () => {
  for (const x of [GREEN.minX, -48, GREEN.maxX]) for (let n = 1; n < 60; n++) {
    const at = landing(n, throwerOnFoot(x, 204));
    assert.ok(at.x > GREEN.minX && at.x < GREEN.maxX && at.z > GREEN.minZ && at.z < GREEN.maxZ);
    assert.ok(Math.abs(at.x - x) > 6, 'thrown at their own feet');
  }
  const ground = (x, z) => 0.02 * x + 0.03 * z;
  const game = createBallGame(ground);
  const { ball } = game;
  let last = null;
  let top = 0;
  play(game, team(), throwerOnFoot(-48, 204), 120, () => {
    if (ball.phase === 'flying' || ball.phase === 'lying') {
      const up = ball.y - ground(ball.x, ball.z);
      assert.ok(up >= BALL_RADIUS_M - 1e-6, 'under the grass');
      top = Math.max(top, up);
      if (last) assert.ok(Math.hypot(ball.x - last.x, ball.z - last.z) < 16 * DT, 'the ball jumped');
      last = { x: ball.x, z: ball.z };
      if (ball.z > GREEN.minZ) assert.ok(ball.x >= GREEN.minX && ball.x <= GREEN.maxX && ball.z <= GREEN.maxZ);
    } else last = null;
  });
  assert.ok(top > 1.7 && top < 5, `${top.toFixed(1)} m up`);
});

test('from the car only when it stands at the green; when nobody throws, nobody runs', () => {
  assert.ok(throwerByCar(-48, 200, 0));
  assert.equal(throwerByCar(-48, 200, 3), null);
  assert.equal(throwerByCar(-48, 190, 0), null);
  assert.equal(throwerByCar(40, 200, 0), null);
  const game = createBallGame(() => 0);
  const players = team();
  play(game, players, throwerByCar(-48, 200, 0), 8);
  assert.ok(game.throws > 0);
  play(game, players, null, 60, (orders) => assert.equal(orders.size, 0));
  assert.ok(!game.ball.shown, 'the ball is put away');
  // The one who has the ball gets into the car.
  play(game, players, throwerOnFoot(-48, 204), 60, () => {});
  const left = players.filter((p) => p.id !== game.ball.carrier);
  play(game, left, throwerOnFoot(-48, 204), 30, (orders) => orders.forEach((o) => assert.ok(Number.isFinite(o.x + o.z + o.speedMps))));
});

test('two dogs that meet are moved apart by as much as they overlap', () => {
  const a = { x: 0, z: 0, radius: 0.36 };
  const b = { x: 0.3, z: 0.1, radius: 0.24 };
  const push = keepApart(a, b);
  const other = keepApart(b, a);
  assert.ok(Math.hypot(a.x + push.x - b.x - other.x, a.z + push.z - b.z - other.z) >= 0.6 - 1e-9);
  assert.equal(keepApart(a, { x: 2, z: 0, radius: 0.3 }), null);
});
