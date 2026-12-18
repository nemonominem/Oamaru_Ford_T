// C-122: Thames Street veranda shopfronts. Rules read from shopfrontPlan.ts, the data the builder draws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SHOPFRONT_SLOTS,
  SHOP_OCCUPANTS,
  THAMES_CARRIAGEWAY_X,
  VERANDA,
  layoutShopfronts,
} from '../src/sim/shopfrontPlan.ts';
import { STATIC_PROP_COLLIDERS, WORLD_COLLIDERS } from '../src/sim/terrain.ts';

const history = readFileSync(new URL('../HISTORY.md', import.meta.url), 'utf8');
const h062 = history.split('\n').find((l) => l.startsWith('| H-062 |'));

test('C-122: every shop name is written as HISTORY.md H-062 writes it, once, with no hotel or bar', () => {
  assert.ok(h062, 'H-062 row present');
  const seen = new Set();
  for (const slot of SHOPFRONT_SLOTS) {
    const o = SHOP_OCCUPANTS[slot.id];
    assert.ok(o, `${slot.id} has an occupant entry (name null = plain fascia)`);
    if (!o.name) continue;
    assert.ok(h062.includes(o.name), `${slot.id}: "${o.name}" is not in H-062`);
    assert.ok(!seen.has(o.name), `${o.name} used twice`);
    seen.add(o.name);
    assert.doesNotMatch(`${o.name} ${o.trade}`, /hotel|\bbar\b|tavern|\binn\b|spirits|wine|ale\b/i, `${slot.id}: no bar signs (H-010)`);
  }
});

test("C-122: J. M'Diarmid stands opposite the Post Office (H-062), the only placed name", () => {
  const layouts = layoutShopfronts();
  const m = layouts.find((l) => l.occupant.name === "J. M'Diarmid");
  assert.ok(m, "M'Diarmid has a shop");
  // Chief Post Office: x -126, z -20, facing east across Thames St.
  assert.equal(m.slot.side, 'east');
  assert.ok(m.slot.zMin <= -20 && m.slot.zMax >= -20, `M'Diarmid slot ${m.slot.zMin}..${m.slot.zMax} faces z -20`);
});

test('C-122: verandas stay on the footpath and the shop bodies inside the solid blocks', () => {
  for (const l of layoutShopfronts()) {
    const edge = THAMES_CARRIAGEWAY_X[l.slot.side];
    if (l.slot.side === 'east') assert.ok(l.verandaEdgeX > edge, `${l.slot.id}: veranda ${l.verandaEdgeX} reaches the carriageway`);
    else assert.ok(l.verandaEdgeX < edge, `${l.slot.id}: veranda ${l.verandaEdgeX} reaches the carriageway`);
    // East bodies sit in a block collider (the car can never enter a shop). West bodies are behind the
    // Thames-Severn civic block face (x -114), which the car cannot pass either.
    const zMid = (l.slot.zMin + l.slot.zMax) / 2;
    if (l.slot.side === 'east') {
      const x = l.frontX + 0.5;
      assert.ok(
        WORLD_COLLIDERS.some((c) => x >= c.minX && x <= c.maxX && zMid >= c.minZ && zMid <= c.maxZ),
        `${l.slot.id}: body at (${x}, ${zMid}) is not inside a block collider`
      );
    } else {
      assert.ok(l.body.xMax <= -114.9, `${l.slot.id}: body front ${l.body.xMax} behind the west block face`);
    }
  }
});

test('C-122: slots on one side never overlap, and every veranda has posts at a sane spacing', () => {
  const layouts = layoutShopfronts();
  for (const side of ['east', 'west']) {
    const s = layouts.filter((l) => l.slot.side === side).sort((a, b) => a.slot.zMin - b.slot.zMin);
    for (let i = 1; i < s.length; i++) assert.ok(s[i].slot.zMin >= s[i - 1].slot.zMax - 1e-6, `${s[i].slot.id} overlaps ${s[i - 1].slot.id}`);
  }
  for (const l of layouts) {
    assert.ok(l.posts.length >= (l.slot.abutsPrevious ? 1 : 2), `${l.slot.id}: ${l.posts.length} posts`);
    const zs = [...l.posts.map((p) => p.z)].sort((a, b) => a - b);
    for (let i = 1; i < zs.length; i++) assert.ok(zs[i] - zs[i - 1] <= VERANDA.maxPostSpacingM + 2.4, `${l.slot.id}: posts ${zs[i - 1]}..${zs[i]} too far apart`);
  }
});

test('C-122: no veranda post stands in a tree guard or telegraph pole', () => {
  for (const l of layoutShopfronts()) {
    for (const p of l.posts) {
      for (const c of STATIC_PROP_COLLIDERS) {
        const d = Math.hypot(c.x - p.x, c.z - p.z);
        assert.ok(d >= c.radius + VERANDA.postSizeM * 0.5, `${l.slot.id} post (${p.x}, ${p.z}) inside ${c.label} at (${c.x}, ${c.z})`);
      }
    }
  }
});
