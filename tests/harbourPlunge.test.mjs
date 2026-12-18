// U-031: the car goes off the wharf into the harbour (no invisible wall), sinks, and the drive ends.
// Pure sim checks under Node: physics.ts + harbourPlunge.ts + terrain.ts.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const {
  HARBOUR_SURFACING_LINES,
  computeHarbourRestartPose,
  isHarbourGameOver,
  isHarbourWaterAt,
  pickHarbourSurfacingLine,
} = await import('../src/sim/harbourPlunge.ts');
const {
  HARBOUR_WATER_SURFACE_Y,
  MOORED_STEAMER_COLLIDER,
  WHARF_DECK_SPEC,
  WORLD_EDGE,
} = await import('../src/sim/terrain.ts');

const ENV = {
  weather: 'clear',
  autoWeather: false,
  dayOfYear: 100,
  seasonName: 'Autumn',
  dateLabel: 'test',
  temperatureC: 14,
  sunriseHour: 7,
  sunsetHour: 18,
  timePreset: 'noon',
  timeHour: 12,
  windMps: 2,
  wetness: 0,
  snowCover: 0,
  visibilityMeters: 5000,
};

const ROLL = {
  steer: 0,
  horn: false,
  throttleInput: 0.25,
  brakeInput: 0,
  reverseInput: false,
  handThrottle: 0.14,
  sparkAdvance: 0.6,
  lowPedal: false,
  reversePedal: false,
  brakePedal: false,
  handbrakePos: 0,
};

/** A car on the wharf deck at (x, z), heading yaw, rolling at mph. */
function carOnDeck(x, z, yaw, mph) {
  const s = createInitialVehicleState();
  const v = mph / 2.23694;
  s.x = x;
  s.z = z;
  s.y = WHARF_DECK_SPEC.topY + 0.036;
  s.yaw = yaw;
  s.vx = Math.sin(yaw) * v;
  s.vz = Math.cos(yaw) * v;
  s.ignitionOn = true;
  s.engineRunning = true;
  s.rpm = 700;
  return s;
}

/** Steps at 120 Hz for up to `secs`; returns the time the game-over test first passed (or null) and a trace. */
function run(s, secs, ctl = ROLL) {
  const dt = 1 / 120;
  let wentOverAt = null;
  let gameOverAt = null;
  let splashAt = null;
  let minY = Infinity;
  for (let i = 1; i <= Math.round(secs * 120); i++) {
    stepVehiclePhysics(s, ctl, 'standard', ENV, dt, 'pre-race');
    const t = i * dt;
    if (s.plunge && wentOverAt === null) wentOverAt = t;
    if (s.plunge && s.plunge.splashSeq > 0 && splashAt === null) splashAt = t;
    minY = Math.min(minY, s.y);
    if (isHarbourGameOver(s.plunge) && gameOverAt === null) gameOverAt = t;
  }
  return { wentOverAt, splashAt, gameOverAt, minY };
}

test('U-031: driving off the wharf end at 5 mph falls, splashes, sinks and ends the drive within 8 s', () => {
  // QA scenario wharf-edge: 5 m from the end, facing the water (+x).
  const s = carOnDeck(WHARF_DECK_SPEC.xMax - 5, 0, Math.PI / 2, 5);
  const r = run(s, 12);
  assert.ok(r.wentOverAt !== null, 'the car never went over the end: an invisible wall is still there');
  assert.ok(r.splashAt !== null && r.splashAt > r.wentOverAt, 'no splash after going over');
  assert.ok(r.gameOverAt !== null, 'never reached game over');
  assert.ok(r.gameOverAt - r.wentOverAt <= 8, `game over ${(r.gameOverAt - r.wentOverAt).toFixed(2)} s after going over`);
  assert.ok(s.x > WHARF_DECK_SPEC.xMax, `car ended at x ${s.x.toFixed(2)}, not past the wharf end`);
  assert.ok(r.minY < HARBOUR_WATER_SURFACE_Y - 2, `car never sank (min y ${r.minY.toFixed(2)})`);
  assert.equal(s.engineRunning, false, 'engine still running under water');
  assert.ok(s.pitch > 0.8, `nose-first sink expected (pitch ${s.pitch.toFixed(2)})`);
});

test('U-031: a car crawling off the end tips over the lip, not through the planks', () => {
  const s = carOnDeck(WHARF_DECK_SPEC.xMax - 2.5, 0, Math.PI / 2, 2);
  const dt = 1 / 120;
  let worst = Infinity;
  let gameOverAt = null;
  let wentOverAt = null;
  for (let i = 1; i <= 12 * 120; i++) {
    stepVehiclePhysics(s, { ...ROLL, throttleInput: 0.12 }, 'standard', ENV, dt, 'pre-race');
    if (s.plunge && wentOverAt === null) wentOverAt = i * dt;
    if (s.plunge && s.plunge.phase === 'falling') {
      // Tail of the car (nose-down pitch lifts it): while it is still over the planks it must not be below them.
      const tailX = s.x - Math.cos(s.pitch) * 1.74;
      const tailY = s.y + Math.sin(s.pitch) * 1.74;
      if (tailX < WHARF_DECK_SPEC.xMax) worst = Math.min(worst, tailY - WHARF_DECK_SPEC.topY);
    }
    if (isHarbourGameOver(s.plunge) && gameOverAt === null) gameOverAt = i * dt;
  }
  assert.ok(wentOverAt !== null, 'never went over');
  assert.ok(worst > -0.2, `tail sank ${(-worst).toFixed(2)} m into the deck`);
  assert.ok(gameOverAt !== null && gameOverAt - wentOverAt <= 8, 'no game over within 8 s of going over');
});

test('U-031: driving off the north side of the wharf goes in too', () => {
  // Rolling north-east across the deck towards the open north edge (z +7.2), clear of the steamer on the south side.
  const s = carOnDeck(140, 2, Math.atan2(0.5, 1), 6);
  const r = run(s, 14);
  assert.ok(r.wentOverAt !== null, 'stopped at the north edge');
  assert.ok(r.gameOverAt !== null && r.gameOverAt - r.wentOverAt <= 8, 'no game over within 8 s');
  assert.ok(s.z > WHARF_DECK_SPEC.zMax, `ended at z ${s.z.toFixed(2)}`);
});

test('U-031: the moored steamer is solid; driving at its hull does not put the car in the water', () => {
  const s = carOnDeck(148, -2, Math.PI, 5); // heading south (-z) towards the hull alongside
  const r = run(s, 6);
  assert.equal(r.wentOverAt, null, 'car went through the steamer into the water');
  assert.ok(s.z > MOORED_STEAMER_COLLIDER.maxZ, `car centre z ${s.z.toFixed(2)} inside the hull`);
  assert.ok(s.z > WHARF_DECK_SPEC.zMin, 'car centre left the deck');
});

test('U-031: no world-edge stop on the wharf planks', () => {
  assert.ok(WORLD_EDGE.maxX > WHARF_DECK_SPEC.xMax + 2, 'WORLD_EDGE.maxX cuts the wharf short');
});

test('U-031: a car moved back onto land is no longer in the harbour', () => {
  const s = carOnDeck(WHARF_DECK_SPEC.xMax - 3, 0, Math.PI / 2, 5);
  run(s, 3);
  assert.ok(s.plunge, 'expected the car in the harbour');
  const pose = computeHarbourRestartPose(s.plunge);
  s.x = pose.x;
  s.z = pose.z;
  s.yaw = pose.yaw;
  s.y = WHARF_DECK_SPEC.topY + 0.036;
  s.vx = s.vy = s.vz = 0;
  s.pitch = s.roll = 0;
  stepVehiclePhysics(s, { ...ROLL, throttleInput: 0 }, 'standard', ENV, 1 / 120, 'pre-race');
  assert.equal(s.plunge, null);
});

test('U-031: Restart here stands on the planks, back from the edge, facing inland', () => {
  const cases = [
    { edgeX: 167.9, edgeZ: 0, normalX: 1, normalZ: 0 }, // off the end
    { edgeX: 140, edgeZ: 7.1, normalX: 0, normalZ: 1 }, // off the north side
    { edgeX: 115, edgeZ: -7.1, normalX: 0, normalZ: -1 }, // off the south side, west of the steamer
  ];
  for (const c of cases) {
    const p = computeHarbourRestartPose(c);
    assert.ok(!isHarbourWaterAt(p.x, p.z), `restart over water for ${JSON.stringify(c)}`);
    const back = (c.edgeX - p.x) * c.normalX + (c.edgeZ - p.z) * c.normalZ;
    assert.ok(back >= 4, `restart only ${back.toFixed(2)} m from the edge`);
    // Facing inland: the car's forward vector points against the edge normal.
    const fwd = Math.sin(p.yaw) * c.normalX + Math.cos(p.yaw) * c.normalZ;
    assert.ok(fwd < -0.99, `restart not facing inland (${fwd.toFixed(2)})`);
  }
});

test('U-031: surfacing lines vary and never repeat back to back', () => {
  for (const [who, pool] of Object.entries(HARBOUR_SURFACING_LINES)) {
    assert.ok(pool.length >= 3, `${who} needs at least 3 variants`);
    let last = null;
    for (let i = 0; i < 40; i++) {
      const line = pickHarbourSurfacingLine(who, (i * 0.37) % 1, last);
      assert.notEqual(line, last, `${who} repeated a line`);
      last = line;
    }
  }
});

test('U-031: the same entry gives the same fall (deterministic)', () => {
  const a = carOnDeck(WHARF_DECK_SPEC.xMax - 5, 1, Math.PI / 2, 5);
  const b = carOnDeck(WHARF_DECK_SPEC.xMax - 5, 1, Math.PI / 2, 5);
  run(a, 5);
  run(b, 5);
  for (const k of ['x', 'y', 'z', 'pitch', 'roll']) assert.equal(a[k], b[k], k);
});
