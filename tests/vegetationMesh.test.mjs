// The drawing of the trees and their shade (src/sim/render/vegetationMesh.ts): shapes, seasons, and which patches show. No renderer.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const v = await import('../src/sim/vegetation.ts');
const { buildVegetation, cardGeometry, guardGeometry } = await import('../src/sim/render/vegetationMesh.ts');
const { getRenderedGroundHeight } = await import('../src/sim/terrain.ts');
const { sunWorldDirection, solarPosition } = await import('../src/sim/render/lightingTable.ts');
const { layoutShopfronts } = await import('../src/sim/shopfrontPlan.ts');
const { DRAW_RULES } = await import('../src/sim/render/drawBudget.ts');

const sunAt = (day, hour) => sunWorldDirection(solarPosition(day, hour));
const roofs = layoutShopfronts().map((l) => ({ x: l.frontX, z: (l.body.zMin + l.body.zMax) / 2, outX: l.outward, outZ: 0, widthM: l.body.zMax - l.body.zMin, depthM: Math.abs(l.verandaEdgeX - l.frontX), heightM: 3.5 }));
const build = () => buildVegetation({ track: (x) => x, atlas: new THREE.Texture(), whitePaint: new THREE.MeshStandardMaterial(), roofs, ground: getRenderedGroundHeight });
const boxAt = (x, z) => ({ x, y: 0, z, half: 28, toSun: 45, fromSun: 25 });
/** The patches drawn now: middle, half sizes from the corners, strength. */
const drawn = (veg) =>
  veg.shade.children.flatMap((m) => {
    if (!m.visible) return [];
    const { position: p, color: c } = m.geometry.attributes;
    const out = [];
    for (let i = 0; i < m.geometry.drawRange.count; i += 6) {
      const k = m.geometry.index.getX(i);
      const at = [0, 1, 2, 3].map((j) => new THREE.Vector3().fromBufferAttribute(p, k + j));
      out.push({ at, mid: at[0].clone().add(at[2]).multiplyScalar(0.5), wide: at[0].distanceTo(at[1]), strong: c.getW(k) });
    }
    return out;
  });

test('cards: foot on the ground, the front facing +z, two or four triangles', () => {
  for (const [id, kind] of Object.entries(v.PLANT_KINDS)) {
    for (const state of Object.keys(kind.pictures)) {
      const g = cardGeometry(id, state);
      g.computeBoundingBox();
      assert.ok(g.boundingBox.min.y <= 0 && g.boundingBox.min.y > -0.12 && g.boundingBox.max.y > 0.9, `${id} ${state}`);
      assert.ok(g.index.count === 6 || g.index.count === 12);
      const at = (i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, g.index.getX(i));
      for (let i = 0; i < g.index.count; i += 3) assert.ok(at(i + 1).sub(at(i)).cross(at(i + 2).sub(at(i))).z > 0);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
    }
  }
});

test('guard: every post shows its outer faces, and it stays light', () => {
  const p = guardGeometry().attributes.position;
  assert.ok(p.count / 3 <= 72, `${p.count / 3} triangles`);
  let volume = 0;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) volume += a.fromBufferAttribute(p, i).dot(b.fromBufferAttribute(p, i + 1).cross(c.fromBufferAttribute(p, i + 2))) / 6;
  assert.ok(volume > 0, 'faces look outwards');
});

test('one small mesh for each kind on each site, so nothing is cut up or drawn out of view', () => {
  const plants = build().group.children.filter((m) => m.name.startsWith('plants '));
  assert.equal(plants.reduce((n, m) => n + m.count, 0), v.allPlants().length);
  for (const m of plants) {
    assert.ok((m.geometry.index.count / 3) * m.count < DRAW_RULES.instanceMinTriangles, m.name);
    assert.ok(m.frustumCulled && m.castShadow && m.customDepthMaterial, m.name);
  }
  // C-220: a set of guards that was cut into tiles stood in the street all year.
  for (const m of build().group.children.filter((c) => c.name.startsWith('tree guards'))) assert.ok((m.geometry.attributes.position.count / 3) * m.count < DRAW_RULES.instanceMinTriangles, m.name);
});

test('the season is right at once, after a night and after a jump of the calendar', () => {
  const veg = build();
  const planes = veg.group.children.find((m) => m.name.startsWith('plants thames-south/'));
  const leaf = cardGeometry('young-plane', 'leaf').attributes.uv.array;
  const showsLeaf = () => planes.geometry.attributes.uv.array.every((x, i) => Math.abs(x - leaf[i]) < 1e-6);
  veg.update(330, sunAt(330, 13), 1, null);
  assert.ok(showsLeaf());
  const summer = veg.stats();
  assert.ok(summer.patchesDrawn >= summer.plants, `${summer.patchesDrawn} patches for ${summer.plants} plants`);
  assert.equal(summer.darkness, v.SHADE.darkness);
  veg.update(190, { x: 0, y: -1, z: 0 }, 1, null); // midnight: no shade, but the leaves are off
  assert.ok(!showsLeaf());
  assert.equal(veg.stats().patchesDrawn, 0);
  // The sun comes back to the very place it was laid for in summer: the patches must still be those of bare trees.
  veg.update(190, sunAt(330, 13), 1, null);
  assert.ok(drawn(veg).some((p) => p.strong > 0 && p.strong < 0.3), 'bare trees throw a thin shade');
});

test('before the day they are planted the street trees, their guards and their shade are not there (H-068)', () => {
  const veg = build();
  const inThames = veg.group.children.filter((m) => /^(plants|tree guards) thames-/.test(m.name));
  assert.equal(inThames.filter((m) => m.name.startsWith('tree guards')).reduce((n, m) => n + m.count, 0), v.STREET_TREES.length);
  assert.equal(inThames.filter((m) => m.name.startsWith('plants')).length, new Set(v.STREET_TREES.map((t) => t.site)).size, 'one mesh of trees a stretch');
  const others = veg.group.children.filter((m) => !inThames.includes(m));
  const sun = sunAt(178, 12);
  const look = (day) => {
    veg.update(day, sun, 1, null);
    assert.ok(others.every((m) => m.visible), `day ${day}: the rest stays`);
    return { shown: inThames.filter((m) => m.visible).length, ...veg.stats() };
  };
  const [before, after, back] = [177, 178, 45].map(look);
  assert.equal(before.shown, 0);
  assert.equal(after.shown, inThames.length);
  assert.equal(after.plants - before.plants, v.STREET_TREES.length);
  assert.equal(after.patchesDrawn - before.patchesDrawn, 2 * v.STREET_TREES.length, 'for each tree the shade of its crown and of its stem and guard');
  assert.deepEqual([back.shown, back.plants, back.patchesDrawn], [0, before.plants, before.patchesDrawn], 'and back again');
});

test('no patch lies in the shadow map, and what the edge cuts is cut within half a piece', () => {
  const veg = build();
  for (const [day, hour] of [[45, 9], [45, 13], [45, 16], [173, 12]]) {
    const sun = sunAt(day, hour);
    for (let z = -120; z <= 90; z += 7) {
      const box = boxAt(-104, z);
      veg.update(day, sun, 1, box);
      const patches = drawn(veg);
      assert.ok(patches.length > 0);
      for (const p of patches) assert.ok(!v.inShadowBox({ ...box, half: box.half - 2, toSun: box.toSun - 2, fromSun: box.fromSun - 2 }, sun, p.mid.x, getRenderedGroundHeight(p.mid.x, p.mid.z), p.mid.z), `day ${day} at ${hour}, box at ${z}: patch at ${p.mid.x.toFixed(1)}, ${p.mid.z.toFixed(1)}`);
    }
  }
  assert.ok(roofs.flatMap(v.roofPieces).every((r) => r.widthM <= v.ROOF_PIECE_M));
});

test('with a running clock the patches are laid a tile a frame, and keep up with the sun', () => {
  const veg = build();
  let slowest = 0;
  for (let i = 0; i <= 600; i++) {
    const sun = sunAt(45, 9 + i * 0.0075); // the automatic clock at 60 frames a second
    const t = performance.now();
    veg.update(45, sun, 1, null);
    if (i > 60) slowest = Math.max(slowest, performance.now() - t);
  }
  // Every patch stands within what the sun moves in one round of the tiles.
  const fresh = build();
  fresh.update(45, sunAt(45, 9 + 600 * 0.0075), 1, null);
  const [a, b] = [drawn(veg), drawn(fresh)];
  assert.equal(a.length, b.length);
  const off = Math.max(...a.map((p, i) => Math.hypot(p.mid.x - b[i].mid.x, p.mid.z - b[i].mid.z)));
  assert.ok(off < 1, `patches up to ${off.toFixed(2)} m behind the sun`);
  console.log(`laying shade: slowest frame ${slowest.toFixed(2)} ms, up to ${off.toFixed(2)} m behind`);
});

test('snow whitens the leaves, and thaws', () => {
  const veg = build();
  const mat = veg.group.children.find((m) => m.name.startsWith('plants ')).material;
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <beginnormal_vertex>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <fog_fragment>' };
  mat.onBeforeCompile(shader, null);
  veg.setSnow(new THREE.Color(0xeef3f8), 0.8);
  assert.equal(shader.uniforms.snow.value, 0.8);
  assert.ok(shader.uniforms.snowTint.value.r > 0.8 && shader.fragmentShader.includes('snowTint'));
  veg.setSnow(new THREE.Color(0xeef3f8), 0);
  assert.equal(shader.uniforms.snow.value, 0);
});
