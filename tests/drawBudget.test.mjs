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

test('C-139: ground tiles hold every triangle once, and a level tile becomes two', () => {
  const geo = new THREE.PlaneGeometry(48, 32, 24, 16).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getX(i) < 4 ? Math.sin(pos.getX(i)) + pos.getZ(i) * 0.1 : -1.8);
  geo.computeVertexNormals();
  const tiles = tileGround(geo, 24, 16, 8);
  assert.equal(tiles.length, 6);
  const whole = new Set(triangleSet(geo));
  const flat = tiles.filter((t) => trianglesOf(t) === 2);
  assert.equal(flat.length, 2, 'both tiles from x = 8 on lie on level ground');
  const cut = tiles.filter((t) => trianglesOf(t) !== 2).flatMap(triangleSet);
  assert.equal(new Set(cut).size, cut.length, 'no triangle twice');
  assert.ok(cut.every((t) => whole.has(t)), 'only triangles of the whole piece');
  assert.equal(cut.length + flat.length * 128, whole.size, 'none missing');
  for (const t of tiles) {
    const v = new THREE.Vector3();
    for (let i = 0; i < t.index.count; i++) {
      v.fromBufferAttribute(pos, t.index.getX(i));
      assert.ok(t.boundingSphere.distanceToPoint(v) <= 1e-6, 'the culling sphere holds the tile');
    }
  }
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
