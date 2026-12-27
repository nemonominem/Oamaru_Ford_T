// Trees and shade as data: the rules of src/sim/vegetation.ts, checked against the ground they stand on. No renderer.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readLedger } from './ledgers.mjs';

const v = await import('../src/sim/vegetation.ts');
const { FOLIAGE_ATLAS, FOLIAGE_CELLS } = await import('../src/sim/foliageCells.ts');
const t = await import('../src/sim/terrain.ts');
const { KEEPER_HUT, isNearAnyTrack } = await import('../src/sim/railway.ts');
const { TROOPERS_MEMORIAL } = await import('../src/sim/troopersMemorial.ts');
const { THAMES_CENTRE_X, THAMES_KERB_HALF } = await import('../src/sim/thamesStreet.ts');
const { COURSE } = await import('../src/sim/raceCourse.ts');
const { STANDING_CARTS, standingCartPlace } = await import('../src/sim/standingCarts.ts');
const { layoutShopfronts } = await import('../src/sim/shopfrontPlan.ts');
const { sunWorldDirection, solarPosition } = await import('../src/sim/render/lightingTable.ts');

const plants = v.allPlants();
const free = plants.filter((p) => p.kind !== 'young-plane');
/** Half the width of a plant's crown, metres. */
const PLANT_WIDTH = (p) => v.PLANT_KINDS[p.kind].crown.halfWidth * p.heightM * Math.abs(p.wide);
const name = (p) => `${p.kind} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} (${p.site})`;
const sunAt = (day, hour) => sunWorldDirection(solarPosition(day, hour));

test('every tree and shrub stands on open grass: off roads, footpaths, railways, buildings and water', () => {
  const plots = new Map(v.PLANTED_PLOTS.map((p) => [p.id, p]));
  for (const p of free) {
    assert.equal(t.getTerrainHeightAndSurface(p.x, p.z, true).surface, 'grass', name(p));
    assert.ok(!isNearAnyTrack(p.x, p.z, 3.5), `${name(p)}: clear of the trains`);
    // Clear of every road, kerb, wall and post by a metre. A plot is solid itself, so inside one only its own box may answer.
    const { valid, reason } = t.checkTussockPlacement(p.x, p.z, 1);
    if (plots.has(p.site)) assert.ok(valid || reason.startsWith(`collider:${t.PLANTED_PLOT_LABEL}`), `${name(p)}: ${reason}`);
    else assert.ok(valid, `${name(p)}: ${reason}`);
  }
});

test('a plot lies on open grass, and all its plants inside its fence', () => {
  for (const plot of v.PLANTED_PLOTS) {
    for (let x = plot.minX - 0.5; x <= plot.maxX + 0.5; x += 0.5) {
      for (let z = plot.minZ - 0.5; z <= plot.maxZ + 0.5; z += 0.5) {
        const hits = t.WORLD_COLLIDERS.filter((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && !b.label.includes(plot.label));
        assert.deepEqual(hits.map((b) => b.label), [], `${plot.id} at ${x}, ${z}`);
        assert.equal(t.getTerrainHeightAndSurface(x, z, true).surface, 'grass', `${plot.id} at ${x}, ${z}`);
        assert.ok(!isNearAnyTrack(x, z, 2.5), `${plot.id} at ${x}, ${z}: railway`);
      }
    }
    const own = plants.filter((p) => p.site === plot.id);
    assert.ok(own.length >= 16, `${plot.id}: planted`);
    for (const p of own) assert.ok(p.x > plot.minX + 1 && p.x < plot.maxX - 1 && p.z > plot.minZ + 1 && p.z < plot.maxZ - 1, name(p));
    for (const kind of Object.keys(plot.mix)) assert.ok(own.some((p) => p.kind === kind), `${plot.id}: has ${kind}`);
    assert.ok(t.WORLD_COLLIDERS.some((b) => b.minX === plot.minX && b.maxZ === plot.maxZ && b.label.startsWith(t.PLANTED_PLOT_LABEL)), `${plot.id}: solid`);
  }
  for (const id of ['cape-plot']) {
    const p = v.PLANTED_PLOTS.find((q) => q.id === id);
    const halfAcres = ((p.maxX - p.minX) * (p.maxZ - p.minZ)) / 2023;
    assert.ok(halfAcres > 0.9 && halfAcres < 1.1, `${id}: about half an acre (H-088), is ${halfAcres.toFixed(2)} of one`);
  }
});

test('street trees: young planes in Thames Street only, in two rows down the middle of the roadway, clear of the traffic, posts, hut and memorial (H-068)', () => {
  const planes = plants.filter((p) => p.kind === 'young-plane');
  assert.equal(planes.length, v.STREET_TREES.length);
  assert.deepEqual(t.TREE_GUARD_COORDS, v.STREET_TREES.map((s) => [s.x, s.z]));
  for (const p of planes) {
    const fromMiddle = Math.abs(p.x - THAMES_CENTRE_X);
    assert.ok(p.z > -141 && p.z < 105, `${name(p)}: in Thames Street`);
    assert.ok(fromMiddle + v.TREE_GUARD.radius < THAMES_KERB_HALF && !t.isOnFootpath(p.x, p.z), `${name(p)}: in the roadway`);
    assert.ok(COURSE.half - fromMiddle - v.TREE_GUARD.radius > 6, `${name(p)}: room for two cars side by side between trees and rope`);
    for (const c of STANDING_CARTS) {
      const cart = standingCartPlace(c);
      assert.ok(Math.abs(p.x - cart.x) > v.TREE_GUARD.radius + 1.3 || Math.abs(p.z - cart.z) > 6, `${name(p)}: room for the cart ${c.id}`);
    }
    assert.ok(!isNearAnyTrack(p.x, p.z, 4), `${name(p)}: clear of the crossing`);
    for (const o of t.STATIC_PROP_COLLIDERS) {
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d > 1e-6) assert.ok(d > o.radius + v.TREE_GUARD.radius + 0.5, `${name(p)}: ${o.label} ${d.toFixed(2)} m off`);
    }
    for (const b of [KEEPER_HUT, TROOPERS_MEMORIAL]) assert.ok(Math.max(Math.abs(p.x - b.x), Math.abs(p.z - b.z)) > b.half + 1.5, name(p));
  }
  for (const p of planes) {
    for (const l of layoutShopfronts()) {
      if (Math.abs(l.frontX - p.x) > 6) continue;
      const beside = Math.max(l.body.zMin - p.z, p.z - l.body.zMax);
      assert.ok(beside > PLANT_WIDTH(p), `${name(p)}: ${beside.toFixed(2)} m from the verandah at z ${l.body.zMin} to ${l.body.zMax}`);
    }
  }
  // The guard's round body reaches its corners, battens included, and not much further.
  const corner = Math.SQRT2 * (v.TREE_GUARD.baseHalf + v.TREE_GUARD.battenM / 2);
  assert.ok(v.TREE_GUARD.radius >= corner - 0.005 && v.TREE_GUARD.radius < corner + 0.1, `guard ${v.TREE_GUARD.radius} m, corners at ${corner.toFixed(3)} m`);
  // Every other street is bare: nothing else stands within 3 m of a carriageway.
  for (const p of free) {
    for (const r of t.ROAD_RIBBON_SPECS) {
      const d = Math.hypot(Math.max(r.xMin - p.x, 0, p.x - r.xMax), Math.max(r.zMin - p.z, 0, p.z - r.zMax));
      assert.ok(d > 3, `${name(p)}: ${d.toFixed(1)} m from ${r.id}`);
    }
  }
});

test('the trees of Thames Street stand from 27 June 1914 on, and nothing else has a planting day (H-068)', () => {
  assert.equal(new Date(Date.UTC(1914, 0, v.THAMES_STREET_PLANTED_DAY)).toISOString().slice(0, 10), '1914-06-27');
  const on = (day) => plants.filter((p) => v.stands(p, day));
  const [before, after] = [on(v.THAMES_STREET_PLANTED_DAY - 1), on(v.THAMES_STREET_PLANTED_DAY)];
  assert.deepEqual(before, free, 'the day before: every plant but the planes');
  assert.deepEqual(after, plants, 'that day: all of them');
  assert.deepEqual([on(1), on(45), on(365)].map((l) => l.length), [free.length, free.length, plants.length]);
  // What is solid goes by the same day as what is seen.
  const guards = t.STATIC_PROP_COLLIDERS.filter((c) => c.label === 'Tree guard');
  assert.deepEqual(guards.map((g) => [g.x, g.z, g.plantedDay]), v.STREET_TREES.map((s) => [s.x, s.z, s.plantedDay]));
  assert.ok(t.STATIC_PROP_COLLIDERS.every((c) => c.label === 'Tree guard' || c.plantedDay === undefined));
});

test('leaf follows the southern calendar, and evergreens keep theirs', () => {
  // 1 April, 1 May, 1 June, 23 July (the picture of 1914), 15 September, 15 October.
  const expected = { 1: 'leaf', 45: 'leaf', 91: 'leaf', 121: 'autumn', 152: 'bare', 204: 'bare', 258: 'bare', 288: 'leaf', 365: 'leaf' };
  for (const [day, state] of Object.entries(expected)) {
    assert.equal(v.leafState('young-plane', Number(day)), state, `plane on day ${day}`);
    assert.equal(v.leafState('pine', Number(day)), 'leaf', `pine on day ${day}`);
  }
  for (const [kind, k] of Object.entries(v.PLANT_KINDS)) {
    assert.equal(Boolean(k.calendar), Object.keys(k.pictures).length === 3, `${kind}: three pictures if and only if it sheds`);
    assert.ok(k.crown.from < k.crown.to && k.crown.to <= 1 && k.heightM[0] <= k.heightM[1], kind);
  }
});

test('pictures: every cell lies inside the atlas, none on another, and no tree touches the edge of its cell', () => {
  const cells = Object.entries(FOLIAGE_CELLS);
  for (const [id, c] of cells) {
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= FOLIAGE_ATLAS.width && c.y + c.h <= FOLIAGE_ATLAS.height, id);
    assert.ok(c.seen[1] > 0 && c.seen[3] < c.h && c.foot > c.seen[0] && c.foot < c.seen[2], id);
    for (const [other, d] of cells) if (other !== id) assert.ok(c.x + c.w <= d.x || d.x + d.w <= c.x || c.y + c.h <= d.y || d.y + d.h <= c.y, `${id} on ${other}`);
  }
  for (const [kind, k] of Object.entries(v.PLANT_KINDS)) {
    const e = v.cardExtent(kind, 'leaf');
    assert.ok(Math.abs(e.top - (FOLIAGE_CELLS[k.pictures.leaf].seen[3] - 0) / (FOLIAGE_CELLS[k.pictures.leaf].seen[3] - FOLIAGE_CELLS[k.pictures.leaf].seen[1])) < 1e-9, kind);
    // The crown that throws the shade is as wide as the picture of it, within a quarter.
    const c = FOLIAGE_CELLS[k.pictures.leaf];
    const drawn = (c.seen[2] - c.seen[0]) / 2 / (c.seen[3] - c.seen[1]);
    assert.ok(Math.abs(k.crown.halfWidth / drawn - 1) < 0.25, `${kind}: crown ${k.crown.halfWidth} of its height, picture ${drawn.toFixed(2)}`);
  }
});

test('the shade of a crown is the outline of its shadow on level ground', () => {
  for (const [day, hour] of [[45, 9], [45, 13], [45, 17], [173, 12], [355, 15]]) {
    const sun = sunAt(day, hour);
    if (sun.y < v.SHADE.longestSin) continue;
    for (const p of [plants.find((q) => q.kind === 'pine'), plants.find((q) => q.kind === 'young-plane')]) {
      const { crown } = v.PLANT_KINDS[p.kind];
      const s = v.crownShade(p, sun);
      let far = 0;
      let wide = 0;
      for (let a = 0; a < 48; a++) {
        for (let b = 0; b <= 24; b++) {
          const lat = (b / 24 - 0.5) * Math.PI;
          const r = PLANT_WIDTH(p) * Math.cos(lat);
          const h = p.heightM * ((crown.from + crown.to) / 2 + ((crown.to - crown.from) / 2) * Math.sin(lat));
          const x = p.x + Math.cos((a / 48) * 2 * Math.PI) * r - (sun.x / sun.y) * h - s.x;
          const z = p.z + Math.sin((a / 48) * 2 * Math.PI) * r - (sun.z / sun.y) * h - s.z;
          far = Math.max(far, Math.abs(x * s.dirX + z * s.dirZ));
          wide = Math.max(wide, Math.abs(z * s.dirX - x * s.dirZ));
        }
      }
      assert.ok(Math.abs(far - s.halfLength) < 0.03 * s.halfLength && Math.abs(wide - s.halfWidth) < 0.03 * s.halfWidth, `${p.kind} day ${day} at ${hour}: ${far.toFixed(2)} x ${wide.toFixed(2)}, patch ${s.halfLength.toFixed(2)} x ${s.halfWidth.toFixed(2)}`);
      assert.ok((s.x - p.x) * sun.x + (s.z - p.z) * sun.z < 0, 'away from the sun');
    }
  }
  const noon = v.crownShade(plants[0], sunAt(173, 12));
  assert.ok(noon.z > plants[0].z, 'at noon the sun stands in the north: shade falls south');
});

test('neighbours are not twins: widths differ, about half the pictures are mirrored', () => {
  for (const site of new Set(plants.map((p) => p.site))) {
    const own = plants.filter((p) => p.site === site);
    for (const p of own) assert.ok(Math.abs(p.wide) >= 0.88 && Math.abs(p.wide) <= 1.12, name(p));
    if (own.length >= 9) {
      const share = own.filter((p) => p.wide < 0).length / own.length;
      assert.ok(share > 0.2 && share < 0.8, `${site}: ${share.toFixed(2)} mirrored`);
    }
  }
});

test('patches of a plot lie over each other, but the ground gets no darker than in one full shade, on average', () => {
  for (const [day, hour] of [[45, 9], [45, 13], [45, 17], [173, 12]]) {
    const sun = sunAt(day, hour);
    for (const id of ['cape-plot']) {
      const plot = v.PLANTED_PLOTS.find((q) => q.id === id);
      const laid = plants.filter((p) => p.site === id).map((p) => { const s = v.crownShade(p, sun); return { s, share: v.patchShare(p, s, 'leaf') }; });
      let sum = 0;
      let n = 0;
      let deepest = 0;
      for (let x = plot.minX + 8; x < plot.maxX - 8; x++) {
        for (let z = plot.minZ + 8; z < plot.maxZ - 8; z++) {
          let dark = 0;
          for (const { s, share } of laid) {
            const [dx, dz] = [x - s.x, z - s.z];
            if (((dx * s.dirX + dz * s.dirZ) / s.halfLength) ** 2 + ((dz * s.dirX - dx * s.dirZ) / s.halfWidth) ** 2 < 1) dark += share;
          }
          sum += dark;
          n++;
          deepest = Math.max(deepest, dark);
        }
      }
      assert.ok(sum / n < 1, `${id} day ${day} at ${hour}: ${(sum / n).toFixed(2)} of a full shade on average`);
      assert.ok(deepest < 3, `${id} day ${day} at ${hour}: ${deepest.toFixed(2)} full shades on one spot`);
    }
  }
  const lone = plants.find((p) => p.kind === 'young-plane');
  const patch = v.crownShade(lone, sunAt(45, 13));
  assert.equal(v.patchShare(lone, patch, 'leaf'), 1);
  assert.ok(v.patchShare(lone, patch, 'bare') < 0.3 && v.patchShare(lone, patch, 'autumn') < 1);
});

test('a patch darkens the ground as the shadow map does: to about 0.66, 0.75 and 0.82 of sunlit road in red, green and blue', () => {
  const { darkness, tint } = v.SHADE;
  [0.66, 0.75, 0.82].forEach((want, i) => assert.ok(Math.abs(1 - darkness + darkness * tint[i] - want) < 0.02, `channel ${i}`));
});

test('shade comes and goes with the sun: none at night or under rain, most at noon', () => {
  assert.equal(v.shadeStrength({ x: 0, y: -1, z: 0 }, 1), 0);
  assert.equal(v.shadeStrength(sunAt(45, 13), 1), v.SHADE.darkness);
  assert.ok(v.shadeStrength(sunAt(45, 13), 0.52) < 0.03, 'rain');
  assert.ok(v.shadeStrength(sunAt(45, 13), 0.64) < v.shadeStrength(sunAt(45, 13), 0.88), 'cloud');
  assert.ok(v.shadeStrength(sunAt(45, 19), 1) < v.shadeStrength(sunAt(45, 13), 1), 'evening');
});

test('verandah shade is the roof moved away from the sun, and never behind the wall', () => {
  const roof = { x: 0, z: 0, outX: 1, outZ: 0, widthM: 10, depthM: 3, heightM: 3 };
  const at45 = Math.SQRT1_2;
  const overhead = v.verandahShade(roof, { x: 0, y: 1, z: 0 });
  assert.ok(Math.abs(overhead.x - 1.5) < 1e-9 && Math.abs(overhead.halfLength - 1.5) < 1e-9 && overhead.halfWidth === 5);
  assert.equal(v.verandahShade(roof, { x: at45, y: at45, z: 0 }), null, 'sun in front at 45 degrees: all on the wall');
  const behind = v.verandahShade(roof, { x: -at45, y: at45, z: 0 });
  assert.ok(Math.abs(behind.x - 3) < 1e-9 && Math.abs(behind.halfLength - 3) < 1e-9, 'sun over the roof: from the wall out into the street');
  const aside = v.verandahShade(roof, { x: 0, y: at45, z: at45 });
  assert.ok(Math.abs(aside.z + 3) < 1e-9 && Math.abs(aside.x - 1.5) < 1e-9, 'sun from the south: moved north');
});

test('a long verandah is laid in pieces that cover it exactly', () => {
  for (const [outX, outZ] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const roof = { x: 7, z: -3, outX, outZ, widthM: 11, depthM: 3, heightM: 3 };
    const pieces = v.roofPieces(roof);
    const along = pieces.map((p) => (outX ? p.z - roof.z : p.x - roof.x)).sort((a, b) => a - b);
    assert.ok(pieces.every((p) => p.widthM <= v.ROOF_PIECE_M && (outX ? p.x === roof.x : p.z === roof.z)));
    assert.ok(Math.abs(along[0] - pieces[0].widthM / 2 + 5.5) < 1e-9 && Math.abs(along.at(-1) + pieces[0].widthM / 2 - 5.5) < 1e-9);
    for (let i = 1; i < along.length; i++) assert.ok(Math.abs(along[i] - along[i - 1] - pieces[0].widthM) < 1e-9);
  }
});

test('patches lie on the ground: never under it, and off it by no more than a kerb', () => {
  const ground = t.getRenderedGroundHeight;
  let worst = 0;
  for (const sun of [sunAt(45, 9), sunAt(45, 13), sunAt(173, 12)]) {
    const roofs = layoutShopfronts().map((l) => ({ x: l.frontX, z: (l.body.zMin + l.body.zMax) / 2, outX: l.outward, outZ: 0, widthM: l.body.zMax - l.body.zMin, depthM: Math.abs(l.verandaEdgeX - l.frontX), heightM: 3.5 }));
    const all = [...plants.map((p) => [name(p), v.crownShade(p, sun)]), ...roofs.flatMap(v.roofPieces).map((r) => [`verandah at ${r.x}, ${r.z}`, v.verandahShade(r, sun)])];
    for (const [what, s] of all) {
      if (!s) continue;
      const c = v.layPatch(s, 1, ground);
      for (let a = 0; a <= 8; a++) {
        for (let b = 0; b <= 8; b++) {
          const [u, w] = [a / 8, b / 8];
          const mix = (k) => (1 - u) * ((1 - w) * c[0][k] + w * c[1][k]) + u * ((1 - w) * c[3][k] + w * c[2][k]);
          const over = mix(1) - ground(mix(0), mix(2));
          // A road's edge or a pothole between two looked-at points may cut in by a few centimetres.
          assert.ok(over > -0.06, `${what}: ${(-over * 100).toFixed(1)} cm under the ground`);
          if (Math.hypot(u - 0.5, w - 0.5) < 0.5) worst = Math.max(worst, over);
        }
      }
    }
  }
  assert.ok(worst < 0.3, `off the ground by up to ${worst.toFixed(2)} m`);
});

test('no spot is shaded twice: the box test agrees with the shadow camera', () => {
  const sun = sunAt(45, 10);
  const box = { x: -100, y: 1, z: 0, half: 28, toSun: 45, fromSun: 25 };
  assert.ok(v.inShadowBox(box, sun, -100, 1, 0) && v.inShadowBox(box, sun, -90, 1, 12));
  assert.ok(!v.inShadowBox(box, sun, -100, 1, 60) && !v.inShadowBox(box, sun, -30, 1, 0));
  // Straight across the sun the edge is exactly half a side away.
  const flat = Math.hypot(sun.x, sun.z);
  const [ax, az] = [sun.z / flat, -sun.x / flat];
  // Up and down as the sun sees it: a step along the shadow counts by the sine of the sun's height.
  const [bx, bz] = [-sun.x / flat, -sun.z / flat];
  const reach = 28 / sun.y;
  assert.ok(v.inShadowBox(box, sun, -100 + bx * reach * 0.6, 1, bz * reach * 0.6));
  assert.ok(!v.inShadowBox({ ...box, toSun: 1000, fromSun: 1000 }, sun, -100 + bx * reach * 1.02, 1, bz * reach * 1.02));
  // Too deep, or too near the sun.
  const at = (m) => [-100 + sun.x * m, 1 + sun.y * m, sun.z * m];
  assert.ok(v.inShadowBox(box, sun, ...at(44)) && !v.inShadowBox(box, sun, ...at(46)) && v.inShadowBox(box, sun, ...at(-24)) && !v.inShadowBox(box, sun, ...at(-26)));
  assert.ok(v.inShadowBox(box, sun, -100 + ax * 27.9, 1, az * 27.9) && !v.inShadowBox(box, sun, -100 + ax * 28.1, 1, az * 28.1));
});

test('every kind and place names a finding that HISTORY.md holds, or says it has none', () => {
  const history = readLedger('HISTORY.md');
  for (const [id, row] of [...Object.entries(v.PLANT_KINDS), ...v.PLANTED_PLOTS.map((p) => [p.id, p])]) {
    const finding = /H-\d{3}/.exec(row.sourced)?.[0];
    assert.ok(finding && history.includes(`| ${finding} |`), `${id}: ${finding}`);
    assert.ok(row.assumed.length > 3, `${id}: says what is assumed`);
  }
});
