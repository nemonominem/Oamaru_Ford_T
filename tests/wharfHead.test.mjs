// U-058: Harbour Street runs level onto Sumpter Wharf. The raised seawall promenade used to cross the wharf
// mouth as a 0.37 m stone step; now it stops either side and the cobbles ease onto the deck.
// Pure sim checks under Node: terrain.ts + physics.ts.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const {
  HARBOUR_COBBLES_YLIFT,
  HARBOUR_PROMENADE_SPEC,
  HARBOUR_PROMENADE_SEGMENTS,
  ROAD_RIBBON_SPECS,
  WHARF_DECK_SPEC,
  WHARF_HEAD_OPENING,
  getActiveWorldColliders,
  getRenderedGroundHeight,
  getTerrainHeightAndSurface,
  isOnHarbourPromenade,
} = await import('../src/sim/terrain.ts');

const ENV = {
  weather: 'clear',
  autoWeather: false,
  dayOfYear: 45,
  seasonName: 'Summer',
  dateLabel: 'test',
  temperatureC: 18,
  sunriseHour: 6,
  sunsetHour: 21,
  timePreset: 'day',
  timeHour: 14,
  windMps: 2,
  wetness: 0,
  snowCover: 0,
  visibilityMeters: 5000,
};

const DRIVE = {
  steer: 0,
  horn: false,
  throttleInput: 0.35,
  brakeInput: 0,
  reverseInput: false,
  handThrottle: 0.14,
  sparkAdvance: 0.6,
  lowPedal: false,
  reversePedal: false,
  brakePedal: false,
  handbrakePos: 0,
};

const LANES = [-6, -2.5, 0, 2.5, 6];

test('U-058: no promenade in the wharf mouth, promenade either side of it', () => {
  for (const z of LANES) {
    for (let x = HARBOUR_PROMENADE_SPEC.xMin; x <= HARBOUR_PROMENADE_SPEC.xMax; x += 0.5) {
      assert.equal(isOnHarbourPromenade(x, z), false, `promenade still at (${x}, ${z})`);
    }
  }
  assert.equal(isOnHarbourPromenade(105, -20), true);
  assert.equal(isOnHarbourPromenade(105, 20), true);
  assert.equal(HARBOUR_PROMENADE_SEGMENTS.length, 2);
  assert.equal(HARBOUR_PROMENADE_SEGMENTS[0].zMax, WHARF_HEAD_OPENING.zMin);
  assert.equal(HARBOUR_PROMENADE_SEGMENTS[1].zMin, WHARF_HEAD_OPENING.zMax);
});

test('U-058: Harbour St cobbles meet the wharf deck without a step (driven and drawn)', () => {
  for (const z of LANES) {
    let prev = getTerrainHeightAndSurface(96, z, true).height;
    let prevDrawn = getRenderedGroundHeight(96, z);
    for (let x = 96.1; x <= 112; x += 0.1) {
      const h = getTerrainHeightAndSurface(x, z, true).height;
      const drawn = getRenderedGroundHeight(x, z);
      // Physics adds the same 0.036 m lift on cobbles and deck; the drawn setts carry it in the ribbon.
      assert.ok(Math.abs(h - prev) < 0.045, `driven step ${(h - prev).toFixed(3)} m at x ${x.toFixed(1)}, z ${z}`);
      assert.ok(Math.abs(drawn - prevDrawn) < 0.02, `drawn step ${(drawn - prevDrawn).toFixed(3)} m at x ${x.toFixed(1)}, z ${z}`);
      prev = h;
      prevDrawn = drawn;
    }
    assert.equal(getTerrainHeightAndSurface(104, z, true).surface, 'wharf');
    assert.ok(Math.abs(getRenderedGroundHeight(104, z) - WHARF_DECK_SPEC.topY) < 1e-6);
  }
  const cobbles = ROAD_RIBBON_SPECS.find((r) => r.id === 'harbour-cobbles');
  assert.equal(cobbles.xMax, WHARF_DECK_SPEC.xMin, 'the cobble ribbon must stop at the deck edge, not run under it');
  assert.equal(cobbles.yLift, HARBOUR_COBBLES_YLIFT);
});

test('U-058: no static collider stands in the wharf mouth outside Race; the seawall ends are solid', () => {
  const pre = getActiveWorldColliders('pre-race');
  const inMouth = (b) =>
    b.maxX > HARBOUR_PROMENADE_SPEC.xMin - 1 &&
    b.minX < HARBOUR_PROMENADE_SPEC.xMax &&
    b.maxZ > -2.5 &&
    b.minZ < 0 &&
    !/parked dray/.test(b.label ?? '');
  assert.deepEqual(pre.filter(inMouth).map((b) => b.label), []);
  const north = pre.find((b) => b.label === 'North Harbour Seawall');
  const south = pre.find((b) => b.label === 'South Harbour Seawall');
  assert.equal(north.maxZ, WHARF_HEAD_OPENING.zMin);
  assert.equal(south.minZ, WHARF_HEAD_OPENING.zMax);
});

test('U-058: the Model T drives from Harbour St onto the wharf without a jolt', () => {
  const s = createInitialVehicleState();
  s.x = 90;
  s.z = -2.5;
  s.y = getTerrainHeightAndSurface(90, -2.5, true).height + 0.036;
  s.yaw = Math.PI / 2;
  const v = 5 / 2.23694;
  s.vx = v;
  s.vz = 0;
  s.ignitionOn = true;
  s.engineRunning = true;
  s.rpm = 700;
  const dt = 1 / 120;
  let maxRise = 0;
  let prevY = s.y;
  for (let i = 0; i < 10 * 120 && s.x < 115; i++) {
    stepVehiclePhysics(s, DRIVE, 'standard', ENV, dt, 'pre-race');
    maxRise = Math.max(maxRise, Math.abs(s.y - prevY));
    prevY = s.y;
  }
  assert.ok(s.x >= 112, `car only reached x ${s.x.toFixed(2)}`);
  assert.ok(Math.abs(s.y - (WHARF_DECK_SPEC.topY + 0.036)) < 0.05, `car y ${s.y.toFixed(3)} on the deck`);
  assert.ok(maxRise < 0.04, `vertical jump of ${maxRise.toFixed(3)} m in one step`);
});
