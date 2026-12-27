// H-161: Thames Street's ground after the photograph from above: gutter, crossing, horses in the middle, cars at the kerb.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { GUTTER_SLABS, HITCHING_RAIL, HITCHING_RAILS, THAMES_CENTRE_X, THAMES_CROSSING, THAMES_FRONT_BEHIND_KERB, THAMES_KERB, THAMES_KERBSIDE, THAMES_KERB_HALF, THAMES_TREE_ROW } =
  await import('../src/sim/thamesStreet.ts');
const { STANDING_CARS, STANDING_CARTS, awayInRace, standingCarPlace } = await import('../src/sim/standingCarts.ts');
const { STREET_TREES, TREE_GUARD } = await import('../src/sim/vegetation.ts');
const { cartSolid } = await import('../src/sim/terrain.ts').then((m) => ({ cartSolid: (id, mode) => m.getActiveWorldColliders(mode).find((b) => b.label === `Standing Carts: ${id}`) }));

const row = (sign) => STREET_TREES.filter((t) => Math.abs(t.x - THAMES_CENTRE_X - sign * THAMES_TREE_ROW) < 0.1).map((t) => t.z).sort((a, b) => a - b);

test('a gutter runs along the east side only, and the slabs lie over it', () => {
  assert.ok(THAMES_KERBSIDE.east.gutterM > 0.3 && THAMES_KERBSIDE.east.gutterM < 0.4);
  assert.equal(THAMES_KERBSIDE.west.gutterM, null);
  assert.notEqual(THAMES_KERBSIDE[GUTTER_SLABS.side].gutterM, null);
});

test('both rows of trees leave the crossing free, 18 m from tree to tree', () => {
  for (const sign of [-1, 1]) {
    const z = row(sign);
    assert.ok(z.length > 10, 'the row was found');
    const before = Math.max(...z.filter((v) => v < THAMES_CROSSING.z));
    const after = Math.min(...z.filter((v) => v > THAMES_CROSSING.z));
    assert.ok(Math.abs(after - before - THAMES_CROSSING.gapM) < 0.5, `gap ${after - before}`);
    assert.ok(Math.abs((after + before) / 2 - THAMES_CROSSING.z) < 0.5);
  }
});

test('carts wait between the tree rows and touch no guard; those on the course are gone in the Race', () => {
  for (const c of STANDING_CARTS) {
    const box = cartSolid(c.id, 'free');
    assert.ok(box, c.id);
    assert.ok(box.minX > THAMES_CENTRE_X - THAMES_TREE_ROW + TREE_GUARD.radius && box.maxX < THAMES_CENTRE_X + THAMES_TREE_ROW - TREE_GUARD.radius, `${c.id} ${box.minX} ${box.maxX}`);
    assert.equal(cartSolid(c.id, 'race') === undefined, awayInRace(c), c.id);
    assert.ok(Math.abs(c.z - THAMES_CROSSING.z) > THAMES_CROSSING.gapM / 2, `${c.id} stands in the crossing`);
  }
});

test('motor cars stand at the kerbs, outside the lane, and off the crossing', () => {
  for (const car of STANDING_CARS) {
    const { x, z } = standingCarPlace(car);
    const off = Math.abs(x - THAMES_CENTRE_X);
    assert.ok(off < THAMES_KERB_HALF - 0.9 && off > THAMES_KERB_HALF - 2, `${off}`);
    assert.ok(Math.abs(z - THAMES_CROSSING.z) > THAMES_CROSSING.gapM / 2);
  }
});

test('hitching rails stand on the footpath, at the kerb', () => {
  for (const { side } of HITCHING_RAILS) {
    assert.ok(HITCHING_RAIL.behindKerbM > THAMES_KERBSIDE[side].kerbM + HITCHING_RAIL.postM / 2);
    assert.ok(HITCHING_RAIL.behindKerbM < THAMES_FRONT_BEHIND_KERB / 4);
  }
  assert.ok(THAMES_KERB.west < THAMES_KERB.east);
});
