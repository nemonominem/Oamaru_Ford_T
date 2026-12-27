// C-196: the roofs of the town. Every building has a row; its roof is closed, faces outward, stays inside its parapet or just past
// its eaves, and its height is the one the chimneys are set by.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOWN_BUILDINGS, cornerReturn } from '../src/sim/townBuildings.ts';
import { PITCH_DEG, ROOF, ironUv, ridgeHeight, roofHeightAt, roofShape } from '../src/sim/townRoofs.ts';

const EPS = 1e-6;
const normal = (a, b, c) => {
  const u = b.map((v, i) => v - a[i]);
  const v = c.map((w, i) => w - a[i]);
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
};
const triangles = (points) => Array.from({ length: points.length / 3 }, (_, i) => points.slice(i * 3, i * 3 + 3));

test('a dressed corner front carries its parapet round, and nothing is claimed as seen without a photograph', () => {
  for (const b of TOWN_BUILDINGS) {
    if (cornerReturn(b)) assert.ok(b.roof.parapetRound, `${b.title}: corner building without a parapet round it`);
    if (b.roof.kind === 'twin gables') assert.ok(!b.roof.parapetRound, b.title);
    if (b.roof.basis === 'written') assert.ok(b.record, `${b.title}: a written basis needs its record`);
    if (b.record) assert.match(b.record.source, /^List \d+/, b.title);
  }
});

test('the iron covers the whole plan once, seen from above, at the height roofHeightAt() gives', () => {
  for (const b of TOWN_BUILDINGS) {
    const { roof, w, d, title } = b;
    const { iron } = roofShape(roof, w, d);
    const slopes = triangles(iron).filter(([p, q, r]) => normal(p, q, r)[1] > EPS);
    const inset = roof.parapetRound ? ROOF.parapetThick + ROOF.gutter + 0.05 : 0.9;
    for (let i = 0; i <= 12; i++) {
      for (let j = 0; j <= 12; j++) {
        // Off the ridges and valleys, where two triangles share an edge.
        const x = -w / 2 + inset + ((w - 2 * inset) * (i + 0.013)) / 12.03;
        const z = -d / 2 + inset + ((d - 2 * inset) * (j + 0.007)) / 12.03;
        const over = slopes.flatMap(([p, q, r]) => {
          const area = (q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2]);
          const s = ((x - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (z - p[2])) / area;
          const t = ((q[0] - p[0]) * (z - p[2]) - (x - p[0]) * (q[2] - p[2])) / area;
          return s >= -EPS && t >= -EPS && s + t <= 1 + EPS ? [p[1] + s * (q[1] - p[1]) + t * (r[1] - p[1])] : [];
        });
        assert.ok(over.length > 0, `${title}: open to the sky at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        if (roof.kind !== 'mansard') assert.ok(over.some((y) => Math.abs(y - roofHeightAt(roof, w, d, x, z)) < 0.02), `${title}: height at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }
});

test('no roof stands outside its walls by more than the eaves, or higher than its pitch allows', () => {
  for (const { roof, w, d, title } of TOWN_BUILDINGS) {
    const over = roof.parapetRound ? -ROOF.parapetThick : ROOF.eave;
    const shape = roofShape(roof, w, d);
    for (const p of [...shape.iron, ...shape.wall, ...shape.pale, ...shape.glass]) {
      assert.ok(p.every(Number.isFinite), title);
      assert.ok(Math.abs(p[0]) <= w / 2 + over + EPS && Math.abs(p[2]) <= d / 2 + over + EPS, `${title}: ${p}`);
    }
    const top = ridgeHeight(roof, w, d);
    const cap = roof.lantern ? ROOF.lantern.rise + ROOF.lantern.cap : roof.vents ? ROOF.mansard.vent.h : 0;
    assert.ok(Math.max(...shape.iron.map((p) => p[1])) <= top + cap + 0.01, `${title}: above its ridge`);
    assert.ok(top > (roof.kind === 'lean' ? 0.3 : 1) && top < 7, `${title}: ridge ${top.toFixed(1)} m over the wall`);
  }
});

test('the slopes face the sky and the gable walls and window sides face away from the roof', () => {
  for (const { roof, w, d, title } of TOWN_BUILDINGS) {
    const shape = roofShape(roof, w, d);
    const gables = triangles(shape.wall).filter((t) => t.every((p) => Math.abs(p[2]) > d / 2 - 0.05));
    for (const [a, b, c] of gables) assert.ok(normal(a, b, c)[2] * a[2] > 0, `${title}: a gable faces inward`);
    if (!roof.parapetRound && !['hip', 'mansard', 'lean'].includes(roof.kind)) assert.ok(gables.length > 0, `${title}: no gable wall`);
    if (roof.lantern) assert.ok(shape.pale.length > 0, `${title}: no lantern`);
    // Undersides belong to the eaves alone.
    for (const [a, b, c] of triangles(shape.iron)) {
      if (normal(a, b, c)[1] < -EPS) assert.ok([a, b, c].every((p) => p[1] < 0.05), `${title}: iron turned upside down`);
    }
  }
});

test('the ribs run down the slope: along the eaves only u changes, up the slope only v', () => {
  const t = Math.tan((PITCH_DEG.hip * Math.PI) / 180);
  const [eaveA, eaveB, up] = ironUv([0, 0, 5], [4, 0, 5], [0, 5 * t, 0]);
  assert.ok(Math.abs(Math.abs(eaveB[0] - eaveA[0]) - 4) < EPS && Math.abs(eaveB[1] - eaveA[1]) < EPS);
  assert.ok(Math.abs(up[0] - eaveA[0]) < EPS && Math.abs(up[1] - eaveA[1] - Math.hypot(5, 5 * t)) < 1e-3);
});

test('C-196: most roofs are bare pale iron, a few are painted (REF-029)', () => {
  const painted = TOWN_BUILDINGS.filter((b) => b.roof.paint).length;
  assert.ok(painted >= 2 && painted <= TOWN_BUILDINGS.length / 5, `${painted} of ${TOWN_BUILDINGS.length} roofs are painted`);
});
