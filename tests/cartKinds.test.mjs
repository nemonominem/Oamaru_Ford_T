// C-140: the carts' rows (src/sim/cartKinds.ts), what is made of them, and their place in the traffic.
import { withTraffic } from './trafficHarness.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { CART_JOINT, CART_KINDS, CART_SIGNS } = await import('../src/sim/cartKinds.ts');
const { cartShape, shaftHeight, SIGN_SHEET, wheelShape } = await import('../src/sim/cartGeometry.ts');
const { rollCart } = await import('../src/sim/cartBodies.ts');
const { PARKED_DRAY_FOOTPRINT } = await import('../src/sim/terrain.ts');

const points = (list) => Array.from({ length: list.position.length / 3 }, (_, i) => list.position.slice(i * 3, i * 3 + 3));
const both = (shape) => [...points(shape.painted), ...points(shape.metal)];
const triangles = (kind) => {
  const s = cartShape(kind);
  return (s.painted.position.length + s.metal.position.length + 2 * wheelShape(kind.wheel, 1).position.length) / 9;
};

for (const [id, kind] of Object.entries(CART_KINDS)) {
  test(`C-140 ${id}: every face is turned outwards`, () => {
    {
      const s = cartShape(kind);
      for (const list of [s.painted, s.metal, wheelShape(kind.wheel, 1), wheelShape(kind.wheel, -1)]) {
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
    for (const [x, y, z] of besideHorse) {
      assert.ok(Math.abs(Math.abs(x) - CART_JOINT.shaftX) < 0.05 && Math.abs(y - shaftHeight(kind, z)) < 0.045, `only shafts beside the horse, not ${x}, ${y}`);
    }
    assert.ok(Math.abs(Math.max(...all.map(([, , z]) => z)) - CART_JOINT.shaftTipZ) < 0.01);
    for (const [x, y, z] of all) if (Math.abs(x) < 0.3) assert.ok(z <= CART_JOINT.bodyFrontZ + 0.02, `body reaches the rump at ${x}, ${y}, ${z}`);
  });

  test(`C-215 ${id}: each shaft is one straight pole from the body to its tip, and passes where the horse carries it`, () => {
    const { from } = kind.shaft;
    assert.ok(Math.abs(shaftHeight(kind, CART_JOINT.shaftZ) - CART_JOINT.shaftY) < 1e-9);
    const rise = (shaftHeight(kind, CART_JOINT.shaftTipZ) - from.y) / (CART_JOINT.shaftTipZ - from.z);
    assert.ok(Math.abs(rise - CART_JOINT.shaftRise) < 0.03, `rises ${rise.toFixed(3)} a metre`);
    // Nothing else of the cart is drawn in the shaft's paint between body and horse: every corner there lies on the one line.
    const between = both(cartShape({ ...kind, pieces: [] })).filter(([x, , z]) => Math.abs(x) > 0.3 && z > from.z - 0.05);
    assert.ok(between.length > 0);
    for (const [x, y, z] of between) assert.ok(Math.hypot(Math.abs(x) - CART_JOINT.shaftX, y - shaftHeight(kind, z)) < 0.055, `a corner of the shaft at ${x}, ${y}, ${z}`);
  });

  test(`C-140 ${id}: nothing of the body stands in a wheel`, () => {
    const { wheel, axle } = kind;
    const inner = wheel.x - wheel.width / 2;
    for (const [x, y, z] of both(cartShape(kind))) {
      const r = Math.hypot(y - wheel.radius, z - axle.z);
      assert.ok(Math.abs(x) <= inner || r > wheel.radius, `(${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) is in the wheel`);
    }
  });

  test(`C-140 ${id}: cheap enough to be drawn whole at every distance`, () => {
    assert.ok(triangles(kind) <= 3300, `${triangles(kind)} triangles`);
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

test('C-213: side and cross boards show their outside: an inside-out board is seen by its far face', () => {
  // The signed volume of a closed shape is positive only if its faces look outwards.
  const volume = (p) => {
    let six = 0;
    for (let i = 0; i < p.length; i += 9) {
      const [a, b, c, d, e, f, g, h, j] = p.slice(i, i + 9);
      six += a * (e * j - f * h) - b * (d * j - f * g) + c * (d * h - e * g);
    }
    return six / 6;
  };
  for (const [id, kind] of Object.entries(CART_KINDS)) {
    const bare = volume(cartShape({ ...kind, pieces: [] }).painted.position);
    for (const p of kind.pieces.filter(({ k }) => k === 'side' || k === 'cross')) {
      assert.ok(volume(cartShape({ ...kind, pieces: [p] }).painted.position) > bare, `${id}: ${p.k} in ${p.paint}`);
    }
  }
});

test('C-140: every sign has its own place on the sheet, clear of the plain patch', () => {
  const places = Object.values(SIGN_SHEET.places);
  assert.equal(places.length, Object.keys(CART_SIGNS).length);
  places.forEach((p, i) => {
    assert.ok(p.x + p.w <= SIGN_SHEET.plain.x && p.y + p.h <= SIGN_SHEET.height, `sign ${i}`);
    places.slice(i + 1).forEach((q) => assert.ok(p.y + p.h <= q.y || q.y + q.h <= p.y || p.x + p.w <= q.x || q.x + q.w <= p.x));
  });
});

test('C-140: a wheel turns once for each length of its own rim', () => {
  for (const kind of Object.values(CART_KINDS)) {
    const wheels = [{ rotation: { x: 0 } }, { rotation: { x: 0 } }];
    rollCart({ kind, wheels }, 2 * Math.PI * kind.wheel.radius);
    for (const w of wheels) assert.ok(Math.abs(w.rotation.x - 2 * Math.PI) < 1e-9);
  }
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
