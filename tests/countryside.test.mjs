// C-157: the land beyond the boundary fence. It is drawing only: the car cannot reach any of it, nothing of it
// stands in the railway's way, and it stays cheap.
import test from 'node:test';
import assert from 'node:assert/strict';

const C = await import('../src/sim/countryside.ts');
const { WORLD_EDGE, getTerrainHeightAndSurface } = await import('../src/sim/terrain.ts');
const { MAIN_LINE } = await import('../src/sim/railway.ts');

test('C-157: the detailed ground is the same 480 x 560 m about (-15, 24) as before', () => {
  const g = C.GROUND_MESH;
  assert.equal(g.maxX - g.minX, 480);
  assert.equal(g.maxZ - g.minZ, 560);
  assert.equal((g.minX + g.maxX) / 2, -15);
  assert.equal((g.minZ + g.maxZ) / 2, 24);
});

test('C-157: everything new is outside the boundary fence, where the car cannot go', () => {
  const far = (x, z, what) => assert.ok(C.distanceFromDrivable(x, z) >= 1.79, `${what} at ${x.toFixed(1)}, ${z.toFixed(1)} is inside the fence`);
  for (const p of C.countryFencePosts()) far(p.x, p.z, 'a post');
  for (const b of C.countryHedgeBushes()) far(b.x, b.z, 'a gorse bush');
  for (const h of C.COUNTRY_HOUSES) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) far(h.x + (sx * h.w) / 2, h.z + (sz * h.d) / 2, h.id);
  }
  for (const r of C.COUNTRY_ROADS) {
    far(r.ax, r.az, r.id);
    far(r.bx, r.bz, r.id);
  }
  for (const c of C.farCountryCells()) {
    const inside = c.x1 > WORLD_EDGE.minX && c.x0 < WORLD_EDGE.maxX && c.z1 > WORLD_EDGE.minZ && c.z0 < WORLD_EDGE.maxZ;
    assert.ok(!inside, `a far cell at ${c.x0}, ${c.z0} lies over the drivable ground`);
  }
});

test('C-157: the railway corridor is left alone', () => {
  const track = MAIN_LINE.points(2);
  const nearest = (x, z) => Math.min(...track.map((p) => Math.hypot(p.x - x, p.z - z)));
  for (const p of C.countryFencePosts()) assert.ok(nearest(p.x, p.z) > 4, `a post ${nearest(p.x, p.z).toFixed(1)} m from the main line at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  for (const b of C.countryHedgeBushes()) assert.ok(nearest(b.x, b.z) > 6, 'gorse on the line');
  for (const h of C.COUNTRY_HOUSES) assert.ok(nearest(h.x, h.z) > 15, `${h.id} is too near the line`);
  for (const r of C.COUNTRY_ROADS) for (let t = 0; t <= 1; t += 0.05) assert.ok(nearest(r.ax + (r.bx - r.ax) * t, r.az + (r.bz - r.az) * t) > 8, `${r.id} crosses the line`);
});

test('C-157: the far ground lies under the detailed ground where the two overlap, and joins the far roads to the near ones', () => {
  const g = C.GROUND_MESH;
  for (let z = g.minZ + 1; z < g.maxZ; z += 3) {
    for (const x of [g.minX + 0.5, g.minX + 4, g.minX + 7.5]) {
      const over = C.farGroundHeight(x, z) - getTerrainHeightAndSurface(x, z, true, true).height;
      assert.ok(over < -0.05, `far ground ${over.toFixed(2)} m above the detailed ground at ${x}, ${z}`);
    }
  }
  for (let x = g.minX + 1; x < 100; x += 3) {
    for (const z of [g.minZ + 0.5, g.minZ + 7.5, g.maxZ - 0.5, g.maxZ - 7.5]) {
      const over = C.farGroundHeight(x, z) - getTerrainHeightAndSurface(x, z, true, true).height;
      assert.ok(over < -0.05, `far ground ${over.toFixed(2)} m above the detailed ground at ${x}, ${z}`);
    }
  }
  const cells = C.farCountryCells();
  const roads = cells.filter((c) => c.kind === 'road');
  assert.ok(roads.some((c) => c.x0 === -107.5 && c.x1 === -100.5 && c.z1 > g.minZ), 'the north road carries on from the near ribbon');
  assert.ok(roads.some((c) => c.z0 === 114.5 && c.z1 === 121.5 && c.x1 > g.minX), 'the inland road carries on from the near ribbon');
  const kinds = new Set(cells.map((c) => c.kind));
  for (const k of ['pasture', 'stubble', 'rough', 'road']) assert.ok(kinds.has(k), `no ${k} in the far ground`);
});

test('C-157: fences are post and wire, wired only where a wire can be seen, and nothing stands on a road', () => {
  const posts = C.countryFencePosts();
  assert.ok(posts.length > 600 && posts.length < 1400, `${posts.length} posts`);
  for (const p of posts) {
    if (p.wired) assert.ok(C.distanceFromDrivable(p.x, p.z) <= C.WIRE_DRAW_DISTANCE_M + 3, 'a wire drawn where it is under a pixel');
    assert.ok(!C.isCountrysideBuilt(p.x, p.z), `a post on a road or in a house at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    assert.ok(Math.abs(p.y - C.countryGroundHeight(p.x, p.z)) < 1e-9);
  }
  assert.ok(posts.filter((p) => p.wired).length > 150, 'the near fences carry wires');
  for (const b of C.countryHedgeBushes()) assert.ok(!C.isCountrysideBuilt(b.x, b.z), 'gorse on a road');
  for (const h of C.COUNTRY_HOUSES) {
    assert.ok(h.wall in C.HOUSE_WALL_COLOURS && h.roof in C.HOUSE_ROOF_COLOURS, `${h.id}: colours outside H-031`);
    for (const r of C.COUNTRY_ROADS) {
      const dx = Math.max(Math.min(r.ax, r.bx) - h.x, 0, h.x - Math.max(r.ax, r.bx));
      const dz = Math.max(Math.min(r.az, r.bz) - h.z, 0, h.z - Math.max(r.az, r.bz));
      assert.ok(Math.hypot(dx, dz) > r.width / 2 + Math.min(h.w, h.d) / 2, `${h.id} stands on ${r.id}`);
    }
  }
});

test('C-157: the whole countryside is under 40,000 triangles and 16 draw calls before tiling', async () => {
  const { buildCountryside, countrysideTriangles } = C;
  const group = buildCountryside((t) => t);
  let meshes = 0;
  group.traverse((o) => {
    if (o.isMesh) meshes++;
  });
  const tris = countrysideTriangles(group);
  assert.ok(tris < 40000, `${tris} triangles`);
  assert.ok(meshes <= 16, `${meshes} meshes`);
  console.log(`countryside: ${tris} triangles in ${meshes} meshes`);
});
