// C-157: the land beyond the boundary fence. It is drawing only: the car cannot reach any of it, nothing of it
// stands in the railway's way, it joins the detailed ground with no gap, the houses sit on the ground, and it
// stays cheap.
import test from 'node:test';
import assert from 'node:assert/strict';

const C = await import('../src/sim/countryside.ts');
const H = await import('../src/sim/countryHouses.ts');
const R = await import('../src/sim/countryRoads.ts');
const F = await import('../src/sim/boundaryFence.ts');
const { WORLD_EDGE, ROAD_RIBBON_SPECS, getTerrainHeightAndSurface } = await import('../src/sim/terrain.ts');
const { MAIN_LINE, HARBOUR_LINK } = await import('../src/sim/railway.ts');

const terrain = (x, z) => getTerrainHeightAndSurface(x, z, true, true).height;
const G = C.GROUND_MESH;
const tri = (list, at) => [list[at], list[at + 1], list[at + 2]];

test('C-157: the detailed ground is the same 480 x 560 m about (-15, 24), one vertex every 2 m, as before', () => {
  assert.equal(G.maxX - G.minX, 480);
  assert.equal(G.maxZ - G.minZ, 560);
  assert.equal((G.minX + G.maxX) / 2, -15);
  assert.equal((G.minZ + G.maxZ) / 2, 24);
  assert.equal((G.maxX - G.minX) / C.GROUND_MESH_STEP_M, 240);
  assert.equal((G.maxZ - G.minZ) / C.GROUND_MESH_STEP_M, 280);
});

test('C-157: everything new is outside the boundary fence, where the car cannot go', () => {
  const far = (x, z, what) => assert.ok(C.distanceFromDrivable(x, z) >= F.BOUNDARY_FENCE_OFFSET - 0.01, `${what} at ${x.toFixed(1)}, ${z.toFixed(1)} is inside the fence`);
  for (const p of C.countryFencePosts()) far(p.x, p.z, 'a post');
  for (const b of C.countryHedgeBushes()) far(b.x, b.z, 'a gorse bush');
  for (const b of C.countryGateBars()) far(b.x, b.z, 'a gate');
  for (const h of H.COUNTRY_HOUSES) for (const [x, z] of H.houseFootprint(h)) far(x, z, h.id);
  for (const r of R.COUNTRY_ROADS) {
    const t = C.nearRoadTriangles(r);
    for (let i = 0; i < t.length; i += 3) far(t[i], t[i + 2], r.id);
  }
  for (const c of C.farGround().cells) {
    const inside = c.x1 > WORLD_EDGE.minX && c.x0 < WORLD_EDGE.maxX && c.z1 > WORLD_EDGE.minZ && c.z0 < WORLD_EDGE.maxZ;
    assert.ok(!inside, `a far cell at ${c.x0}, ${c.z0} lies over the drivable ground`);
  }
});

test('C-157: the railway corridor is left alone, main line and harbour link', () => {
  const track = [...MAIN_LINE.points(2), ...HARBOUR_LINK.points(2)];
  const nearest = (x, z) => Math.min(...track.map((p) => Math.hypot(p.x - x, p.z - z)));
  for (const p of C.countryFencePosts()) assert.ok(nearest(p.x, p.z) > 8, `a post ${nearest(p.x, p.z).toFixed(1)} m from the rails at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  for (const b of C.countryHedgeBushes()) assert.ok(nearest(b.x, b.z) > 20, 'gorse by the line');
  for (const h of H.COUNTRY_HOUSES) for (const [x, z] of H.houseFootprint(h)) assert.ok(nearest(x, z) > 30, `${h.id} is too near the line`);
  for (const r of R.COUNTRY_ROADS) {
    const t = C.nearRoadTriangles(r);
    for (let i = 0; i < t.length; i += 3) assert.ok(nearest(t[i], t[i + 2]) > 20, `${r.id} is too near the line`);
  }
  // No fence crosses the line where it carries on past its drawn ends (30, -198 heading west; -226, -20 heading south).
  for (const run of C.countryFenceRuns()) {
    const crossesNorthEnd = Math.min(run.az, run.bz) < -198 && Math.max(run.az, run.bz) > -198 && run.ax === run.bx && run.ax > -50 && run.ax < 30;
    const crossesWestEnd = Math.min(run.ax, run.bx) < -226 && Math.max(run.ax, run.bx) > -226 && run.az === run.bz && run.az > -20 && run.az < 40;
    assert.ok(!crossesNorthEnd && !crossesWestEnd, `${run.id} crosses the line's way out`);
  }
});

test('C-157: the far ground joins the detailed ground vertex for vertex: no gap, no step, no overlap', () => {
  const step = C.GROUND_MESH_STEP_M;
  let checked = 0;
  // Every 2 m vertex of the three land edges is a corner of a far-ground triangle at the same height.
  const corners = new Map();
  for (const c of C.farGround().cells) for (const p of c.tris) corners.set(`${p[0].toFixed(3)},${p[2].toFixed(3)}`, p[1]);
  const meets = (x, z) => {
    const y = corners.get(`${x.toFixed(3)},${z.toFixed(3)}`);
    assert.ok(y !== undefined, `no far-ground corner at the edge vertex ${x}, ${z}`);
    assert.ok(Math.abs(y - terrain(x, z)) < 1e-9, `step of ${(y - terrain(x, z)).toFixed(3)} m at ${x}, ${z}`);
    checked++;
  };
  for (let x = G.minX; x <= 105; x += step) {
    meets(x, G.minZ);
    meets(x, G.maxZ);
  }
  for (let z = G.minZ; z <= G.maxZ; z += step) meets(G.minX, z);
  assert.ok(checked > 600);
  // No far cell lies over the detailed ground, and between vertices the far ground follows the edge's straight line.
  for (const c of C.farGround().cells) {
    const mx = (c.x0 + c.x1) / 2;
    const mz = (c.z0 + c.z1) / 2;
    assert.ok(!(mx > G.minX && mz > G.minZ && mz < G.maxZ), 'a far cell inside the detailed ground');
  }
  // Half way between two edge vertices (they stand at G.minX + 2k).
  for (let x = G.minX + 1; x < 104; x += 8) {
    const line = (terrain(x - 1, G.minZ) + terrain(x + 1, G.minZ)) / 2;
    assert.ok(Math.abs(C.farGroundHeight(x, G.minZ - 1e-7) - line) < 1e-4, `the far ground leaves the north edge at x ${x}`);
  }
  // The far ground is one surface: its height is the same from both sides of every grid line.
  const { xs, zs } = C.farGround();
  for (const x of xs.slice(1, -1)) for (const z of [-700, -500, -300, 400, 600]) {
    assert.ok(Math.abs(C.farGroundHeight(x - 1e-6, z) - C.farGroundHeight(x + 1e-6, z)) < 1e-3, `a crack along x ${x} at z ${z}`);
  }
  for (const z of zs.slice(1, -1)) for (const x of [-700, -500, -300]) {
    assert.ok(Math.abs(C.farGroundHeight(x, z - 1e-6) - C.farGroundHeight(x, z + 1e-6)) < 1e-3, `a crack along z ${z} at x ${x}`);
  }
  // Every triangle faces up.
  for (const c of C.farGround().cells) for (let t = 0; t < c.tris.length; t += 3) {
    const [a, b, d] = tri(c.tris, t);
    assert.ok((b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) >= 0, 'a far triangle faces down');
  }
});

test('C-157: each through road is one road: the near ribbon reaches the far road at the same height, and the far land shows over the brow', () => {
  const cells = C.farGround().cells;
  for (const r of R.COUNTRY_ROADS.filter((x) => x.through)) {
    const t = C.nearRoadTriangles(r);
    const end = R.pointOnRoad(r, F.BOUNDARY_FENCE_OFFSET, C.nearRoadLength(r));
    assert.ok(r.side === 'north' ? Math.abs(end.z - G.minZ) < 1e-9 : Math.abs(end.x - G.minX) < 1e-9, `${r.id} stops short of the far ground`);
    let lastY = null;
    for (let i = 0; i < t.length; i += 3) if (Math.abs(t[i] - end.x) < 4 && Math.abs(t[i + 2] - end.z) < 4 && (r.side === 'north' ? Math.abs(t[i + 2] - end.z) < 1e-6 : Math.abs(t[i] - end.x) < 1e-6)) lastY = t[i + 1];
    assert.ok(lastY !== null, `${r.id}: no ribbon corner at the edge of the detailed ground`);
    const just = R.pointOnRoad(r, F.BOUNDARY_FENCE_OFFSET, C.nearRoadLength(r) + 0.5);
    assert.ok(Math.abs(C.farGroundHeight(just.x, just.z) - lastY) < 0.25, `${r.id}: a step of ${(C.farGroundHeight(just.x, just.z) - lastY).toFixed(2)} m between ribbon and far road`);
    const far = R.pointOnRoad(r, F.BOUNDARY_FENCE_OFFSET, C.nearRoadLength(r) + 100);
    assert.ok(cells.some((c) => c.kind === 'road' && far.x >= c.x0 && far.x <= c.x1 && far.z >= c.z0 && far.z <= c.z1), `${r.id} does not carry on across the far ground`);
    // Seen from the road's mouth at eye height, some of the far road within 250 m is above the line of sight over the near ground.
    const eye = R.pointOnRoad(r, F.BOUNDARY_FENCE_OFFSET, -2);
    const eyeY = terrain(eye.x, eye.z) + 1.6;
    let worst = -Infinity;
    for (let out = 1; out <= C.nearRoadLength(r); out += 1) {
      const p = R.pointOnRoad(r, F.BOUNDARY_FENCE_OFFSET, out);
      worst = Math.max(worst, (C.countryGroundHeight(p.x, p.z) - eyeY) / (out + 2));
    }
    let seen = 0;
    for (let out = C.nearRoadLength(r) + 5; out <= C.nearRoadLength(r) + 250; out += 5) {
      const p = R.pointOnRoad(r, F.BOUNDARY_FENCE_OFFSET, out);
      if ((C.countryGroundHeight(p.x, p.z) - eyeY) / (out + 2) > worst) seen++;
    }
    assert.ok(seen >= 10, `${r.id}: only ${seen} of 50 points of the far road can be seen from its mouth`);
  }
  const kinds = new Set(cells.map((c) => c.kind));
  for (const k of ['pasture', 'stubble', 'rough', 'road']) assert.ok(kinds.has(k), `no ${k} in the far ground`);
});

test('C-157: the boundary fence opens at each road mouth, with a strainer each side and a gate between', () => {
  const posts = F.boundaryFencePosts();
  const bars = C.countryGateBars();
  for (const r of R.COUNTRY_ROADS) {
    const half = R.gateHalfWidth(r);
    const mouth = R.pointOnRoad(r, F.BOUNDARY_FENCE_OFFSET, 0);
    const alongOf = (p) => (r.side === 'north' ? p.x : p.z);
    const onLine = posts.filter((p) => (r.side === 'north' ? Math.abs(p.z - mouth.z) < 1e-6 : Math.abs(p.x - mouth.x) < 1e-6));
    assert.equal(onLine.filter((p) => Math.abs(alongOf(p) - r.centre) < half - 1e-6).length, 0, `${r.id}: a fence post stands in the road`);
    const sides = onLine.filter((p) => Math.abs(Math.abs(alongOf(p) - r.centre) - half) < 1e-6);
    assert.equal(sides.length, 2, `${r.id}: ${sides.length} gate posts`);
    assert.ok(sides.every((p) => p.strainer) && sides.filter((p) => p.gateAfter).length === 1, `${r.id}: the gate posts are strainers and one of them ends the wires`);
    const mine = bars.filter((b) => (r.side === 'north' ? Math.abs(b.z - mouth.z) < 1e-6 && Math.abs(b.x - r.centre) < half : Math.abs(b.x - mouth.x) < 1e-6 && Math.abs(b.z - r.centre) < half));
    assert.ok(mine.length >= 8, `${r.id}: no gate`);
    assert.ok(R.roadMouthAt(r.side, r.centre) === r && R.roadMouthAt(r.side, r.centre + half + 0.1) === null);
  }
  // How far each road's mouth is from the end of the street it carries on from: stated, not hidden.
  const gapTo = (id, spec, axis) => {
    const r = R.countryRoad(id);
    const m = R.pointOnRoad(r, F.BOUNDARY_FENCE_OFFSET, 0);
    return axis === 'z' ? spec.zMin - m.z : spec.xMin - m.x;
  };
  const spec = (id) => ROAD_RIBBON_SPECS.find((s) => s.id === id);
  assert.ok(Math.abs(gapTo('north-road', spec('thames'), 'z') - 17.8) < 0.05);
  assert.ok(Math.abs(gapTo('inland-road', spec('wansbeck'), 'x') - 31.8) < 0.05);
  assert.ok(Math.abs(gapTo('homestead-track', spec('severn'), 'z') - 17.8) < 0.05);
  assert.ok(Math.abs(R.countryRoad('north-road').centre - (spec('thames').xMin + spec('thames').xMax) / 2) < 0.01, 'the north road is in line with Thames Street');
  assert.ok(Math.abs(R.countryRoad('inland-road').centre - (spec('wansbeck').zMin + spec('wansbeck').zMax) / 2) < 0.01, 'the inland road is in line with Wansbeck Street');
  assert.ok(Math.abs(R.countryRoad('homestead-track').centre - (spec('severn').xMin + spec('severn').xMax) / 2) < 0.01, 'the track is in line with Severn Street');
});

test('C-157: paddock fences are post and wire, stand on the ground, keep off roads and houses, and no two posts share a spot', () => {
  const posts = C.countryFencePosts();
  const drawn = posts.filter((p) => p.drawn);
  assert.ok(drawn.length > 600 && drawn.length < 1400, `${drawn.length} posts`);
  const boundary = F.boundaryFencePosts();
  const spots = new Set();
  for (const p of posts) {
    assert.ok(Math.abs(p.y - C.countryGroundHeight(p.x, p.z)) < 1e-9);
    assert.ok(!C.isCountrysideBuilt(p.x, p.z), `a post on a road or in a house at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    const onBoundary = boundary.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 0.2);
    if (!p.drawn) assert.ok(onBoundary, `an undrawn post with no boundary post to stand for it at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    else {
      assert.ok(!onBoundary, `a post drawn on top of a boundary post at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      const key = `${Math.round(p.x * 4)},${Math.round(p.z * 4)}`;
      assert.ok(!spots.has(key), `two posts at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      spots.add(key);
    }
  }
  // Wires: only where a 1.8 cm wire is half a pixel or more from the nearest place the car can be
  // (600-pixel-high view, 50 degree lens: 687 pixels per radian), which is what WIRE_DRAW_DISTANCE_M stands for.
  assert.ok((0.018 / C.WIRE_DRAW_DISTANCE_M) * 687 < 0.5 && (0.018 / 20) * 687 > 0.5);
  for (const p of posts) if (p.wired) assert.ok(C.distanceFromDrivable(p.x, p.z) <= C.WIRE_DRAW_DISTANCE_M + F.BOUNDARY_FENCE_POST_SPACING);
  assert.ok(posts.filter((p) => p.wired).length > 150, 'the near fences carry wires');
  for (const b of C.countryHedgeBushes()) assert.ok(!C.isCountrysideBuilt(b.x, b.z), 'gorse on a road or in a house');
});

test('C-157: every house stands on the ground, faces its road, clears its neighbours, and its parts face outward', () => {
  assert.ok(H.housesOnKnownRoads());
  const boxes = [];
  for (const h of H.COUNTRY_HOUSES) {
    const k = H.HOUSE_KINDS[h.kind];
    const at = H.housePlacement(h);
    const road = R.countryRoad(h.road);
    // The front points at the road.
    const front = [Math.sin(at.yaw), Math.cos(at.yaw)];
    const toRoad = road.side === 'north' ? [road.centre - at.x, 0] : [0, road.centre - at.z];
    assert.ok(front[0] * toRoad[0] + front[1] * toRoad[1] > 0, `${h.id} turns its back on ${road.id}`);
    // The ground: the floor is above all of it, the base boards reach below all of it.
    const g = H.groundUnder(h, C.countryGroundHeight);
    const floor = H.floorLevel(h, C.countryGroundHeight);
    const foot = H.houseFootprint(h);
    const xs = foot.map((p) => p[0]);
    const zs = foot.map((p) => p[1]);
    let lowest = Infinity;
    let highest = -Infinity;
    for (let x = Math.min(...xs); x <= Math.max(...xs) + 1e-9; x += (Math.max(...xs) - Math.min(...xs)) / 8) {
      for (let z = Math.min(...zs); z <= Math.max(...zs) + 1e-9; z += (Math.max(...zs) - Math.min(...zs)) / 8) {
        lowest = Math.min(lowest, C.countryGroundHeight(x, z));
        highest = Math.max(highest, C.countryGroundHeight(x, z));
      }
    }
    assert.ok(floor >= highest + 0.2, `${h.id}: the ground comes within ${(floor - highest).toFixed(2)} m of the floor`);
    const tris = H.houseTriangles(h, C.countryGroundHeight, true);
    const base = tris.get('base');
    let baseBottom = Infinity;
    for (let i = 1; i < base.length; i += 3) baseBottom = Math.min(baseBottom, base[i]);
    assert.ok(baseBottom <= lowest - 0.2, `${h.id}: a gap of ${(baseBottom - lowest).toFixed(2)} m under the base boards`);
    assert.ok(Math.abs(floor - g.max - H.FLOOR_ABOVE_GROUND_M) < 1e-9);
    // Colours from H-031 and the sources named in countryHouses.ts.
    assert.ok(h.wall in H.PAINT && h.roof in H.PAINT);
    if (k.windows) for (const paint of ['frame', 'glass', 'sash', 'door', 'brick', 'trim', h.wall, h.roof]) assert.ok(tris.has(paint), `${h.id} has no ${paint}`);
    // A villa's stud is 3 to 3.6 m and its roof 30 to 45 degrees; a verandah and a lean-to where the kind has them.
    if (k.roof === 'hip') assert.ok(k.stud >= 3 && k.stud <= 3.6 && k.pitchDeg >= 30 && k.pitchDeg <= 45);
    // Every part is a closed solid facing outward: its triangles' signed volumes add up to a positive volume.
    for (const part of H.houseParts(h, 1)) {
      let vol = 0;
      for (let t = 0; t < part.tris.length; t += 3) {
        const [a, b, c] = tri(part.tris, t);
        vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
      }
      assert.ok(vol > 1e-9, `${h.id}: a ${part.paint} part is inside out or open`);
    }
    // The coarse version leaves out only fine parts.
    const coarse = H.houseTriangles(h, C.countryGroundHeight, false);
    let fineCount = 0;
    let coarseCount = 0;
    for (const list of tris.values()) fineCount += list.length;
    for (const list of coarse.values()) coarseCount += list.length;
    assert.ok(coarseCount <= fineCount && coarseCount > fineCount * 0.3);
    boxes.push({ id: h.id, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
    // Clear of the road it faces and of every fence post and hedge.
    const lateral = road.side === 'north' ? Math.min(...xs.map((x) => Math.abs(x - road.centre))) : Math.min(...zs.map((z) => Math.abs(z - road.centre)));
    assert.ok(lateral > R.gateHalfWidth(road) + 1, `${h.id} is ${lateral.toFixed(1)} m from the middle of ${road.id}`);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i];
    const b = boxes[j];
    const apart = Math.max(a.x0 - b.x1, b.x0 - a.x1, a.z0 - b.z1, b.z0 - a.z1);
    assert.ok(apart > 2, `${a.id} and ${b.id} are ${apart.toFixed(1)} m apart`);
  }
  const posts = C.countryFencePosts();
  for (const b of boxes) for (const p of posts) assert.ok(!(p.x > b.x0 - 0.5 && p.x < b.x1 + 0.5 && p.z > b.z0 - 0.5 && p.z < b.z1 + 0.5), `a fence post in ${b.id}`);
});

test('C-157: repeated things are instanced and culled so the world tiles them; nothing has a texture; the whole is under 45,000 triangles', async () => {
  const group = C.buildCountryside((t) => t);
  let meshes = 0;
  const instanced = new Set();
  group.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    assert.ok(!o.material.map, `${o.name} has a texture`);
    if (o.isInstancedMesh) {
      instanced.add(o.name);
      assert.ok(o.frustumCulled, `${o.name} is never culled, so tileInstances() skips it`);
    }
  });
  for (const name of ['paddock-fence-posts', 'paddock-fence-wires', 'gorse-hedges', 'road-gates']) assert.ok(instanced.has(name), `${name} is not instanced`);
  const tris = C.countrysideTriangles(group);
  assert.ok(tris < 45000, `${tris} triangles`);
  assert.ok(meshes <= 60, `${meshes} meshes`);
  console.log(`countryside: ${tris} triangles in ${meshes} meshes`);
});
