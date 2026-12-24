// C-159: the goods in the streets. The table is what is drawn and what is hit, so the two must agree, and nothing may
// float, overlap or stick out of the circle that traffic steers round.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const G = await import('../src/sim/streetGoods.ts');
const { createGoodsBuilder, goodsItemGeometry } = await import('../src/sim/render/streetGoodsMesh.ts');
const { ROAD_OBSTRUCTIONS } = await import('../src/sim/terrain.ts');
const { LOOSE_PROP_PARTS } = await import('../src/sim/contacts/looseProps.ts');

const groups = Object.entries(G.GOODS_GROUPS);

/** How far two footprints overlap (separating axis), 0 when apart. */
function overlap(a, b) {
  const [p, q] = [G.goodsFootprint(a), G.goodsFootprint(b)];
  let least = Infinity;
  for (const item of [a, b])
    for (const turn of [0, Math.PI / 2]) {
      const [x, z] = [Math.cos(item.yaw + turn), -Math.sin(item.yaw + turn)];
      const on = (list) => list.map((c) => c[0] * x + c[1] * z);
      const [u, v] = [on(p), on(q)];
      least = Math.min(least, Math.min(Math.max(...u), Math.max(...v)) - Math.max(Math.min(...u), Math.min(...v)));
    }
  return Math.max(0, least);
}

test('C-159: things of one group stand on the ground or on each other, and do not run through each other', () => {
  for (const [id, group] of groups)
    group.items.forEach((item, i) => {
      const box = G.goodsBox(item);
      const [low, high] = [box.at[1] - box.half[1], box.at[1] + box.half[1]];
      if (low > 1e-6) {
        const under = group.items.filter((o) => o !== item && Math.abs(G.goodsBox(o).at[1] + G.goodsBox(o).half[1] - low) < 1e-6 && overlap(item, o) > 0.1);
        assert.ok(under.length, `${id} ${i}: ${item.kind} hangs at ${low.toFixed(2)} m`);
      } else assert.ok(Math.abs(low) < 1e-6, `${id} ${i}: ${low}`);
      group.items.slice(i + 1).forEach((o, k) => {
        const other = G.goodsBox(o);
        const beside = low < other.at[1] + other.half[1] - 1e-6 && high > other.at[1] - other.half[1] + 1e-6;
        // Sacks are pillows: their boxes may meet at a corner where there is no sack.
        const give = [item, o].some((x) => G.GOODS[x.kind].form === 'sack') ? 0.06 : 0.005;
        if (beside) assert.ok(overlap(item, o) <= give, `${id}: ${item.kind} and ${o.kind} (${i}, ${i + 1 + k}) overlap by ${overlap(item, o).toFixed(3)} m`);
      });
    });
});

test('C-159: every group in the road fits the circle that traffic steers round, and that circle is not much too large', () => {
  for (const o of ROAD_OBSTRUCTIONS.filter((x) => G.isGoodsGroup(x.kind))) {
    assert.equal(G.GOODS_GROUPS[o.kind].where, 'road', o.id);
    const reach = G.goodsReach(o.kind);
    assert.ok(reach <= o.radius + 0.12 && reach >= o.radius - 0.25, `${o.id}: reaches ${reach.toFixed(2)} m, circle ${o.radius}`);
    assert.equal(LOOSE_PROP_PARTS[o.kind].length, G.GOODS_GROUPS[o.kind].items.length, `${o.id}: a thing without a body`);
  }
});

test('C-159: each thing is drawn inside the box that is hit, fills it, and is shaded', () => {
  for (const [id, group] of groups)
    group.items.forEach((item, i) => {
      const geo = goodsItemGeometry({ ...item, at: [0, 0], y: 0, yaw: 0, lean: 0 }, 3 + i);
      const box = G.goodsBox({ ...item, at: [0, 0], y: 0, yaw: 0 });
      geo.computeBoundingBox();
      const drawn = geo.boundingBox;
      const name = `${id} ${i} ${item.kind}`;
      assert.ok(Math.abs(drawn.min.y) < 0.03, `${name}: its underside is at ${drawn.min.y.toFixed(3)} m`);
      const want = new THREE.Vector3(...box.half).multiplyScalar(2);
      const got = drawn.getSize(new THREE.Vector3());
      for (const k of ['x', 'y', 'z']) assert.ok(got[k] < want[k] + 0.08 && got[k] > want[k] - 0.13, `${name}: ${k} ${got[k].toFixed(3)} m drawn, ${want[k].toFixed(3)} m solid`);
      for (const n of ['position', 'normal', 'color']) assert.ok(geo.getAttribute(n).array.every(Number.isFinite), `${name}: ${n}`);
      const tris = geo.getAttribute('position').count / 3;
      assert.ok(tris <= 460, `${name}: ${tris} triangles`);
      // Faces look outward: the volume inside is positive.
      const p = geo.getAttribute('position');
      const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      let volume = 0;
      for (let t = 0; t < p.count; t += 3) volume += a.fromBufferAttribute(p, t).dot(b.fromBufferAttribute(p, t + 1).cross(c.fromBufferAttribute(p, t + 2))) / 6;
      assert.ok(volume > want.x * want.y * want.z * 0.3 || G.GOODS[item.kind].form === 'hand-truck', `${name}: volume ${volume.toFixed(3)}`);
    });
});

test('C-159: one material, no texture; neighbours of a kind differ; two of a group are two meshes in the road, one at a shop', () => {
  const goods = createGoodsBuilder();
  assert.ok(!goods.material.map);
  assert.equal(goods.looseGroup('grain-sacks').length, 3);
  assert.equal(goods.standingGroup('shop-cases').geometry, goods.standingGroup('shop-cases').geometry, 'the shape is shared between shops');
  const [a, b] = goods.looseGroup('grain-sacks').map((m) => m.geometry.getAttribute('color').array);
  assert.notDeepEqual([...a], [...b]);
  for (const list of Object.values(G.SHOP_GOODS)) for (const id of list) assert.equal(G.GOODS_GROUPS[id].where, 'footpath');
  goods.dispose();
});
