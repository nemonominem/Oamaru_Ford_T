// C-092: the brewery dray's rounds and its casks, in plain Node (no renderer, no canvas).
import test from 'node:test';
import assert from 'node:assert/strict';

const B = await import('../src/sim/breweryRun.ts');
const { simRng } = await import('../src/sim/seededRng.ts');
const DT = 1 / 120;
const flat = () => 0;

test('both rounds are closed, without a jump or a sharp turn', () => {
  for (const [mode, round] of Object.entries(B.BREWERY_ROUNDS)) {
    const step = 0.05;
    let last = round.sample(0);
    for (let s = step; s <= round.totalLen + step; s += step) {
      const at = round.sample(s);
      assert.ok(Math.hypot(at.x - last.x, at.z - last.z) < step * 1.2, `${mode}: jumps at ${s.toFixed(2)} m`);
      const turn = Math.abs(Math.atan2(Math.sin(at.yaw - last.yaw), Math.cos(at.yaw - last.yaw)));
      assert.ok(turn < step / 2.4, `${mode}: turns ${turn.toFixed(3)} rad in ${step} m at ${s.toFixed(2)} m`);
      last = at;
    }
  }
});

test('it walks on by itself, slows for a car close ahead and not for one behind', () => {
  const dray = B.createBreweryDray('pre-race');
  const start = { x: dray.x, z: dray.z };
  for (let i = 0; i < 1200; i++) B.driveDray(dray, 'pre-race', B.paceNearPlayer(dray, 0, 0), DT);
  assert.ok(Math.abs(Math.hypot(dray.x - start.x, dray.z - start.z) - 31) < 0.1, 'ten seconds at 3.1 m/s, straight on');
  assert.equal(B.paceNearPlayer(dray, dray.x, dray.z + 6), B.BREWERY.yieldMps, 'yaw 0 faces +z');
  assert.equal(B.paceNearPlayer(dray, dray.x, dray.z - 6), dray.speedMps);
});

test('C-065: going north in the Race it can stand at the waiting place', () => {
  const dray = B.createBreweryDray('race');
  while (!B.comesToStrip(dray, 'race')) B.driveDray(dray, 'race', dray.speedMps, DT);
  for (let i = 0; i < 120 * 30; i++) B.driveDray(dray, 'race', Math.min(dray.speedMps, B.paceToWaitingPlace(dray)), DT);
  assert.ok(dray.curSpeedMps < 0.01 && Math.abs(dray.z - B.BREWERY.waitZ) < 0.6, `stands at z ${dray.z.toFixed(2)}, ${dray.curSpeedMps.toFixed(3)} m/s`);
  assert.equal(B.isPassingNorth(dray, 'race'), false);
});

test('casks: one falls when the player is near, bounces, rolls to the road and is cleared; never more than there are', () => {
  simRng.setSeed(1914);
  const dray = B.createBreweryDray('race');
  const casks = B.createCasks();
  let fell = 0;
  for (let i = 0; i < 120 * 12; i++) if (B.dropCask(dray, casks, dray.x + 100, dray.z, DT, flat)) fell++;
  assert.equal(fell, 0, 'nobody within reach');
  const cask = B.dropCask(dray, casks, dray.x + 20, dray.z, DT, flat);
  assert.ok(cask?.active && cask.y > 0.9, 'overdue, so it falls at once');
  let top = 0;
  let secs = 0;
  while (!B.isSpent(cask, false, 20)) {
    B.rollCask(cask, DT, flat);
    assert.ok(cask.y >= 0.35, 'never in the road');
    if (secs > 2) top = Math.max(top, cask.y);
    secs += DT;
  }
  assert.ok(Math.abs(secs - 3.5) < 0.02 && top < 0.4, `cleared after ${secs.toFixed(2)} s, ${top.toFixed(2)} m high at the end`);
  assert.equal(B.isSpent(cask, true, 20), false, 'late in a race it stays longer');
  for (let i = 0; i < 120 * 60; i++) if (B.dropCask(dray, casks, dray.x + 20, dray.z, DT, flat)) fell++;
  assert.equal(fell, casks.length - 1, 'the rest of the load, then no more');
  B.strikeCask(cask, 1, 0, 4);
  assert.ok(cask.vx > 5 && cask.vz === 0 && cask.vy > 2);
});
