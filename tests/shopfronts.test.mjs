// C-122: Thames Street veranda shopfronts. Rules read from shopfrontPlan.ts, the data the builder draws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLedger } from './ledgers.mjs';
import {
  SHOPFRONT_SLOTS,
  SHOP_OCCUPANTS,
  THAMES_CARRIAGEWAY_X,
  VERANDA,
  layoutShopfronts,
  verandaFrame,
} from '../src/sim/shopfrontPlan.ts';
import { STATIC_PROP_COLLIDERS, WORLD_COLLIDERS } from '../src/sim/terrain.ts';
import { VEHICLE_SPECS } from '../src/sim/vehicles/vehicleSpecs.ts';
const { TOWN_BUILDINGS } = await import('../src/sim/townBuildings.ts');
const { behindKerb } = await import('../src/sim/thamesStreet.ts');

const history = readLedger('HISTORY.md');
const h062 = history.split('\n').find((l) => l.startsWith('| H-062 |'));

test('C-122: every shop name is written as HISTORY.md H-062 writes it, once, with no hotel or bar', () => {
  assert.ok(h062, 'H-062 row present');
  const seen = new Set();
  for (const slot of SHOPFRONT_SLOTS) {
    if (slot.verandaOnly) continue;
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
  assert.equal(m.slot.side, 'east');
  const post = TOWN_BUILDINGS.find((b) => b.title === 'Chief Post Office');
  assert.ok(m.slot.zMin >= post.z - post.w / 2 - 1 && m.slot.zMax <= post.z + post.w / 2 + 1, `M'Diarmid ${m.slot.zMin}..${m.slot.zMax} faces the Post Office`);
});

test('C-122: verandas stay on the footpath and the shop bodies inside the solid blocks', () => {
  for (const l of layoutShopfronts()) {
    const edge = THAMES_CARRIAGEWAY_X[l.slot.side];
    if (l.slot.side === 'east') assert.ok(l.verandaEdgeX > edge, `${l.slot.id}: veranda ${l.verandaEdgeX} reaches the carriageway`);
    else assert.ok(l.verandaEdgeX < edge, `${l.slot.id}: veranda ${l.verandaEdgeX} reaches the carriageway`);
    // East bodies sit in a block collider (the car can never enter a shop). West bodies are behind the
    // Thames-Severn civic block face (behindKerb('west', 2.5)), which the car cannot pass either.
    const zMid = (l.slot.zMin + l.slot.zMax) / 2;
    if (l.slot.side === 'east') {
      const x = l.frontX + 0.5;
      assert.ok(
        WORLD_COLLIDERS.some((c) => x >= c.minX && x <= c.maxX && zMid >= c.minZ && zMid <= c.maxZ),
        `${l.slot.id}: body at (${x}, ${zMid}) is not inside a block collider`
      );
    } else {
      assert.ok(l.body.xMax <= behindKerb('west', 3.4), `${l.slot.id}: body front ${l.body.xMax} behind the west block face`);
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
    for (let i = 1; i < zs.length; i++) assert.ok(zs[i] - zs[i - 1] <= VERANDA.maxPostSpacingM + 1.2, `${l.slot.id}: posts ${zs[i - 1]}..${zs[i]} too far apart`);
  }
});

test('C-220: the footpath of the east side is covered from Thorne to Marshall but for the Empire Hotel, over its whole width, as in REF-059', () => {
  const east = layoutShopfronts().filter((l) => l.slot.side === 'east' && l.slot.zMin >= 36 && l.slot.zMax <= 76).sort((a, b) => a.slot.zMin - b.slot.zMin);
  assert.ok(east.length >= 5 && east[0].slot.zMin === 36.5 && east.at(-1).slot.zMax === 75.5);
  // The hotel had none on the plate of the 1880s (REF-076), where its name is carved at the height a roof would take.
  const hotel = TOWN_BUILDINGS.find((b) => b.row?.id === 'empire-hotel');
  for (let i = 1; i < east.length; i++) {
    const [from, to] = [east[i - 1].slot.zMax, east[i].slot.zMin];
    if (from !== to) assert.deepEqual([from, to], [hotel.z - hotel.w / 2, hotel.z + hotel.w / 2], `gap before ${east[i].slot.id}`);
  }
  for (const l of layoutShopfronts()) {
    const v = l.veranda;
    const depth = Math.abs(l.verandaEdgeX - l.frontX);
    assert.ok(depth > 4.5 && depth < 4.6, `${l.slot.id}: ${depth.toFixed(2)} m deep, the footpath is 4.6 m`);
    assert.ok(v.eaveBottomM > 2.9 && v.eaveBottomM < 3.3, 'read off REF-059: 3.15 m under the deep board, to 5 %');
    assert.ok(v.roofAtWallM > v.roofAtEdgeM && v.roofAtWallM + v.bulgeM < 5.1, 'falls to the street and starts under the parapet');
  }
  assert.ok(new Set(east.map((l) => l.slot.veranda)).size === 3, 'roofs that step from shop to shop');
});

test('C-220: every beam of a veranda rests at both ends, on the plate at the wall and over a post at the kerb, under the roof', () => {
  const into = (a, b) => Math.min(Math.max(a.x0, a.x1), Math.max(b.x0, b.x1)) - Math.max(Math.min(a.x0, a.x1), Math.min(b.x0, b.x1));
  const level = (a, b) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  for (const l of layoutShopfronts()) {
    const { plate, beams, corbels, board } = verandaFrame(l);
    const wall = { x0: l.frontX, x1: l.frontX - l.outward };
    assert.ok(into(plate, wall) > 0.04 && plate.thick === l.slot.zMax - l.slot.zMin, `${l.slot.id}: the plate is let into the wall`);
    assert.equal(beams.length, l.posts.length);
    beams.forEach((b, i) => {
      assert.ok(into(b, plate) > 0.05 && level(b, plate) > 0.1, `${l.slot.id}: beam ${i} ends short of the wall`);
      assert.ok(into(b, board) > 0.02 && level(b, board) > 0.1, `${l.slot.id}: beam ${i} ends short of the kerb`);
      assert.ok(Math.abs(b.z - l.posts[i].z) < 1e-9 && b.y0 - l.veranda.eaveBottomM < 0.03, `${l.slot.id}: beam ${i} lies over its post`);
      assert.ok(b.y1 < l.veranda.roofAtEdgeM, `${l.slot.id}: beam ${i} pokes through the roof`);
      assert.ok(into(corbels[i], wall) > 0.04 && corbels[i].y1 === plate.y0, `${l.slot.id}: corbel ${i} carries the plate`);
    });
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

test('C-122: posts stand on the kerb, off the walkers\' lines and outside the car at the C-123 footpath spots', () => {
  // Car spots from the C-123 smoke step (tests/smoke.mjs): the car pulled up on a footpath, along the street.
  const carSpots = [
    { name: 'mrs-kensington-pickup', x: behindKerb('west', 1.1), z: 13 },
    { name: 'thames-tree-guard', x: behindKerb('east', -4.2), z: 31.4 },
  ];
  const walkerLines = [behindKerb('east', 1.3), behindKerb('east', 0.95), behindKerb('west', 1.3)]; // footpath walker x lines in oamaruTraffic.ts
  const half = VERANDA.postSizeM * 0.5;
  const fp = VEHICLE_SPECS['model-t'].footprint;
  for (const l of layoutShopfronts()) {
    const kerb = THAMES_CARRIAGEWAY_X[l.slot.side];
    for (const p of l.posts) {
      const inFromKerb = (p.x - kerb) * -l.outward;
      assert.ok(inFromKerb >= half && inFromKerb <= 0.25, `${l.slot.id} post at x ${p.x} is not on the kerb (${inFromKerb.toFixed(2)} m in)`);
      for (const wx of walkerLines) assert.ok(Math.abs(p.x - wx) >= 0.45, `${l.slot.id} post at x ${p.x} stands in the walkers' line x ${wx}`);
      for (const c of carSpots) {
        const inside =
          Math.abs(p.x - c.x) < fp.halfWidth + half + 0.05 && p.z > c.z - fp.rear - half - 0.05 && p.z < c.z + fp.front + half + 0.05;
        assert.ok(!inside, `${l.slot.id} post (${p.x}, ${p.z}) is inside the car at ${c.name}`);
      }
    }
  }
});
