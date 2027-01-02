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
  assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - 527) < 0.01);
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

test('H-177: plan-table connections and gaps are measured, not assumed to be real junctions', () => {
  const street = (id) => P.PLAN_STREETS.find((s) => s.id === id);
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const pointSegmentDetail = (p, a, b) => {
    const rx = b[0] - a[0], ry = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * rx + (p[1] - a[1]) * ry) / (rx * rx + ry * ry)));
    const q = [a[0] + t * rx, a[1] + t * ry];
    return [distance(p, q), p, q];
  };
  const pointSegment = (p, a, b) => pointSegmentDetail(p, a, b)[0];
  const segments = (line) => line.slice(1).map((b, i) => [line[i], b]);
  // The same all-segment-pairs, 101-samples-per-segment minimum as tools/measure/snapshot_targets.py.
  const minimumGap = (aLine, bLine) => {
    let best = [Infinity, null, null];
    for (const [a, b] of segments(aLine)) {
      for (const [c, d] of segments(bLine)) {
        for (let i = 0; i <= 100; i++) {
          const t = i / 100;
          const p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
          const [gap, , q] = pointSegmentDetail(p, c, d);
          if (gap < best[0]) best = [gap, p, q];
        }
      }
    }
    return best;
  };
  // The same all-vertices, exactly-one-shared-vertex rule as snapshot_targets.py.
  const sharedVertex = (aLine, bLine, label) => {
    const hits = [];
    for (const p of aLine) for (const q of bLine) if (distance(p, q) < 1e-9) hits.push(p);
    assert.equal(hits.length, 1, `${label}: expected one shared vertex, found ${hits.length}`);
    return hits[0];
  };
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const intersects = (a, b, c, d) => {
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
    const denominator = cross(r, s);
    if (Math.abs(denominator) < 1e-9) return false;
    const ca = [c[0] - a[0], c[1] - a[1]];
    const t = cross(ca, s) / denominator, u = cross(ca, r) / denominator;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  };

  const itchenWest = street('itchen-west'), tees = street('tees'), tyne = street('tyne'), wansbeck = street('wansbeck');
  const teesGap = pointSegment(tees.line[0], itchenWest.line[0], itchenWest.line[1]);
  assert.ok(Math.abs(teesGap - 1.22) < 0.02, `Tees/Itchen west gap ${teesGap}`);
  const endpointGap = distance(street('itchen-east').line.at(-1), tyne.line[0]);
  assert.ok(Math.abs(endpointGap - 0.20) < 1e-9, `Itchen east/Tyne endpoint gap ${endpointGap}`);
  const [tyneGap, tynePoint, wansbeckPoint] = minimumGap(tyne.line, wansbeck.line);
  assert.ok(Math.abs(tyneGap - 4.57) < 0.03, `Tyne/Wansbeck gap ${tyneGap}`);
  assert.ok(distance(tynePoint, [144.7, -221.3]) < 0.02, `Tyne nearest point ${tynePoint}`);
  assert.ok(distance(wansbeckPoint, [145.3, -225.83]) < 0.02, `Wansbeck nearest point ${wansbeckPoint}`);

  const teesWansbeck = sharedVertex(tees.line, wansbeck.line, 'Tees/Wansbeck');
  assert.deepEqual(teesWansbeck, [21.6, -241]);
  assert.equal(tees.line.findIndex((p) => distance(p, teesWansbeck) < 1e-9), tees.line.length - 1, 'Tees ends at the shared vertex');
  assert.equal(wansbeck.line.findIndex((p) => distance(p, teesWansbeck) < 1e-9), 1, 'Tees/Wansbeck is an interior Wansbeck vertex, not a shared endpoint');
  assert.deepEqual(sharedVertex(street('harbour').line, wansbeck.line, 'Harbour/Wansbeck'), [187.6, -220.2]);
  assert.deepEqual(sharedVertex(street('wharfe').line, wansbeck.line, 'Wharfe/Wansbeck'), [-97.1, -259.1]);
  for (const other of [tees, tyne]) {
    for (const [a, b] of segments(street('harbour').line)) {
      for (const [c, d] of segments(other.line)) {
        assert.equal(intersects(a, b, c, d), false, `Harbour must not be drawn as crossing ${other.id}`);
      }
    }
  }
});
