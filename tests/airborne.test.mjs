// C-120 road dust and C-113 chimney smoke: the rules in the tables, the limits on the puffs, and the driver's view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { DUST_BY_MONTH, ROAD_USERS, SURFACE_ROWS, roadDustiness, roadThrows } = await import('../src/sim/render/surfaceTable.ts');
const { MAX_VIEW_COVER, NEAR_FADE_M, PUFF_BUDGET, PUFF_LOOKS, createPuffPool, puffProfile } = await import('../src/sim/render/puffPool.ts');
const { createDustSystem, roadUserOf } = await import('../src/sim/render/dustSystem.ts');
const { COLD_BY_MONTH, HEARTHS, HEARTH_BY_TITLE, SMOKE_RANGE_M, createChimneySmoke, fireLevel, flueSmoke } = await import('../src/sim/render/chimneySmoke.ts');
const { TOWN_BUILDINGS } = await import('../src/sim/townBuildings.ts');
const { WIND_TOWARD, windVelocity } = await import('../src/sim/render/wind.ts');

const FEB = 45;
const JUNE = 172;
const dry = (dayOfYear = FEB) => ({ dayOfYear, wetness: 0, snowCover: 0, windMps: 1.8 });
const looks = (...args) => roadThrows(...args).map((t) => t.look);
const flat = (surface) => ({ surfaceAt: () => surface, heightAt: () => 0 });

/** Drives a car along +z for `sec` and returns the pool behind it. */
function drive({ surface = 'gravel', weather = dry(), speed = 10, sec = 8, size = PUFF_BUDGET.desktop, traffic = [], onFrame } = {}) {
  const pool = createPuffPool(size);
  const dust = createDustSystem(pool, flat(surface));
  const car = { x: 0, z: 0, yaw: 0, vx: 0, vz: speed };
  const dt = 1 / 60;
  for (let t = 0; t < sec; t += dt) {
    car.z += speed * dt;
    for (const o of traffic) {
      o.x += (o.vx ?? 0) * dt;
      o.z += (o.vz ?? 0) * dt;
    }
    dust.update(speed > 0 ? car : null, traffic, weather, { x: car.x, y: 1.5, z: car.z }, dt);
    pool.step(dt, weather.windMps ?? 0);
    onFrame?.(pool, car, dt);
  }
  return { pool, car };
}
const xOf = (pool) => Array.from({ length: pool.alive() }, (_, i) => pool.place[i * 4]);

test('C-120: dry summer roads raise dust, wet, snowy and winter roads none', () => {
  assert.deepEqual(looks('modelT', 'gravel', dry(), 9), ['dust']);
  assert.deepEqual(looks('modelT', 'macadam', dry(), 9), ['dust']);
  assert.deepEqual(looks('dray', 'macadam', dry(), 3), ['dust']);
  assert.deepEqual(looks('modelT', 'macadam', { ...dry(), wetness: 1 }, 9), ['spray']);
  assert.deepEqual(looks('modelT', 'macadam', { ...dry(), snowCover: 1 }, 9), ['snow']);
  for (const day of [152, JUNE, 200, 243]) assert.deepEqual(looks('modelT', 'gravel', dry(day), 9), [], `day ${day}`);
  for (const surface of Object.keys(SURFACE_ROWS)) {
    assert.ok(!looks('modelT', surface, { ...dry(), wetness: 0.4 }, 12, true).includes('dust'), surface);
  }
  assert.equal(roadDustiness(dry()), 1);
  assert.ok(roadDustiness(dry(100)) < roadDustiness(dry(60)), 'April is damper than March');
  assert.equal(DUST_BY_MONTH.length, 12);
});

test('C-120: faster, looser and heavier raise more; a crawl raises nothing', () => {
  const of = (...a) => roadThrows(...a)[0]?.strength ?? 0;
  assert.equal(of('modelT', 'gravel', dry(), 1.5), 0);
  assert.ok(of('modelT', 'gravel', dry(), 9) > of('modelT', 'gravel', dry(), 4));
  assert.ok(of('modelT', 'gravel', dry(), 9) > of('modelT', 'macadam', dry(), 9));
  assert.ok(of('modelT', 'macadam', dry(), 9) > 3 * of('modelT', 'cobbles', dry(), 9));
  assert.ok(of('dray', 'macadam', dry(), 3) < of('modelT', 'macadam', dry(), 9));
  assert.deepEqual(looks('modelT', 'wharf', dry(), 9), [], 'timber deck');
  // A sliding wheel throws stones in any season, a rolling one only on mud.
  assert.deepEqual(looks('modelT', 'gravel', dry(JUNE), 9, true), ['grit']);
  assert.deepEqual(looks('modelT', 'mud', dry(JUNE), 9), ['grit']);
});

test('C-120: the plume trails behind the car, hangs, and drifts the way the wind blows', () => {
  const { pool, car } = drive({ weather: { ...dry(), windMps: 6 } });
  assert.ok(pool.alive() > 60, `${pool.alive()} puffs`);
  let behind = 0;
  for (let i = 0; i < pool.alive(); i++) if (pool.place[i * 4 + 2] < car.z - 1) behind++;
  assert.equal(behind, pool.alive(), 'nothing ahead of the wheels');
  const xs = xOf(pool);
  assert.ok(Math.min(...xs) < -8, `reached ${Math.min(...xs).toFixed(1)} m downwind`);
  assert.ok(Math.max(...xs) < 1.5, 'none upwind');
  assert.ok(WIND_TOWARD.x < 0 && Math.abs(Math.hypot(WIND_TOWARD.x, WIND_TOWARD.z) - 1) < 0.01, 'off the harbour (east)');
  // It outlives the car's passing: seconds later the road is still hazy.
  for (let t = 0; t < 3; t += 0.05) pool.step(0.05, 6);
  assert.ok(pool.alive() > 25);
  for (let t = 0; t < 4; t += 0.05) pool.step(0.05, 6);
  assert.equal(pool.alive(), 0, 'and then it is gone');
});

test('C-120: the puffs stay inside the pool, at any speed and with a full street, and nobody starves the player', () => {
  const street = () =>
    Array.from({ length: 9 }, (_, i) => ({ kind: 'vehicle', actorType: i < 3 ? 'car' : undefined, x: 4 + i, z: i * 6, yaw: 0, vx: 0, vz: i < 3 ? 9 : 3 }));
  for (const size of Object.values(PUFF_BUDGET)) {
    for (const speed of [4, 10, 18]) {
      let most = 0;
      const { pool, car } = drive({ size, speed, traffic: street(), onFrame: (p) => (most = Math.max(most, p.alive())) });
      assert.ok(most <= size, `${most} of ${size}`);
      let own = 0;
      for (let i = 0; i < pool.alive(); i++) if (Math.abs(pool.place[i * 4]) < 6 && pool.place[i * 4 + 2] > car.z - 12) own++;
      assert.ok(own >= 3, `size ${size}, ${speed} m/s: ${own} fresh puffs behind the player`);
    }
  }
});

test('C-120: the traffic takes its row from the obstacle list; standing, parked and walking things raise none', () => {
  assert.equal(roadUserOf({ kind: 'vehicle', actorType: 'car' }), 'motorCar');
  assert.equal(roadUserOf({ kind: 'vehicle' }), 'dray');
  for (const kind of ['pedestrian', 'parked-car', 'prop', 'animal', 'cyclist']) assert.equal(roadUserOf({ kind }), null);
  const still = drive({ speed: 0, sec: 3, traffic: [{ kind: 'vehicle', x: 3, z: 3, yaw: 0, vx: 0, vz: 0 }] });
  assert.equal(still.pool.alive(), 0);
  const cart = drive({ speed: 0, sec: 6, traffic: [{ kind: 'vehicle', x: 3, z: 3, yaw: 0, vx: 0, vz: 3 }] });
  assert.ok(cart.pool.alive() > 10);
  const farOff = drive({ speed: 0, sec: 3, traffic: [{ kind: 'vehicle', x: 300, z: 3, yaw: 0, vx: 0, vz: 3 }] });
  assert.equal(farOff.pool.alive(), 0);
  assert.ok(Object.values(ROAD_USERS).every((u) => u.contacts.length >= 1));
});

/** Share of the sight line hidden, worked out here from the drawn numbers and the shader's near fade. */
function hidden(pool, eye, dir) {
  let through = 1;
  for (let i = 0; i < pool.alive(); i++) {
    const d = [0, 1, 2].map((k) => pool.place[i * 4 + k] - eye[k]);
    const along = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2];
    if (along <= 0) continue;
    const off = Math.sqrt(Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - along ** 2));
    const t = Math.min(1, Math.max(0, (along - NEAR_FADE_M[0]) / (NEAR_FADE_M[1] - NEAR_FADE_M[0])));
    through *= 1 - pool.tint[i * 4 + 3] * puffProfile(Math.min(1, off / (pool.place[i * 4 + 3] / 2))) * t * t * (3 - 2 * t);
  }
  return 1 - through;
}

test("C-120: dust never hides more than its share of the driver's view, ahead or in the next lane", () => {
  const look = (deg, down = 0) => {
    const a = (deg * Math.PI) / 180;
    const n = Math.hypot(1, down);
    return [Math.sin(a) / n, -down / n, Math.cos(a) / n];
  };
  const eyeOf = (car) => [0, 1.45, car.z - 0.3];
  const clear = (p, [x, y, z], dt) => p.keepViewClear({ x, y, z }, { x: 0, y: 0, z: 1 }, dt);
  // The heaviest traffic the game has, dry gravel, no wind to clear it: three cars dead ahead, then 3 m to one side.
  for (const lane of [0, 3, -3]) {
    const cars = [9, 15, 21].map((z) => ({ kind: 'vehicle', actorType: 'car', x: lane, z, yaw: 0, vx: 0, vz: 10 }));
    let raw = 0;
    const worst = { ahead: 0, aside: 0 };
    drive({
      weather: { ...dry(), windMps: 0 },
      sec: 10,
      traffic: cars,
      onFrame: (p, c, dt) => {
        for (const deg of [0, 14, -14]) raw = Math.max(raw, hidden(p, eyeOf(c), look(deg, 0.07)));
        clear(p, eyeOf(c), dt);
        for (let deg = -30; deg <= 30; deg += 2) {
          for (const down of [0, 0.03, 0.07, 0.11]) {
            const part = Math.abs(deg) <= 8 ? 'ahead' : 'aside';
            worst[part] = Math.max(worst[part], hidden(p, eyeOf(c), look(deg, down)));
          }
        }
      },
    });
    assert.ok(raw > 0.5, `lane ${lane}: a hard enough case, ${raw.toFixed(2)} without the rule`);
    assert.ok(worst.ahead <= MAX_VIEW_COVER.ahead + 0.04, `lane ${lane}: ${worst.ahead.toFixed(2)} hidden ahead`);
    assert.ok(worst.aside <= MAX_VIEW_COVER.aside + 0.04, `lane ${lane}: ${worst.aside.toFixed(2)} hidden aside`);
    assert.ok(worst.ahead + worst.aside > 0.2, `lane ${lane}: thinned, not switched off`);
  }
});

test('C-113: chimneys smoke most at dusk and in winter, and works only while they work', () => {
  for (const kind of ['house', 'hotel']) {
    assert.ok(fireLevel(kind, 18, FEB) > fireLevel(kind, 15, FEB), `${kind}: evening over afternoon`);
    assert.ok(fireLevel(kind, 18, JUNE) > fireLevel(kind, 18, FEB), `${kind}: winter over summer`);
    assert.ok(fireLevel(kind, 3, FEB) < 0.15, `${kind}: fires banked at night`);
  }
  assert.ok(fireLevel('shop', 11, JUNE) > 3 * fireLevel('shop', 11, FEB));
  assert.ok(fireLevel('works', 11, FEB) > 0.9 && fireLevel('works', 23, JUNE) === 0);
  for (const kind of Object.keys(HEARTHS)) {
    for (let h = 0; h < 24; h += 0.25) {
      const v = fireLevel(kind, h, JUNE);
      assert.ok(v >= 0 && v <= 1, `${kind} ${h}`);
    }
    assert.ok(Math.abs(fireLevel(kind, 23.99, JUNE) - fireLevel(kind, 0, JUNE)) < 0.05, `${kind}: no jump at midnight`);
  }
  assert.equal(COLD_BY_MONTH.length, 12);
  const street = Array.from({ length: 80 }, (_, i) => ({ building: 'A shop', flue: i % 2, x: i * 7.3, y: 12, z: i * 3.1 }));
  const lit = (hour, day) => street.filter((c) => flueSmoke(c, hour, day) > 0).length;
  assert.ok(lit(18, JUNE) > 60 && lit(12, FEB) < 25 && lit(18, FEB) > lit(12, FEB) && lit(3, JUNE) === 0, `${lit(18, JUNE)} ${lit(18, FEB)} ${lit(12, FEB)}`);
});

test('C-113: the building kinds name real buildings, and smoke starts only from pots the world lists', () => {
  const world = readFileSync(new URL('../src/sim/oamaruWorld.ts', import.meta.url), 'utf8');
  // U-071: the hill street's villas carry their title in their own module.
  const villas = readFileSync(new URL('../src/sim/hillStreetModel.ts', import.meta.url), 'utf8');
  assert.ok(villas.includes("building: 'HILL VILLA'") && world.includes('chimneys.push(...hillStreet.chimneys)'));
  // U-041: the buildings stand in their own table.
  const titles = new Set(TOWN_BUILDINGS.map((b) => b.title));
  for (const title of Object.keys(HEARTH_BY_TITLE).filter((t) => t !== 'HILL VILLA')) assert.ok(titles.has(title) || world.includes(`title: '${title}'`) || world.includes(`title: "${title}"`), title);
  const pool = createPuffPool(PUFF_BUDGET.desktop);
  const pots = Array.from({ length: 60 }, (_, i) => ({ building: 'STONE RESIDENCE', flue: i % 2, x: i * 12 - 360, y: 11, z: 20 }));
  const smoke = createChimneySmoke(pool, pots);
  const at = { timeHour: 18, dayOfYear: JUNE, windMps: 6 };
  const step = (dt) => smoke.update(at, { x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: 1 }, dt);
  step(0);
  const first = pool.alive();
  assert.ok(first > pool.size * 0.7, `a loaded scene shows its smoke at once (${first} puffs)`);
  for (let t = 0; t < 20; t += 1 / 30) {
    step(1 / 30);
    assert.ok(pool.alive() <= pool.size);
  }
  assert.ok(smoke.flues().smoking <= Math.floor(pool.size / 12) && smoke.flues().smoking > 10);
  assert.ok(xOf(pool).every((x) => Math.abs(x) < SMOKE_RANGE_M + 60));
  // Leaning: every trail runs downwind of its own pot, and up.
  const v = windVelocity(6, PUFF_LOOKS.smoke.windShare);
  let lean = 0;
  for (let i = 0; i < pool.alive(); i++) {
    assert.ok(pool.place[i * 4 + 1] >= 11, 'never below the pot');
    if (pool.place[i * 4 + 2] < 20 + 0.5) lean++;
  }
  assert.ok(v.x < 0 && lean > pool.alive() * 0.9);
  // Turning round: the chimneys behind have their whole trails at the next choice, within half a second.
  const behind = createPuffPool(PUFF_BUDGET.desktop);
  const both = createChimneySmoke(behind, [...pots.slice(0, 30), ...pots.slice(0, 30).map((c) => ({ ...c, z: -20 }))]);
  const turn = (z, dt) => both.update(at, { x: -180, y: 1.5, z: 0 }, { x: 0, y: 0, z }, dt);
  for (let t = 0; t < 3; t += 0.05) turn(1, 0.05);
  const inView = (side) => Array.from({ length: behind.alive() }, (_, i) => behind.place[i * 4 + 2]).filter((z) => (side > 0 ? z > 5 : z < -5)).length;
  const facing = inView(1);
  for (let t = 0; t < 0.6; t += 0.05) turn(-1, 0.05);
  assert.ok(inView(-1) > facing * 0.8, `${inView(-1)} puffs in the new view, ${facing} in the old`);
  at.timeHour = 3;
  for (let t = 0; t < 12; t += 0.1) step(0.1);
  assert.equal(pool.alive(), 0, 'fires out, smoke gone');
});

test('C-120: in the real traffic every moving motor car and dray gets its row, and drives it', async () => {
  const { withTraffic } = await import('./trafficHarness.mjs');
  await withTraffic((traffic) => {
    for (let i = 0; i < 120; i++) traffic.update(1 / 120, i / 120, 1.8, false);
    const users = traffic.getObstacles().map(roadUserOf);
    const actors = traffic.getDynamicDebugStates();
    assert.equal(users.filter((u, i) => u === 'motorCar' && traffic.getObstacles()[i].radius > 0).length, actors.filter((a) => a.kind === 'car').length);
    assert.equal(users.filter((u) => u === 'dray').length, actors.filter((a) => a.kind === 'dray').length);
    for (const o of traffic.getObstacles()) if (roadUserOf(o)) assert.equal(typeof o.yaw, 'number', 'wheels need a heading');
  });
});

test('C-195: the smoke of a tobacco pipe is thin, small, seen from close by, and stays behind in a moving car', async () => {
  const { PIPE_SMOKE, createPipeSmoke } = await import('../src/sim/render/pipeSmoke.ts');
  const at = { x: 0, y: 1.4, z: 0 }, eye = { x: 0, y: 1.5, z: 1.6 };
  const smoke = (speed, from = eye) => {
    const pool = createPuffPool(PUFF_BUDGET.softwareGl);
    const pipe = createPipeSmoke(pool);
    let most = 0;
    for (let i = 0; i < 300; i++) {
      pipe.update(at, speed, from, 1 / 60);
      pool.step(1 / 60, 1.8);
      most = Math.max(most, pool.alive());
    }
    return { pool, most };
  };
  const { pool, most } = smoke(0);
  assert.ok(most > 6 && most <= PIPE_SMOKE.share, `${most} puffs`);
  for (let i = 0; i < pool.alive(); i++) assert.ok(pool.place[i * 4 + 3] < 0.3 && pool.near[i] < 0.5, 'a big puff, or one that nobody beside him sees');
  assert.equal(smoke(PIPE_SMOKE.stillMps + 1).most, 0);
  assert.equal(smoke(0, { x: 0, y: 1.5, z: PIPE_SMOKE.rangeM + 1 }).most, 0);
});
