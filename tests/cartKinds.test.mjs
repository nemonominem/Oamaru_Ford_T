// C-140: the carts' rows (src/sim/cartKinds.ts), what is made of them, and their place in the traffic.
import { withTraffic } from './trafficHarness.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { CART_JOINT, CART_KINDS, CART_SIGNS } = await import('../src/sim/cartKinds.ts');
const { cartShape, NEAR_FINENESS, SIGN_SHEET, wheelShape } = await import('../src/sim/cartGeometry.ts');
const { rollCart } = await import('../src/sim/cartBodies.ts');
const { DRAW_RULES } = await import('../src/sim/render/drawBudget.ts');
const { PARKED_DRAY_FOOTPRINT } = await import('../src/sim/terrain.ts');

const FINENESSES = [NEAR_FINENESS, ...DRAW_RULES.tiers];
const points = (list) => Array.from({ length: list.position.length / 3 }, (_, i) => list.position.slice(i * 3, i * 3 + 3));
const both = (shape) => [...points(shape.painted), ...points(shape.metal)];
const triangles = (kind, fine) => {
  const s = cartShape(kind, fine);
  return (s.painted.position.length + s.metal.position.length + 2 * wheelShape(kind.wheel, 1, fine).position.length) / 9;
};

for (const [id, kind] of Object.entries(CART_KINDS)) {
  test(`C-140 ${id}: every face is turned outwards, at every distance`, () => {
    for (const fine of FINENESSES) {
      const s = cartShape(kind, fine);
      for (const list of [s.painted, s.metal, wheelShape(kind.wheel, 1, fine), wheelShape(kind.wheel, -1, fine)]) {
        for (const values of [list.position, list.normal, list.color, list.uv]) assert.ok(values.every(Number.isFinite));
        assert.equal(list.normal.length, list.position.length);
        assert.equal(list.uv.length / 2, list.position.length / 3);
        const p = points(list);
        const n = points({ position: list.normal });
        for (let i = 0; i < p.length; i += 3) {
          const [a, b, c] = [p[i], p[i + 1], p[i + 2]];
          const u = b.map((v, k) => v - a[k]);
          const w = c.map((v, k) => v - a[k]);
          const face = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
          const facing = [0, 1, 2].reduce((d, k) => d + face[k] * (n[i][k] + n[i + 1][k] + n[i + 2][k]), 0);
          assert.ok(facing > -1e-9, `triangle ${i / 3} at ${a}`);
        }
      }
    }
  });

  test(`C-140 ${id}: the crash box holds the cart and its wheels, without room to spare`, () => {
    const all = both(cartShape(kind));
    const rims = points(wheelShape(kind.wheel, 1)).map(([x, y, z]) => [x + kind.wheel.x, y + kind.wheel.radius, z + kind.axle.z]);
    const wide = Math.max(...[...all, ...rims].map(([x]) => Math.abs(x)));
    const rear = Math.max(...[...all, ...rims].map(([, , z]) => -z));
    assert.ok(wide <= kind.box.halfWidth && wide > kind.box.halfWidth - 0.12, `half width ${wide.toFixed(3)}`);
    assert.ok(rear <= kind.box.rear && rear > kind.box.rear - 0.12, `tail at ${rear.toFixed(3)}`);
    assert.ok(Math.abs(Math.min(...rims.map(([, y]) => y))) < 0.01, 'the tyres stand on the ground');
  });

  test(`C-140 ${id}: the joint with the horse is kept`, () => {
    const all = both(cartShape(kind));
    const besideHorse = all.filter(([, , z]) => z > CART_JOINT.bodyFrontZ + 0.25);
    assert.ok(besideHorse.length > 0);
    for (const [x, y] of besideHorse) {
      assert.ok(Math.abs(Math.abs(x) - CART_JOINT.shaftX) < 0.05 && Math.abs(y - CART_JOINT.shaftY) < 0.05, `only shafts beside the horse, not ${x}, ${y}`);
    }
    assert.ok(Math.abs(Math.max(...all.map(([, , z]) => z)) - CART_JOINT.shaftTipZ) < 0.01);
    for (const [x, y, z] of all) if (Math.abs(x) < 0.3) assert.ok(z <= CART_JOINT.bodyFrontZ + 0.02, `body reaches the rump at ${x}, ${y}, ${z}`);
  });

  test(`C-140 ${id}: nothing of the body stands in a wheel`, () => {
    const { wheel, axle } = kind;
    const inner = wheel.x - wheel.width / 2;
    for (const [x, y, z] of both(cartShape(kind))) {
      const r = Math.hypot(y - wheel.radius, z - axle.z);
      assert.ok(Math.abs(x) <= inner || r > wheel.radius, `(${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) is in the wheel`);
    }
  });

  test(`C-140 ${id}: far versions cost less and stay as big`, () => {
    const cost = FINENESSES.map((f) => triangles(kind, f));
    const from45 = 1 + DRAW_RULES.tiers.findIndex((t) => t.fromM >= 45);
    assert.ok(cost[0] <= 3300 && cost[from45] < cost[0] * 0.85 && cost.every((c, i) => !i || c <= cost[i - 1]), cost.join(' / '));
    const reach = (f) => both(cartShape(kind, f)).reduce((m, p) => p.map((v, k) => Math.max(m[k], Math.abs(v))), [0, 0, 0]);
    const near = reach(NEAR_FINENESS);
    reach(DRAW_RULES.tiers[0]).forEach((v, k) => assert.ok(Math.abs(v - near[k]) < 0.03, `axis ${k}: ${v} against ${near[k]}`));
  });

  test(`C-140 ${id}: the driver has something under him`, () => {
    const [x, y, z] = kind.driver.at;
    // A surface within 6 cm below the feet or the seat, on all sides of the spot.
    const tops = both(cartShape(kind)).filter(([, py]) => py <= y + 0.02 && py > y - 0.06);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      assert.ok(tops.some(([px, , pz]) => (px - x) * sx > 0.05 && (pz - z) * sz > 0.05), `nothing under the driver towards ${sx}, ${sz}`);
    }
  });
}

test('C-140: the parked dray that stops the car is the grain dray that is drawn', () => {
  const { box } = CART_KINDS.grain;
  assert.ok(PARKED_DRAY_FOOTPRINT.halfWidth >= box.halfWidth && PARKED_DRAY_FOOTPRINT.halfWidth - box.halfWidth < 0.1);
  assert.equal(-PARKED_DRAY_FOOTPRINT.zMin, box.rear);
});

test('C-140: every sign has its own place on the sheet, clear of the plain patch', () => {
  const places = Object.values(SIGN_SHEET.places);
  assert.equal(places.length, Object.keys(CART_SIGNS).length);
  places.forEach((p, i) => {
    assert.ok(p.x + p.w <= SIGN_SHEET.plain.x && p.y + p.h <= SIGN_SHEET.height);
    places.slice(i + 1).forEach((q) => assert.ok(p.y + p.h <= q.y || q.y + q.h <= p.y));
  });
});

test('C-140: a wheel turns once for each length of its own rim', () => {
  for (const kind of Object.values(CART_KINDS)) {
    const wheels = [{ rotation: { x: 0 } }, { rotation: { x: 0 } }];
    rollCart({ kind, wheels }, 2 * Math.PI * kind.wheel.radius);
    for (const w of wheels) assert.ok(Math.abs(w.rotation.x - 2 * Math.PI) < 1e-9);
  }
});

test('C-140: a seated carter touches his seat and his footboard', async () => {
  const THREE = await import('three');
  const { createCharacterPool } = await import('../src/sim/characterModels.ts');
  const { createCartWorkshop } = await import('../src/sim/cartBodies.ts');
  await withTraffic(() => {
    const pool = createCharacterPool();
    const workshop = createCartWorkshop((x) => x);
    for (const [id, kind] of Object.entries(CART_KINDS)) {
      if (kind.driver.pose !== 'sits') continue;
      const cart = workshop.build(id);
      const man = pool.buildHuman('worker', 8, { seated: true, legRoom: true });
      cart.seat(man);
      cart.group.updateMatrixWorld(true);
      const soles = new THREE.Box3().setFromObject(man.leftKnee).min.y;
      const legs = [man.leftLeg, man.rightLeg];
      legs.forEach((l) => l.removeFromParent());
      const seat = new THREE.Box3().setFromObject(man.group).min.y;
      const [x, y, z] = kind.driver.at;
      assert.ok(Math.abs(seat - y) < 0.015, `${id}: hips at ${seat.toFixed(3)}, seat at ${y}`);
      const board = both(cartShape(kind)).filter(([px, py, pz]) => Math.abs(px - x) > 0.3 && pz > z + 0.25 && Math.abs(py - soles) < 0.03);
      assert.ok(board.length > 0, `${id}: no footboard under his soles at ${soles.toFixed(3)}`);
    }
    pool.dispose();
  });
});

test('C-140: in the traffic, each cart rolls on its own wheels, stands on the road and is met by its own box', async () => {
  await withTraffic((traffic) => {
    for (let i = 1; i <= 600; i++) traffic.update(1 / 60, i / 60, 0, false);
    const audit = traffic.getGroundingAudit();
    const carts = [...audit.violations].filter((v) => /dray/.test(v.kind));
    assert.deepEqual(carts, []);
    const boxes = traffic.getObstacles().filter((o) => o.box && o.box.front === 3.05).map((o) => o.box);
    for (const kind of Object.values(CART_KINDS)) assert.ok(boxes.includes(kind.box), kind.label);
    for (const kind of Object.values(CART_KINDS)) {
      const drawn = [];
      traffic.group.traverse((o) => o.name === kind.label && drawn.push(o));
      assert.ok(drawn.length > 0, `${kind.label} is drawn`);
      assert.ok(drawn[0].children.filter((c) => c.isMesh).length <= 4, `${kind.label} takes at most four draw calls`);
    }
  });
});
