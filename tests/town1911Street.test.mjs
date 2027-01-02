// C-270: in the layout of 1911 the Troopers' Memorial stands where it stood in 1914 and looks down Thames Street, and the east gutter is a
// rounded channel. The place is read again here from the marks on the photograph of about 1905.
process.env.OAMARU_TOWN = '1911';
await import('./setup-node.mjs');
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const record = JSON.parse(readFileSync(new URL('../tools/measure/solid/troopers-memorial-place.json', import.meta.url), 'utf8'));
const { PLAN_MEMORIAL, PLAN_MEMORIAL_TURN_DEG, PLAN_FRONT_HALF, TOWN_PLACE, toGame } = await import('../src/sim/townPlan.ts');
const { TROOPERS_MEMORIAL: M } = await import('../src/sim/troopersMemorial.ts');
const { ACTIVE_GUTTER_RULE, getActiveWorldColliders, getRenderedGroundHeight } = await import('../src/sim/terrain.ts');
const { gutterDepthAt } = await import('../src/sim/thamesStreet.ts');
const { worldX, worldZ, rectHas } = await import('../src/sim/streetFrame.ts');
const { laneKeepOut, islandsOnCircuit } = await import('../src/sim/roadIslands.ts');
const { TOTAL_CIRCUIT_LEN } = await import('../src/sim/circuitPath.ts');

const c = record.camera;
const turnY = ([x, y, z], a) => [Math.cos(a) * x + Math.sin(a) * z, y, -Math.sin(a) * x + Math.cos(a) * z];
const turnX = ([x, y, z], a) => [x, Math.cos(a) * y - Math.sin(a) * z, Math.sin(a) * y + Math.cos(a) * z];
const turnZ = ([x, y, z], a) => [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, z];
const toCamera = (v) => turnZ(turnX(turnY(v, c.turn), c.tilt), c.roll);
const fromCamera = (v) => turnY(turnX(turnZ(v, -c.roll), -c.tilt), -c.turn);
/** Where a direction from the camera, or a place, falls on the photograph. */
const onPicture = (v) => { const [x, y, z] = toCamera(v); return [record.size[0] / 2 - (c.focalPx * x) / z, c.middleY + (c.focalPx * y) / z]; };

test('the camera of the photograph fits the stones of the memorial', () => {
  for (const { name, at, px } of record.marks) {
    const [x, y] = onPicture([at[0] - c.x, at[1] - c.y, at[2] - c.z]);
    assert.ok(Math.hypot(x - px[0], y - px[1]) < 3, `${name}: ${x.toFixed(1)}, ${y.toFixed(1)}`);
  }
});

test('the line of the street, by the Globe Hotel, is the line the memorial looks along', () => {
  const miss = (deg) => {
    const a = (deg * Math.PI) / 180;
    const [vx, vy] = onPicture([Math.sin(a), 0, -Math.cos(a)]);
    return [record.globeHotel.stringCourse, record.globeHotel.cornice].reduce((sum, [[x1, y1], [x2, y2]]) => {
      const long = Math.hypot(x2 - x1, y2 - y1);
      const off = ((x2 - x1) * (vy - y1) - (y2 - y1) * (vx - x1)) / long / (Math.abs(vx - 1080) / 110);
      return sum + off ** 2;
    }, 0);
  };
  let best = -10;
  for (let deg = -10; deg <= 10; deg += 0.05) if (miss(deg) < miss(best)) best = deg;
  assert.ok(Math.abs(best - PLAN_MEMORIAL_TURN_DEG) < record.gives.turnMargin, `${best.toFixed(2)} degrees`);
});

test('two ways to its place agree: from the hotel in the picture of 1905, and from the air before 2008', () => {
  const [px, py] = record.globeHotel.northEndFoot;
  const d = fromCamera([(px - record.size[0] / 2) / c.focalPx, -(py - c.middleY) / c.focalPx, -1]);
  const k = (PLAN_FRONT_HALF - c.x) / d[0];
  assert.ok(Math.abs(c.y + k * d[1]) < 0.3, 'its foot lies on the ground if the memorial is in the middle of the road');
  const fromHotel = record.globeHotel.northEndOnPlan + (c.z + k * d[2]);
  const { 1982: a, 2000: b, 2005: e, todayOnPlan } = record.aerial;
  const fromAir = todayOnPlan + (a + b + e) / 3;
  for (const [how, north] of [['hotel', fromHotel], ['air', fromAir]]) assert.ok(Math.abs(north - PLAN_MEMORIAL[1]) < record.gives.northMargin, `${how}: ${north.toFixed(1)}`);
});

test('it stands and is solid there, turned with the street, and keeps nobody off the circuit', () => {
  const at = toGame('thames', ...PLAN_MEMORIAL);
  assert.deepEqual([M.x, M.z], [at.x, at.z]);
  assert.ok(Math.abs((-M.frame.yaw * 180) / Math.PI - TOWN_PLACE.thamesLeanDeg) < record.gives.turnMargin);
  const solid = getActiveWorldColliders('pre-race').filter((b) => /Memorial/.test(b.label));
  assert.equal(solid.length, 1);
  const corner = (r) => [worldX(M.frame, M.x + r, M.z + r), worldZ(M.frame, M.x + r, M.z + r)];
  assert.ok(rectHas(solid[0], ...corner(M.half - 0.05)) && !rectHas(solid[0], ...corner(M.half + 0.05)));
  assert.equal(islandsOnCircuit().length, 2);
  for (let at1 = 0; at1 < TOTAL_CIRCUIT_LEN; at1 += 5) assert.notEqual(laneKeepOut(at1, 1)?.id, M.id);
});

test('the east gutter is a rounded channel: no edge at the road, deepest near the beam, as the wheels feel it', () => {
  const east = ACTIVE_GUTTER_RULE.sides.east;
  const { gutterM, gutterDeepM, round } = east;
  assert.ok(round && ACTIVE_GUTTER_RULE.sides.west.gutterM === null);
  assert.ok(gutterDepthAt(east, gutterM) < 1e-9 && gutterDepthAt(east, 0.98 * gutterM) < 0.001, 'runs out into the road');
  assert.ok(Math.abs(gutterDepthAt(east, round.deepestAt * gutterM) - gutterDeepM) < 1e-9);
  // REF-059: dark for 0.21 m (0.15 to 0.27) from the beam.
  const half = [...Array(361).keys()].map((mm) => mm / 1000).filter((m) => gutterDepthAt(east, m) > gutterDeepM / 2).at(-1);
  assert.ok(half > 0.15 && half < 0.27, `half its depth at ${half} m`);
  const span = ACTIVE_GUTTER_RULE.spans.find((s) => s.side === 'east');
  const z = (span.zMin + span.zMax) / 2;
  const height = (out) => getRenderedGroundHeight(worldX(ACTIVE_GUTTER_RULE.frame, east.kerbX - out, z), worldZ(ACTIVE_GUTTER_RULE.frame, east.kerbX - out, z));
  assert.ok(Math.abs(height(0.5) - height(0.11) - gutterDeepM) < 0.01);
  assert.ok(Math.abs(height(0.5) - height(0.34)) < 0.006);
});

test('C-270: the gutter joins the road without a seam', async () => {
  const { roundGutter } = await import('../src/sim/render/streetGround.ts');
  const { THAMES_KERBSIDE_1911_GUESS } = await import('../src/sim/thamesStreet.ts');
  const rule = { ...THAMES_KERBSIDE_1911_GUESS.east, kerbX: 10 };
  const geo = roundGutter(rule, 'east', { zMin: 0, zMax: 12 }, () => 0);
  const [at, normal] = [geo.attributes.position, geo.attributes.normal];
  const lip = 10 - rule.gutterM;
  let beyond = 0;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    if (Math.abs(x - lip) < 1e-4 && at.getZ(i) > 0 && at.getZ(i) < 12) assert.ok(normal.getY(i) > 0.999, 'lit like the road at its lip');
    if (x < lip - 1e-4) {
      beyond++;
      // The kerb sheet wins over the road where they nearly touch: what lies under the road goes down steeply.
      assert.ok(lip - x < 0.02 && at.getY(i) < -0.03, `skirt ${lip - x} m out, ${at.getY(i)} m high`);
    }
  }
  assert.ok(beyond > 0);
});
