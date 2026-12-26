// U-071: the villas on the Cape Wanbrow road. The hill falls one storey under them and nowhere else, the houses stand on it
// with no gap, the car is kept out of everything drawn, and the row stays cheap.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const S = await import('../src/sim/hillStreet.ts');
const V = await import('../src/sim/hillVillas.ts');
const G = await import('../src/sim/hillGardens.ts');
const M = await import('../src/sim/hillStreetModel.ts');
const { PLANTED_PLOTS } = await import('../src/sim/vegetation.ts');
const T = await import('../src/sim/terrain.ts');
const { derivePostColliders } = await import('../src/sim/propColliders.ts');

const ground = (x, z) => T.getTerrainHeightAndSurface(x, z, true, true).height;
const H = S.HILL_STREET;
const D = S.VILLA_DEPTHS;

test('U-071: the bank leaves every road, footpath and lamp where it was', () => {
  for (const r of T.ROAD_RIBBON_SPECS) for (let x = r.xMin; x <= r.xMax; x += 1) for (const z of [r.zMin, (r.zMin + r.zMax) / 2, r.zMax]) assert.equal(S.hillTerraceDrop(x, z), 0, `${r.id} at ${x}, ${z}`);
  for (const r of T.ROAD_RIBBON_SPECS) for (let z = r.zMin; z <= r.zMax; z += 1) for (const x of [r.xMin, r.xMax]) assert.equal(S.hillTerraceDrop(x, z), 0, `${r.id} at ${x}, ${z}`);
  for (const f of T.FOOTPATH_RECTS) for (let x = f.xMin; x <= f.xMax; x += 0.5) for (const z of [f.zMin, f.zMax]) assert.equal(S.hillTerraceDrop(x, z), 0);
  assert.equal(S.hillTerraceDrop(-65, 187.5), 0);
});

test('U-071: nobody driving down Thames Street sees the row before the last houses, and the middle of Tyne Street stays open', () => {
  const block = T.WORLD_COLLIDERS.find((c) => c.label === 'Criterion & South-West Block');
  // The line of sight past the block's corner, at the depth of each house's garden front.
  const reach = (eyeX, eyeZ, cornerX, z) => cornerX + ((cornerX - eyeX) / (block.maxZ - eyeZ)) * (z - block.maxZ);
  const screen = PLANTED_PLOTS.find((p) => p.id === 'cape-plot-east');
  const houses = S.hillStreetColliders().filter((c) => c.label === 'Hill villa');
  for (const c of houses) for (let z = -150; z <= 45; z += 5) for (const x of [-104, -100]) {
    if (c.minX > reach(x, z, block.minX, c.maxZ)) continue;
    // Past the corner, the line must run through the trees of the Arbor Day plot in the paddock, not beside them.
    for (const corner of [c.minX, Math.min(c.maxX, reach(x, z, block.minX, c.maxZ))]) {
      const across = (atZ) => x + ((corner - x) / (c.maxZ - z)) * (atZ - z);
      assert.ok([across(screen.minZ), across(screen.maxZ)].every((at) => at > screen.minX - 1.5 && at < screen.maxX), `a villa in Thames Street's view from ${x}, ${z}`);
    }
  }
  assert.ok(houses.every((c) => c.maxX < -30), 'a villa across the end of Tyne Street');
});

test('U-071: the bank is smooth: no step anywhere, nowhere steeper than 1 in 2', () => {
  for (let x = -110; x <= 0; x += 1) for (let z = 128; z <= 187; z += 0.5) {
    const dz = Math.abs(ground(x, z + 0.5) - ground(x, z)) / 0.5;
    const dx = Math.abs(ground(x + 0.5, z) - ground(x, z)) / 0.5;
    assert.ok(dz < 0.5 && dx < 0.5, `slope ${Math.max(dx, dz).toFixed(2)} at ${x}, ${z}`);
  }
});

test('U-071: each villa has one storey to the road and two to the garden, and stands in the ground', () => {
  for (const v of S.HILL_VILLAS) {
    const floor = M.villaFloorY(v);
    const front = H.frontWallZ + D.verandah + D.bay;
    const back = H.frontWallZ - D.body - D.backVerandah;
    for (const u of [-0.5, 0, 0.5]) {
      const x = v.x + u * v.w;
      const up = floor - ground(x, front);
      assert.ok(up > 0.3 && up < 1.2, `${v.id}: main floor ${up.toFixed(2)} m over the front garden`);
      const low = floor - V.LOWER_M - ground(x, back);
      assert.ok(low > 0.1 && low < 1.1, `${v.id}: lower floor ${low.toFixed(2)} m over the back garden`);
    }
    // The stone and the boards reach below the ground all round.
    const parts = V.villaParts(v, M.villaGround(v));
    const lowest = (role) => Math.min(...parts.filter((p) => p.role === role).flatMap((p) => p.tris.map((t) => t[1])));
    for (const u of [-0.5, 0, 0.5]) assert.ok(floor + lowest('stone') < ground(v.x + u * v.w, back) - 0.1, `${v.id}: daylight under the stone`);
  }
});

test('U-071: every solid of a villa faces outward, mirrored or not, and stays within its collider', () => {
  const boxes = S.hillStreetColliders().filter((c) => c.label === 'Hill villa');
  assert.equal(boxes.length, S.HILL_VILLAS.length);
  S.HILL_VILLAS.forEach((v, i) => {
    const floor = M.villaFloorY(v);
    for (const p of V.villaParts(v, M.villaGround(v))) {
      assert.equal(p.tris.length % 3, 0);
      let volume = 0;
      for (let t = 0; t < p.tris.length; t += 3) {
        const [a, b, c] = p.tris.slice(t, t + 3);
        assert.ok([...a, ...b, ...c].every(Number.isFinite), `${v.id}: a ${p.role} corner is not a number`);
        volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      }
      assert.ok(volume > -1e-6, `${v.id}: a ${p.role} part is inside out (${volume.toFixed(4)})`);
      // What a car could touch (below 2 m over the ground outside) is in the collider; steps stand inside the garden fence.
      for (const [x, y, z] of p.tris) {
        const [wx, wz] = [v.x + x, H.frontWallZ + z];
        assert.ok(wz < H.fenceZ - 0.4 && wz > H.backFenceZ + 2 && wx > H.minX + 0.5 && wx < H.maxX - 0.5, `${v.id}: ${p.role} outside the gardens`);
        if (floor + y - ground(wx, wz) < 2 && p.role === 'wall') assert.ok(wx >= boxes[i].minX - 0.01 && wx <= boxes[i].maxX + 0.01, `${v.id}: a wall outside its collider`);
      }
    }
  });
});

test('U-071: the garden fence closes the row all round, and the car stops at it from every side', async () => {
  const fence = S.hillStreetColliders().filter((c) => c.label === 'Garden fence');
  assert.equal(fence.length, 4);
  const inFence = (x, z) => fence.some((c) => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ);
  for (let x = H.minX; x <= H.maxX; x += 0.25) assert.ok(inFence(x, H.fenceZ) && inFence(x, H.backFenceZ));
  for (let z = H.backFenceZ; z <= H.fenceZ; z += 0.25) assert.ok(inFence(H.minX, z) && inFence(H.maxX, z));
  for (const c of S.hillStreetColliders()) assert.ok(T.WORLD_COLLIDERS.some((w) => w.label === c.label && w.minX === c.minX && w.minZ === c.minZ), 'a collider terrain.ts does not have');
  // The first twelve entries of WORLD_COLLIDERS are the town blocks that level the ground: this row must not be among them.
  assert.ok(T.WORLD_COLLIDERS.slice(0, 12).every((c) => c.label !== 'Hill villa' && c.label !== 'Garden fence'));
});

test('U-071: every gate stands before its steps; drawn things outside the fence are only plants', () => {
  for (const v of S.HILL_VILLAS) {
    const steps = V.villaParts(v, M.villaGround(v)).filter((p) => p.role === 'deck').flatMap((p) => p.tris).filter((t) => t[2] > D.verandah + 0.1);
    const mid = (Math.min(...steps.map((t) => t[0])) + Math.max(...steps.map((t) => t[0]))) / 2;
    assert.ok(Math.abs(v.x + mid - G.villaGateX(v)) < 0.15, `${v.id}: gate ${(G.villaGateX(v) - v.x - mid).toFixed(2)} m off its steps`);
  }
  for (const p of G.buildGardenPlan(ground).parts) for (const [x, , z] of p.tris) {
    if (p.layer === 'fence') assert.ok(z <= H.fenceZ + 0.1 && z >= H.backFenceZ - 0.1 && x >= H.minX - 0.12 && x <= H.maxX + 0.12, 'fence timber beyond its collider');
    assert.ok(z < 188.6, 'a plant on the road');
  }
});

test('U-071: built, the row is cheap, makes no post colliders, and its flowers and lamps follow the calendar and the hour', () => {
  const street = M.buildHillStreet((t) => t);
  let meshes = 0;
  const cost = {};
  street.group.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const n = o.isInstancedMesh ? (o.geometry.index.count / 3) * o.count : o.geometry.attributes.position.count / 3;
    const kind = o.name.replace(/^hill-villa-(red-roof|[a-z]+)-/, '');
    cost[kind] = (cost[kind] ?? 0) + n;
  });
  const total = Object.values(cost).reduce((a, b) => a + b, 0);
  const onlyNear = ['fine-parts', 'hill-street-leaves', 'hill-street-strap-leaves', 'hill-street-blooms'].reduce((a, k) => a + cost[k], 0);
  assert.ok(meshes <= 32, `${meshes} meshes`);
  assert.ok(total - onlyNear <= 40000, `${total - onlyNear} triangles from far away`);
  assert.ok(total - cost['hill-street-leaves-far'] <= 120000, `${total} triangles from near by`);
  assert.equal(derivePostColliders(street.group, ground).length, 0);
  assert.equal(street.chimneys.length, S.HILL_VILLAS.length * 2);
  const bloom = street.group.getObjectByName('hill-street-blooms');
  const lace = street.group.getObjectByName('hill-villa-red-roof-curtains').material;
  street.setAtmosphere(0, 0, 45);
  assert.ok(bloom.visible && lace.emissiveIntensity === 0);
  street.setAtmosphere(0, 1, 200);
  assert.ok(!bloom.visible && lace.emissiveIntensity > 0.3);
  // Beyond the last level's distance the fine parts are not drawn.
  const lod = street.group.getObjectByName('hill-villa-red-roof-fine');
  const eye = new THREE.PerspectiveCamera();
  street.group.updateMatrixWorld(true);
  for (const [z, shown] of [[190, true], [60, false]]) {
    eye.position.set(S.HILL_VILLAS.find((v) => v.id === 'red-roof').x, 6, z);
    eye.updateMatrixWorld(true);
    lod.update(eye);
    assert.equal(lod.levels[0].object.visible, shown);
  }
});
