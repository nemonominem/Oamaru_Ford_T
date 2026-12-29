// H-163: the town's layout of 1911 and how the game places it.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const P = await import('../src/sim/townPlan.ts');
const { ROAD_RIBBON_SPECS } = await import('../src/sim/terrain.ts');
const plot = (id) => P.PLAN_PLOTS.find((p) => p.id === id);
const road = (id) => ROAD_RIBBON_SPECS.find((r) => r.id === id);

test('no two buildings on a side stand on the same ground, and they come in the order of the sheets', () => {
  for (const side of ['west', 'east']) {
    const row = P.PLAN_PLOTS.filter((p) => p.side === side);
    row.forEach((p, i) => {
      assert.ok(p.to > p.from + 3, p.id);
      if (i) assert.ok(p.from >= row[i - 1].to - 0.11, `${p.id} after ${row[i - 1].id}`);
    });
  }
  assert.equal(new Set(P.PLAN_PLOTS.map((p) => p.id)).size, P.PLAN_PLOTS.length);
});

test('buildings that still stand lie on today\'s map within 3 m', () => {
  // From and to along the street, off the building outlines of Overture Maps, 16 Dec 2026.
  const today = { 'bank-nsw': [77, 94], 'national-bank': [99, 114], 'government-offices': [79, 99], 'post-office': [103, 137], athenaeum: [253, 274], courthouse: [365, 391], 'town-hall': [404, 434], polytechnic: [454, 475] };
  for (const [id, [from, to]] of Object.entries(today)) {
    assert.ok(Math.abs(plot(id).from - from) < 3 && Math.abs(plot(id).to - to) < 3.2, `${id}: ${plot(id).from} to ${plot(id).to}`);
  }
});

test('Thames Street ends at Itchen Street: no plot, creek or railway on it lies south of the corner', () => {
  assert.ok(P.PLAN_PLOTS.every((p) => p.from > 40));
  const thames = P.PLAN_STREETS.find((s) => s.id === 'thames');
  assert.deepEqual(thames.line[0], [0, 0]);
  assert.deepEqual(P.toGame('thames', 0, 0), P.toGame('old', 0, 0));
  assert.deepEqual(P.toGame('old', 0, 0), { ...P.TOWN_PLACE.corner });
});

test('side streets, right of way and lanes stay free of buildings', () => {
  for (const [id, side, half] of [['steward', 'west', 5], ['wear', 'east', 8]]) {
    const y = P.PLAN_STREETS.find((s) => s.id === id).line[0][1];
    for (const p of P.PLAN_PLOTS.filter((q) => q.side === side)) assert.ok(p.to < y - half || p.from > y + half, `${p.id} in ${id}`);
  }
  assert.ok(plot('billiard-saloon').from - plot('post-office').to > 11, 'right of way north of the Post Office');
});

test('Thames Street keeps its true length and its angle to the old town', () => {
  const [a, b] = [P.toGame('thames', 0, 0), P.toGame('thames', ...P.PLAN_MEMORIAL)];
  assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - 508) < 0.01);
  assert.ok(b.x > a.x + 60, 'it leans to the sea');
  const turned = P.plotPlace(plot('national-bank'), { ...P.TOWN_PLACE, thamesLeanDeg: 0 });
  assert.ok(Math.abs(turned.front.x - (P.TOWN_PLACE.corner.x + P.PLAN_FRONT_HALF)) < 1e-9, 'direction is a value');
});

test('with the old town at its angle, its streets follow the axes of the world', () => {
  const lean = (id, i, j) => {
    const { line, part } = P.PLAN_STREETS.find((s) => s.id === id);
    const [a, b] = [P.toGame(part, ...line.at(i)), P.toGame(part, ...line.at(j))];
    return (Math.atan2(Math.abs(b.x - a.x), Math.abs(b.z - a.z)) * 180) / Math.PI;
  };
  assert.ok(lean('tees', 0, -1) < 2);
  assert.ok(lean('tyne', 1, 2) < 2);
  assert.ok(lean('harbour', 1, -1) < 2);
  assert.ok(lean('wansbeck', 0, 1) > 88);
});

test('the streets of the old town stand where the plan puts them, or the departure is written down', () => {
  // The town of now still stands at the departed scale until the change-over (plans/town-layout/PLAN.md, step 4), so its roads are
  // compared with the plan at that scale — not at TOWN_PLACE.southScale, which the 1911 town has used since step 3a-2 slice 2.
  const nowPlace = { ...P.TOWN_PLACE, southScale: 0.72 };
  // The departures the town of now still stands at, with the metres written down for each. TOWN_DEPARTURES loses a row in the step
  // that mends the 1911 town (tees and wansbeck went in 3a-2 slice 2); the town of now keeps them all until step 4.
  const nowDepartures = { tees: 9, tyne: 6, harbour: 16, wharfe: 48, wansbeck: 13 };
  const place = { tees: ['thames', 'x'], tyne: ['tyne', 'x'], harbour: ['harbour-street-south', 'x'], wharfe: ['severn', 'x'], wansbeck: ['wansbeck', 'z'] };
  for (const [id, [ribbon, axis]] of Object.entries(place)) {
    const r = road(ribbon);
    let worst = 0;
    const at = axis === 'x' ? (r.xMin + r.xMax) / 2 : (r.zMin + r.zMax) / 2;
    const allowed = nowDepartures[id] ?? 6;
    const { line, part } = P.PLAN_STREETS.find((s) => s.id === id);
    for (const [x, y] of line) worst = Math.max(worst, Math.abs(P.toGame(part, x, y, nowPlace)[axis] - at));
    assert.ok(worst <= allowed, `${id}: ${worst.toFixed(1)} m off, ${allowed} written down`);
    if (allowed > 6) assert.ok(worst > allowed - 2, `${id}: only ${worst.toFixed(1)} m off, ${allowed} written down`);
  }
});

test('nothing breaks between the two parts: streets that meet in Itchen Street are drawn at one scale', () => {
  const street = (id) => P.PLAN_STREETS.find((s) => s.id === id);
  const end = (id, i) => P.toGame(street(id).part, ...street(id).line.at(i));
  const near = (a, b, m) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < m, JSON.stringify([a, b]));
  near(end('itchen-east', -1), end('tyne', 0), 1);
  near(end('wharfe', 0), P.toGame('old', ...street('itchen-west').line[3]), 1);
  near(end('wansbeck', 0), end('wharfe', -1), 1);
  near(end('wansbeck', -1), end('harbour', -1), 1);
  near(end('thames', 0), end('itchen-east', 0), 0.01);
});
