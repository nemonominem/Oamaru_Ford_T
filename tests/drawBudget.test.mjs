// C-139: the draw rules (src/sim/render/drawBudget.ts, docs/TECHNICAL.md §4.1) leave the picture alone and save what they say.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { joinStillParts } from '../src/sim/render/joinStill.ts';

const { DRAW_RULES, coarserRound, createDistanceTiers, setFarShapes, tileGround, tileInstances } = await import('../src/sim/render/drawBudget.ts');

const trianglesOf = (geo) => geo.index.count / 3;
/** Triangles as strings that keep the winding but not the starting corner or the order. */
const triangleSet = (geo) => {
  const out = [];
  for (let i = 0; i < geo.index.count; i += 3) {
    const t = [geo.index.getX(i), geo.index.getX(i + 1), geo.index.getX(i + 2)];
    const k = t.indexOf(Math.min(...t));
    out.push([t[k], t[(k + 1) % 3], t[(k + 2) % 3]].join(','));
  }
  return out.sort();
};

const ROUND = {
  sphere: new THREE.SphereGeometry(0.108, 14, 12),
  'cap (part of a sphere)': new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
  cylinder: new THREE.CylinderGeometry(0.172, 0.142, 0.46, 12),
  'tall cylinder': new THREE.CylinderGeometry(0.2, 0.2, 2, 16, 4),
  'open mudguard': new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
  cone: new THREE.ConeGeometry(0.082, 0.18, 10),
  torus: new THREE.TorusGeometry(0.56, 0.05, 8, 22),
  'half torus': new THREE.TorusGeometry(0.096, 0.011, 6, 14, Math.PI),
};

test('C-139: the vertex layouts match three.js (no error allowed gives its own triangles back)', () => {
  for (const [name, geo] of Object.entries(ROUND)) {
    assert.deepEqual(triangleSet(coarserRound(geo, 0)), triangleSet(geo), name);
  }
  assert.equal(coarserRound(new THREE.BoxGeometry(1, 1, 1), 0.1), null);
});

test('C-139: a coarser round part keeps its outline within the limit and shares its vertices', () => {
  const v = new THREE.Vector3();
  for (const [name, geo] of Object.entries(ROUND)) {
    for (const limit of [0.015, 0.033]) {
      const coarse = coarserRound(geo, limit);
      if (!coarse) continue;
      assert.equal(coarse.attributes.position, geo.attributes.position, `${name}: same vertices`);
      assert.ok(trianglesOf(coarse) < trianglesOf(geo), `${name}: fewer triangles`);
      assert.ok(trianglesOf(coarse) >= 4, `${name}: still a shape`);
      // Every vertex of the full shape lies within the limit of the coarse surface (two axes, so twice the limit).
      const pos = geo.attributes.position;
      const tris = [];
      for (let i = 0; i < coarse.index.count; i += 3) {
        tris.push(new THREE.Triangle(...[0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, coarse.index.getX(i + k)))));
      }
      const near = new THREE.Vector3();
      let worst = 0;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        worst = Math.max(worst, Math.min(...tris.map((t) => t.closestPointToPoint(v, near).distanceTo(v))));
      }
      assert.ok(worst <= limit * 2, `${name} at ${limit}: ${worst.toFixed(4)} m off`);
    }
  }
  assert.ok(trianglesOf(coarserRound(ROUND.sphere, 0.015)) < 120, 'a head at 45 m');
});

test('C-139: ground tiles cover the ground once, without a gap between two of them, and level ground takes few triangles', () => {
  const [segX, segZ] = [24, 16];
  const geo = new THREE.PlaneGeometry(48, 32, segX, segZ).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  // A waver on the left, a slope with a ripple of 5 mm on it in the middle, level ground on the right.
  const height = (x, z) => (x < -8 ? Math.sin(x) * Math.cos(z) : x < 8 ? (x + 8) * 0.1 + 0.0025 * Math.sin(x * 9 + z * 5) : 1.6);
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  geo.deleteAttribute('normal');
  const tiles = tileGround(geo, segX, segZ, 8);
  assert.equal(tiles.length, 6);
  assert.ok(tiles.filter((t) => trianglesOf(t) === 128).length >= 2, 'the waver keeps every triangle');
  assert.ok(tiles.reduce((n, t) => n + trianglesOf(t), 0) < 2 * 128 + 4 * 24, 'the rest is drawn with few');
  let area = 0;
  const edges = new Map();
  const [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3());
  for (const t of tiles) {
    for (let i = 0; i < t.index.count; i += 3) {
      const corner = [0, 1, 2].map((k) => t.index.getX(i + k));
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(pos, corner[k]));
      const twice = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      assert.ok(twice > 0, 'faces up, and is no mere line');
      area += twice / 2;
      for (let k = 0; k < 3; k++) edges.set(`${corner[k]}-${corner[(k + 1) % 3]}`, (edges.get(`${corner[k]}-${corner[(k + 1) % 3]}`) ?? 0) + 1);
      for (const v of [a, b, c]) assert.ok(t.boundingSphere.distanceToPoint(v) <= 1e-6, 'the culling sphere holds the tile');
      const mid = a.clone().add(b).add(c).divideScalar(3);
      if (mid.x > 8) assert.ok(Math.abs(mid.y - 1.6) < 1e-6);
    }
  }
  assert.ok(Math.abs(area - 48 * 32) < 1e-6, 'all of it, once');
  const onRim = (i) => i % (segX + 1) === 0 || i % (segX + 1) === segX || i <= segX || i >= (segX + 1) * segZ;
  for (const [edge, n] of edges) {
    const [from, to] = edge.split('-').map(Number);
    assert.equal(n, 1);
    if (!(onRim(from) && onRim(to))) assert.ok(edges.has(`${to}-${from}`), `edge ${edge} has a neighbour that shares it from end to end`);
  }
  assert.equal(tileGround(geo, segX, segZ, 8, false).reduce((n, t) => n + trianglesOf(t), 0), segX * segZ * 2, 'and every triangle where asked');
});

test('C-139: a map-wide set of repeated things is cut into tiles in place; small and moving sets stay whole', () => {
  const root = new THREE.Group();
  const box = new THREE.BoxGeometry(0.1, 1, 0.1);
  const mat = new THREE.MeshBasicMaterial();
  const make = (count, name) => {
    const inst = new THREE.InstancedMesh(box, mat, count);
    for (let i = 0; i < count; i++) inst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 3 - 200, 0, 7));
    inst.name = name;
    inst.castShadow = true;
    root.add(inst);
    return inst;
  };
  make(150, 'fence').userData.kind = 'fences';
  const few = make(20, 'few');
  const moving = make(150, 'moving');
  moving.frustumCulled = false;
  tileInstances(root);
  const [holder] = root.children;
  assert.equal(holder.name, 'fence');
  assert.equal(holder.userData.kind, 'fences');
  assert.ok(holder.children.length >= 5);
  assert.equal(holder.children.reduce((n, t) => n + t.count, 0), 150);
  assert.ok(holder.children.every((t) => t.castShadow && t.boundingSphere.radius < DRAW_RULES.instanceTileM));
  assert.deepEqual(root.children.slice(1), [few, moving]);
});

test('C-139: a far figure loses its small parts and its extra corners, and gets them back', () => {
  const group = new THREE.Group();
  const figure = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial();
  const head = new THREE.Mesh(ROUND.sphere, mat);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), mat);
  figure.add(head, eye);
  group.add(figure);
  const tiers = createDistanceTiers();
  tiers.addActors(group);
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 500);
  const at = (metres) => {
    camera.position.set(0, 0, metres);
    camera.updateMatrixWorld();
    tiers.update(camera);
    return [trianglesOf(head.geometry), eye.layers.mask !== 0];
  };
  const full = trianglesOf(ROUND.sphere);
  assert.deepEqual(at(20), [full, true]);
  assert.deepEqual(at(46), [full, true], 'the line has a margin');
  const far = at(60);
  assert.ok(far[0] < full / 2 && !far[1]);
  assert.deepEqual(at(44), far, 'and back inside it');
  assert.ok(at(130)[0] < far[0]);
  assert.deepEqual(at(20), [full, true]);
  at(130);
  tiers.update(camera, true);
  assert.equal(trianglesOf(head.geometry), full, 'full detail on request');
  at(130);
  tiers.dispose();
  assert.equal(head.geometry, ROUND.sphere);
  assert.notEqual(eye.layers.mask, 0);
});

test('C-205: joined parts lose with the distance what they lost apart', () => {
  const mat = new THREE.MeshBasicMaterial();
  const petal = new THREE.SphereGeometry(0.045, 6, 4);
  const bed = () => {
    const root = new THREE.Group();
    const place = (geo, x) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.x = x;
      root.add(m);
    };
    [ROUND.sphere, petal, petal, ROUND.cylinder, new THREE.BoxGeometry(1, 1, 1), new THREE.SphereGeometry(0.02, 6, 4)].forEach((g, i) => place(g, i * 0.4));
    return root;
  };
  const drawnAt = (root) => {
    const group = new THREE.Group().add(root);
    const tiers = createDistanceTiers();
    tiers.addActors(group);
    const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 500);
    return [10, 60, 130, 200, 10].map((metres) => {
      camera.position.set(0, 0, metres);
      camera.updateMatrixWorld();
      tiers.update(camera);
      let n = 0;
      root.traverse((m) => m.isMesh && m.layers.mask && (n += trianglesOf(m.geometry)));
      return n;
    });
  };
  const apart = drawnAt(bed());
  const one = bed();
  joinStillParts(one);
  assert.equal(one.children.length, 1);
  assert.deepEqual(drawnAt(one), apart);
  assert.ok(apart[3] < apart[0] / 3);

  const specks = new THREE.Group().add(new THREE.Mesh(petal, mat), new THREE.Mesh(petal, mat));
  joinStillParts(specks);
  assert.equal(drawnAt(specks)[3], 0, 'nothing left: not drawn');
});

test('C-140: a merged shape brings its own far versions, and gets the near one back', () => {
  const near = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  const far = DRAW_RULES.tiers.map(() => near.clone());
  assert.throws(() => setFarShapes(near, []));
  setFarShapes(near, far);
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(near, new THREE.MeshBasicMaterial());
  group.add(new THREE.Group().add(mesh));
  const tiers = createDistanceTiers();
  tiers.addActors(group);
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 2000);
  for (const [z, shape] of [[10, near], ...DRAW_RULES.tiers.map((t, i) => [t.fromM * 1.2, far[i]]), [10, near]]) {
    camera.position.set(0, 0, z);
    tiers.update(camera);
    assert.equal(mesh.geometry, shape, `${z} m`);
  }
});

test('a simple shadow shape: the eye still gets every corner, the shadow map fewer, and shared shapes are done once', async () => {
  const { simplifyShadows } = await import('../src/sim/render/shadowShape.ts');
  const root = new THREE.Group();
  const geo = new THREE.TorusGeometry(0.38, 0.045, 10, 32);
  const full = geo.index.count;
  const wheels = [new THREE.Mesh(geo), new THREE.Mesh(geo)];
  const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.004));
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.3));
  root.add(...wheels, rivet, box, glass);
  for (const m of [...wheels, rivet, box]) m.castShadow = true;
  simplifyShadows(root, 0.01);
  assert.equal(rivet.castShadow, false, 'a rivet throws no shadow');
  assert.equal(glass.castShadow, false, 'what threw none still throws none');
  assert.equal(box.geometry.index.count, 36, 'a box stays as it is');
  assert.equal(geo.drawRange.count, full);
  assert.equal(geo.index.count - full < full * 0.6, true, `${(geo.index.count - full) / 3} of ${full / 3} triangles in the shadow`);
  wheels[1].onBeforeShadow(null, null, null, null, geo);
  assert.equal(geo.drawRange.start, full);
  wheels[1].onAfterShadow(null, null, null, null, geo);
  assert.deepEqual([geo.drawRange.start, geo.drawRange.count], [0, full]);
  // The simple wheel is as big as the full one, to a centimetre.
  const p = geo.attributes.position;
  let reach = 0;
  for (let i = full; i < geo.index.count; i++) reach = Math.max(reach, Math.hypot(p.getX(geo.index.getX(i)), p.getY(geo.index.getX(i))));
  assert.ok(reach > 0.415);
});

test('what waits for its model stays out of sight whatever the distance, and is drawn by the usual rules once it has come', async () => {
  const { putOutOfSight, bringIntoSight, isOutOfSight } = await import('../src/sim/render/outOfSight.ts');
  const group = new THREE.Group();
  const cart = new THREE.Mesh(ROUND.sphere, new THREE.MeshBasicMaterial());
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), cart.material);
  group.add(new THREE.Group().add(cart, eye));
  [cart, eye].forEach(putOutOfSight);
  const tiers = createDistanceTiers();
  tiers.addActors(group);
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 500);
  const drawn = (metres) => {
    camera.position.set(0, 0, metres);
    tiers.update(camera);
    return [cart, eye].map((m) => m.layers.test(camera.layers));
  };
  for (const metres of [20, 60, 130, 20, 60]) assert.deepEqual(drawn(metres), [false, false], `${metres} m, waiting`);
  assert.ok(isOutOfSight(cart));
  [cart, eye].forEach(bringIntoSight);
  assert.deepEqual(drawn(60), [true, false], 'the small part is settled at the next update, though the distance is the same');
  assert.deepEqual(drawn(20), [true, true]);
  assert.deepEqual(drawn(130), [true, false]);
  assert.deepEqual(drawn(20), [true, true]);
});

test('a built thing thinned out for the distance keeps its walls and the colour of each face', async () => {
  const { coarserIndices } = await import('../src/sim/render/coarserSkin.ts');
  const { buildTroopersMemorial } = await import('../src/sim/troopersMemorialModel.ts');
  const { cartShape, wheelShape } = await import('../src/sim/cartGeometry.ts');
  const { CART_KINDS } = await import('../src/sim/cartKinds.ts');
  const { stone } = buildTroopersMemorial((x) => x);
  const lists = [{ name: 'memorial', position: stone.geometry.attributes.position.array, normal: stone.geometry.attributes.normal.array, color: stone.geometry.attributes.color.array }];
  for (const [id, kind] of Object.entries(CART_KINDS)) lists.push({ name: id, ...cartShape(kind).painted }, { name: `${id} wheel`, ...wheelShape(kind.wheel, 1) });
  // Seen from each side: how much of each shade of light shows, by the way the face looks and its colour.
  const shows = ({ position, normal, color }, index) => {
    const seen = new Map();
    const [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3());
    for (let t = 0; t < index.length; t += 3) {
      [a, b, c].forEach((v, k) => v.fromArray(position, index[t + k] * 3));
      const area = b.sub(a).cross(c.sub(a)).length() / 2;
      const n = [0, 1, 2].map((k) => normal[index[t] * 3 + k]);
      const side = n.reduce((best, v, k) => (Math.abs(v) > Math.abs(n[best]) ? k : best), 0);
      const light = [0, 1, 2].reduce((sum, k) => sum + Math.sqrt(color[index[t] * 3 + k]), 0) / 3;
      const key = `${side}${n[side] > 0 ? '+' : '-'} ${light > 0.5 ? 'pale' : 'dark'}`;
      seen.set(key, (seen.get(key) ?? 0) + area);
    }
    return seen;
  };
  for (const list of lists) {
    const all = Uint32Array.from({ length: list.position.length / 3 }, (_, i) => i);
    const before = shows(list, all);
    const total = [...before.values()].reduce((s, v) => s + v, 0);
    for (const index of coarserIndices(list.position, all, DRAW_RULES.tiers.map((t) => t.outlineErrorM), list.color, list.normal)) {
      assert.ok(index.length < all.length && index.every((i) => i >= 0), list.name);
      const after = shows(list, index);
      for (const [key, area] of before) assert.ok(Math.abs((after.get(key) ?? 0) - area) < total * 0.05, `${list.name}, ${key}: ${area.toFixed(2)} m2 became ${(after.get(key) ?? 0).toFixed(2)} of ${total.toFixed(1)}`);
    }
  }
});
