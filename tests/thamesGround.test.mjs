// H-162: Thames Street's ground after the photograph from above: gutter, crossing, horses in the middle, cars at the kerb.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { GUTTER_SLABS, GUTTER_SPANS, behindKerb, gutterDip, HITCHING_RAIL, HITCHING_RAILS, THAMES_CENTRE_X, THAMES_CROSSING, THAMES_FRONT_BEHIND_KERB, THAMES_KERB, THAMES_KERBSIDE, THAMES_KERB_HALF, THAMES_TREE_ROW } =
  await import('../src/sim/thamesStreet.ts');
const { STANDING_CARS, STANDING_CARTS, awayInRace, standingCarPlace } = await import('../src/sim/standingCarts.ts');
const { STREET_TREES, TREE_GUARD } = await import('../src/sim/vegetation.ts');
const { FOOTPATH_RECTS, ROAD_RIBBON_SPECS, getRenderedGroundHeight } = await import('../src/sim/terrain.ts');
const { GROUND_MESH, GROUND_MESH_STEP_M } = await import('../src/sim/countryside.ts');
const { cartSolid } = await import('../src/sim/terrain.ts').then((m) => ({ cartSolid: (id, mode) => m.getActiveWorldColliders(mode).find((b) => b.label === `Standing Carts: ${id}`) }));

const row = (sign) => STREET_TREES.filter((t) => Math.abs(t.x - THAMES_CENTRE_X - sign * THAMES_TREE_ROW) < 0.1).map((t) => t.z).sort((a, b) => a - b);

test('a gutter runs along the east side only, and the slabs lie over it', () => {
  assert.ok(THAMES_KERBSIDE.east.gutterM > 0.3 && THAMES_KERBSIDE.east.gutterM < 0.4);
  assert.equal(THAMES_KERBSIDE.west.gutterM, null);
  assert.notEqual(THAMES_KERBSIDE[GUTTER_SLABS.side].gutterM, null);
});

test('the gutter lies below the road, beside footpaths only, and stops at the side streets', () => {
  const inGutter = behindKerb('east', -0.2);
  const onRoad = behindKerb('east', -0.6);
  for (const [a, b] of GUTTER_SPANS) {
    const z = (a + b) / 2;
    const step = getRenderedGroundHeight(onRoad, z) - getRenderedGroundHeight(inGutter, z);
    assert.ok(Math.abs(step - THAMES_KERBSIDE.east.gutterDeepM) < 0.01, `z ${z}: ${step}`);
    for (const end of [a, b]) assert.ok(FOOTPATH_RECTS.some((r) => r.xMin === THAMES_KERB.east && r.zMin <= end && r.zMax >= end), `footpath beside ${end}`);
  }
  for (const z of [0, -68, -104]) assert.equal(gutterDip(inGutter, z), 0, `free at ${z}`);
  assert.equal(gutterDip(behindKerb('west', -0.2), 40), 0);
});

test('where the ground mesh is let down under the gutter, road or footpath covers it', () => {
  const bare = [];
  const covers = [...FOOTPATH_RECTS, ...ROAD_RIBBON_SPECS];
  for (let x = GROUND_MESH.minX; x <= GROUND_MESH.maxX; x += GROUND_MESH_STEP_M)
    for (let z = GROUND_MESH.minZ; z <= GROUND_MESH.maxZ; z += GROUND_MESH_STEP_M)
      if (gutterDip(x, z, GROUND_MESH_STEP_M) > 0 && !covers.some((r) => x >= r.xMin && x <= r.xMax && z >= r.zMin && z <= r.zMax)) bare.push([x, z]);
  assert.deepEqual(bare, []);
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
