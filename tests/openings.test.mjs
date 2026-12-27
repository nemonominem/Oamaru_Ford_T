// U-041: the doors and windows of the town and the rooms behind them: composition rules (openings.ts), the table the shader reads
// (openingsMaterial.ts), the pictures (roomPictures.ts) and what a building costs to draw.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readLedger } from './ledgers.mjs';
import * as THREE from 'three';

const { FLOOR_H, TOWN_BUILDINGS, bayCount, bayWidth } = await import('../src/sim/townBuildings.ts');
const { JOINERY, KINDS, NEIGHBOUR_M, TRIMS, USES, airBefore, layoutShop, isDoorway, planOpenings, wallBills, wallsOf } = await import('../src/sim/openings.ts');
const { frontLayout, frontOpenings } = await import('../src/sim/frontLayout.ts');
const { ROOMS, ROOM_KINDS } = await import('../src/sim/roomKinds.ts');
const { PICTURE_IDS, PICTURE_PX, paintPicture, pictureOf } = await import('../src/sim/render/roomPictures.ts');
const { OpeningsTable, openingLine } = await import('../src/sim/render/openingsMaterial.ts');
const { buildOpenings } = await import('../src/sim/render/openingsMesh.ts');
const { layoutShopfronts } = await import('../src/sim/shopfrontPlan.ts');

const plans = TOWN_BUILDINGS.map((b, i) => ({ b, i, ...planOpenings(b, i) }));
const shops = layoutShopfronts().map((l, i) => layoutShop(l, 0, i));
const history = readLedger('HISTORY.md');

test('U-041: every open door and every window has a room, from the table, that its use may have', () => {
  for (const o of [...plans.flatMap((p) => p.openings), ...shops.flat()]) {
    assert.ok(ROOMS[o.room], `${o.kind}: no room ${o.room}`);
    assert.ok(o.box.u0 < o.u - o.w / 2 && o.box.u1 > o.u + o.w / 2, `${o.room}: the room is as wide as its ${o.kind}`);
    assert.ok(o.box.y0 <= o.y0 && o.box.y1 >= o.y1, `${o.room}: the ${o.kind} lies between floor and ceiling`);
  }
  for (const { b, openings } of plans) {
    // A measured front may have its street door shut, as in its photograph (the Athenaeum).
    const shut = openings.some((o) => o.kind === 'closed doors') && !openings.some((o) => isDoorway(o.kind));
    assert.equal(shut || openings.some((o) => isDoorway(o.kind)), USES[b.use].open, `${b.title}: a door that stands open shows its room`);
  }
  for (const s of shops) assert.equal(s.length, 3, 'a shop on Thames Street has a door and two windows');
});

test('U-041: no bar, and electric light in the Opera House alone (H-010, H-033)', () => {
  assert.doesNotMatch(JSON.stringify([ROOMS, PICTURE_IDS]), /\bales?\b|beer|spirits|whisky|\bwine|barman/i);
  for (const { b, openings } of plans) {
    for (const o of openings) assert.equal(ROOMS[o.room].lamp.electric ?? false, b.use === 'opera house', `${b.title}: ${o.room}`);
  }
});

test('U-041: every room and every use says what it rests on; what it cites is in HISTORY.md', () => {
  for (const [name, { basis }] of [...Object.entries(ROOMS), ...Object.entries(USES)]) {
    assert.ok(basis.length > 6, `${name}: no basis`);
    const cited = basis.match(/H-\d{3}/g) ?? [];
    assert.ok(cited.length || /assumed/.test(basis), `${name}: neither a source nor "assumed"`);
    for (const h of cited) assert.ok(history.includes(`| ${h} |`), `${name}: ${h} is not in HISTORY.md`);
  }
  for (const kind of ROOM_KINDS) {
    const used = plans.some((p) => p.openings.some((o) => o.room === kind)) || shops.flat().some((o) => o.room === kind);
    assert.ok(used || ['bookshop', 'counting house', 'forge'].includes(kind), `${kind} is used nowhere`);
  }
});

test('U-041: a wall with air before it has windows on every floor; one without says why', () => {
  for (const { b, report } of plans) {
    const around = b.row && frontLayout(b).plan;
    assert.equal(report.length, (around?.length ?? 4) * b.floors);
    for (const r of report) {
      const plan = b.row?.side?.wall === r.wall && b.row.side;
      // Of a building that is no rectangle every wall is measured, or blind for want of a picture.
      if (around) assert.ok(r.openings || /no picture/.test(r.reason), `${b.title}: ${r.wall} wall, floor ${r.storey}: ${r.reason}`);
      else if (plan) assert.ok(r.openings === (r.storey ? 0 : plan.doors.length + plan.windows.length) && (r.openings || /plan of 1911/.test(r.reason)), `${b.title}: ${r.wall} wall is not as on the plan`);
      else if (r.wall === 'back' && b.row && r.openings === 0) assert.match(r.reason, /nothing seen|next building/);
      else if (r.wall === 'front' || airBefore(b, r.wall) >= NEIGHBOUR_M) assert.ok(r.openings >= (b.row && (r.wall === 'front' && bayCount(b) === 1) ? 1 : 2), `${b.title}: ${r.wall} wall, floor ${r.storey}: ${r.openings} openings (${r.reason})`);
      // Measured windows are there however near the neighbour stands.
      else if (!b.row || !frontOpenings(b, r.wall)) assert.match(r.reason, /next building/);
    }
  }
});

test('U-041: openings keep clear of pilasters, stringcourses, bills, the ends of the wall and each other', () => {
  for (const { b, i, openings } of plans) {
    const walls = wallsOf(b);
    for (const o of openings) {
      // A measured front is held to its photograph instead (frontMeasures.test.mjs).
      if (b.row && ((o.wall === 'front' && frontLayout(b).measured) || frontLayout(b).plan)) continue;
      const jamb = TRIMS[KINDS[o.kind].trim].jambM;
      const [u0, u1] = [o.u - o.w / 2, o.u + o.w / 2];
      const at = `${b.title}, ${o.wall} wall, floor ${o.storey}, bay ${o.bay}`;
      assert.ok(o.w > 0.78, `${at}: ${o.kind} ${o.w.toFixed(2)} m wide`);
      assert.ok(Math.max(-u0, u1) + jamb < walls[o.wall].lengthM / 2 - 0.35, `${at}: at the corner`);
      assert.ok(o.y1 + jamb < (b.row ? frontLayout(b).levels[o.storey + 1] : (o.storey + 1) * FLOOR_H) - 0.14, `${at}: in the stringcourse above`);
      if (o.wall === 'front') {
        const piers = b.row ? [] : Array.from({ length: bayCount(b) + 1 }, (_, c) => (c - bayCount(b) / 2) * bayWidth(b));
        for (const pilaster of piers) {
          assert.ok(u1 + (isDoorway(o.kind) ? 0 : jamb) <= pilaster - 0.23 || u0 - (isDoorway(o.kind) ? 0 : jamb) >= pilaster + 0.23, `${at}: behind a pilaster`);
        }
      }
      for (const q of wallBills(b, i)) {
        if (q.wall !== o.wall) continue;
        assert.ok(Math.abs(q.u - o.u) >= (q.w + o.w) / 2 || q.y - q.h / 2 >= o.y1 || q.y + q.h / 2 <= o.y0, `${at}: under a ${q.kind}`);
      }
      for (const other of openings) {
        if (other === o || other.wall !== o.wall || other.storey !== o.storey) continue;
        assert.ok(Math.abs(other.u - o.u) >= (other.w + o.w) / 2 + 0.2, `${at}: into the next opening`);
      }
    }
  }
});

test('U-041: the layout is the same every time, and the pictures too', () => {
  assert.deepEqual(planOpenings(TOWN_BUILDINGS[8], 8), planOpenings(TOWN_BUILDINGS[8], 8));
  assert.deepEqual(paintPicture('groceryBack'), paintPicture('groceryBack'));
});

test('U-041: pictures that stand free are see-through round the edge, the others cover everything', () => {
  for (const id of PICTURE_IDS) {
    const px = paintPicture(id);
    let [open, solid] = [0, 0];
    for (let k = 3; k < px.length; k += 4) px[k] < 128 ? open++ : solid++;
    if (pictureOf(id).free) assert.ok(open > px.length / 16 && solid > px.length / 100, `${id}: ${open} open, ${solid} painted`);
    else assert.equal(open, 0, `${id}: holes in a wall`);
  }
  assert.equal(PICTURE_PX, 256);
});

test('U-041: the table holds a line for each opening, in the measures the shader reads', () => {
  const table = new OpeningsTable();
  const o = plans[2].openings[0];
  const line = openingLine(o, true);
  assert.equal(line.length, 32);
  assert.ok(line.every(Number.isFinite));
  assert.equal(line[8], ROOM_KINDS.indexOf(o.room));
  assert.equal(line[9], JOINERY[KINDS[o.kind].joinery]);
  const id = table.add(o, true);
  table.finish();
  const { data, width } = table.texture.image;
  const at = (Math.floor(id / 32) * width + (id % 32) * 8) * 4;
  line.forEach((v, i) => assert.ok(Math.abs(data[at + i] - v) < 1e-4, `texel ${i}`));
});

test('U-041: a building costs three draw calls and about ten triangles a window', () => {
  const mats = { openings: new THREE.MeshBasicMaterial(), stone: new THREE.MeshBasicMaterial(), joinery: new THREE.MeshBasicMaterial() };
  const table = new OpeningsTable();
  for (const { b, openings } of plans) {
    const { meshes } = buildOpenings(openings, table, mats, false, b.title);
    assert.ok(meshes.length <= 3);
    const triangles = meshes.reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0);
    assert.ok(triangles <= openings.length * 14, `${b.title}: ${triangles} triangles for ${openings.length} openings`);
    // Every face looks away from the wall or along it, never into it.
    const g = meshes[0].geometry;
    openings.forEach((o, i) => {
      assert.equal(g.getAttribute('normal').getX(i * 6) + 0, Math.fround(o.frame.nx) + 0);
      assert.equal(g.getAttribute('normal').getZ(i * 6) + 0, Math.fround(o.frame.nz) + 0);
    });
  }
  assert.equal(table.count, plans.reduce((n, p) => n + p.openings.length, 0));
});
