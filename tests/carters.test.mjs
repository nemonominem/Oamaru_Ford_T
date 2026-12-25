// U-068: the men who drive the carts: seated on the seat, soles on the footboard, reins in the fists, and no two alike.
// Plain numbers through the real joints and the real skin weights; the last test runs the traffic itself.
import { withTraffic } from './trafficHarness.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BONE, BONE_COUNT, BONE_PARENT, BUILDS } from '../src/sim/people/builds.ts';
import { CARTERS, dressOf, placeOn } from '../src/sim/people/carters.ts';
import { HOLDS } from '../src/sim/people/driving.ts';
import { FIST_M } from '../src/sim/people/seatedLimbs.ts';
import { buildFigure } from '../src/sim/people/figure.ts';
import { reach, turned } from '../src/sim/people/limbs.ts';
import { PersonMotion, POSE, POSE_LENGTH } from '../src/sim/people/motion.ts';
import { cartShape } from '../src/sim/cartGeometry.ts';
import { CART_JOINT, CART_KINDS } from '../src/sim/cartKinds.ts';

const mul = (A, B) => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0);
  return o;
};
/** A bone's own turning, in the order streetPerson.ts uses. */
const turn = (x, y, z, at) => {
  const [a, b, c] = turned(x, y, z);
  return [a[0], b[0], c[0], at[0], a[1], b[1], c[1], at[1], a[2], b[2], c[2], at[2]];
};
function bones(j, p) {
  const angles = { [BONE.body]: [0, 0, p[POSE.bodyRoll]], [BONE.pelvis]: [p[POSE.pelvisPitch], p[POSE.pelvisYaw], p[POSE.pelvisRoll]], [BONE.chest]: [p[POSE.chestPitch], p[POSE.chestYaw], p[POSE.chestRoll]], [BONE.head]: [p[POSE.headPitch], p[POSE.headYaw], p[POSE.headRoll]] };
  for (const s of [0, 1]) {
    const [a, l] = [POSE.arm[s], POSE.leg[s]];
    angles[BONE.arm[s]] = [p[a], p[a + 1], p[a + 2]];
    angles[BONE.elbow[s]] = [p[a + 3], 0, 0];
    angles[BONE.hand[s]] = [p[a + 4], 0, 0];
    angles[BONE.leg[s]] = [p[l], p[l + 5], p[l + 1]];
    angles[BONE.knee[s]] = [p[l + 2], 0, 0];
    angles[BONE.ankle[s]] = [p[l + 3], p[l + 4], 0];
  }
  const W = [];
  for (let i = 0; i < BONE_COUNT; i++) {
    const q = BONE_PARENT[i];
    const at = [0, 1, 2].map((k) => j.rest[i * 3 + k] - (q < 0 ? -p[POSE.bodyX + k] : j.rest[q * 3 + k]));
    const M = turn(...angles[i], at);
    W[i] = q < 0 ? M : mul(W[q], M);
  }
  return W;
}
const point = (M, v) => [0, 1, 2].map((r) => M[r * 4] * v[0] + M[r * 4 + 1] * v[1] + M[r * 4 + 2] * v[2] + M[r * 4 + 3]);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** One carter on his cart, `sec` seconds into a drive: `at(t)` gives speed and whether the horse shies. */
function drive(id, sec, at, each) {
  const c = CARTERS[id];
  const m = new PersonMotion(c.dress.build, c.manner, 'nothing', c.seed);
  const reins = m.takeReins(placeOn(CART_KINDS[id]), c.hold);
  for (let i = 0; i <= sec * 60; i++) {
    const { speed = 2.6, alarmed = false, lookYaw } = at(i / 60);
    m.step({ action: 'drive', dt: 1 / 60, elapsed: i / 60, movedM: speed / 60, speedMps: speed, alarmed, lookYaw });
    each?.(m, reins, i / 60);
  }
  return { m, reins };
}
/** The skin in the cart's frame: points with the bone that holds each most. */
function skin(id, m, sits) {
  const f = buildFigure(dressOf(CARTERS[id]), 0.0055, 0.004, sits);
  const W = bones(m.joints, m.pose);
  const at = CART_KINDS[id].driver.at;
  const out = [];
  for (let i = 0; i < f.positions.length / 3; i++) {
    const p = [...at];
    let most = 0;
    for (let q = 0; q < 4; q++) {
      const w = f.skinWeights[i * 4 + q];
      const b = f.skinIndices[i * 4 + q];
      if (w > f.skinWeights[i * 4 + most]) most = q;
      if (w) point(W[b], [0, 1, 2].map((k) => f.positions[i * 3 + k] - m.joints.rest[b * 3 + k])).forEach((v, k) => (p[k] += w * v));
    }
    out.push({ p, bone: f.skinIndices[i * 4 + most] });
  }
  // The middles of the triangles too: a cloth has few corners.
  const middles = [];
  for (let i = 0; i < f.indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((q) => out[f.indices[i + q]]);
    middles.push({ p: [0, 1, 2].map((q) => (a.p[q] + b.p[q] + c.p[q]) / 3), bone: a.bone });
  }
  return { points: out, middles, triangles: f.indices.length / 3 };
}
const IDS = Object.keys(CART_KINDS);
/** Every corner drawn for a cart. */
const corners = (shape) => {
  const out = [];
  for (const l of [shape.painted, shape.metal]) for (let i = 0; i < l.position.length; i += 3) out.push(Array.from(l.position.slice(i, i + 3)));
  return out;
};
const road = (t) => ({ speed: t < 6 ? 2.7 : t < 7.5 ? 2.7 * (1 - (t - 6) / 1.5) : t < 11 ? 0 : 2.7, alarmed: t > 14 && t < 16, lookYaw: t > 3 && t < 5 ? -1.9 : undefined });

test('U-068 limbs: a limb of two bones ends where it is told to, bends the right way, and stretches towards what is too far', () => {
  for (const folds of [1, -1]) {
    for (let i = 0; i < 200; i++) {
      const to = [Math.sin(i * 1.7) * 0.3, -0.35 + 0.3 * Math.sin(i * 2.9), 0.2 + 0.3 * Math.sin(i * 0.7)];
      const r = reach(to, 0.31, 0.33, folds === 1 ? [0.4, -1, -0.45] : [0.2, 1, 0.6], folds);
      const upper = turn(...r.turns, [0, 0, 0]);
      const end = point(mul(upper, turn(-folds * r.bend, 0, 0, [0, -0.31, 0])), [0, -0.33, 0]);
      const far = Math.hypot(...to);
      const want = far > 0.6395 ? to.map((v) => (v / far) * 0.64 * 0.9995) : to;
      if (far > 0.03) assert.ok(apart(end, want) < 2e-3, `${to.map((v) => v.toFixed(2))}: off by ${apart(end, want)}`);
      assert.ok(r.bend >= 0 && r.bend < Math.PI);
    }
  }
});

for (const id of IDS) {
  const kind = CART_KINDS[id];
  const sits = kind.driver.pose === 'sits';

  test(`U-068 ${id}: the reins run to the middle of his fists, on the road, pulling up, standing and with a shying horse`, () => {
    const { reins: which } = HOLDS[CARTERS[id].hold];
    let worst = 0;
    drive(id, 18, road, (m, reins, t) => {
      if (t < 0.5) return;
      const W = bones(m.joints, m.pose);
      const k = m.build.height / 1.73;
      const fist = [0, 1].map((s) => point(W[BONE.hand[s]], [0, -FIST_M * k, 0]));
      reins.reinEnds.forEach((end, i) => (worst = Math.max(worst, apart(end, fist[which[i]]))));
    });
    assert.ok(worst < 0.02, `a rein ends ${(worst * 100).toFixed(1)} cm from the fist that holds it`);
  });

  test(`U-068 ${id}: his soles stay flat on what is under them`, () => {
    const [x, y, z] = kind.driver.at;
    const [boardY, boardZ] = sits ? kind.driver.soles : [y, z];
    const slope = placeOn(kind).slope;
    if (sits) {
      // The board that is drawn is the board he was told of.
      const drawn = corners(cartShape(kind)).filter(([px, py, pz]) => Math.abs(px - x) > 0.25 && Math.abs(px - x) < 0.6 && Math.abs(pz - boardZ) < 0.2 && Math.abs(py - boardY - Math.sin(slope) * (pz - boardZ)) < 0.012);
      assert.ok(drawn.some((p) => p[2] < boardZ) && drawn.some((p) => p[2] > boardZ), 'no footboard is drawn under his soles');
    }
    let slid = 0;
    let first = null;
    drive(id, 18, road, (m, _, t) => {
      if (t < 0.5) return;
      const W = bones(m.joints, m.pose);
      const now = [];
      for (const s of [0, 1]) for (const along of [-m.joints.heel, m.joints.ball]) {
        const p = point(W[BONE.ankle[s]], [0, -m.joints.ankleY, along]).map((v, k) => v + [x, y, z][k]);
        const board = boardY + Math.sin(slope) * (p[2] - boardZ);
        assert.ok(Math.abs(p[1] - board) < 0.012, `${along < 0 ? 'heel' : 'ball'} of foot ${s} is ${((p[1] - board) * 100).toFixed(1)} cm off the board at ${t.toFixed(1)} s`);
        now.push(p);
      }
      first ??= now;
      now.forEach((p, i) => (slid = Math.max(slid, apart(p, first[i]))));
    });
    assert.ok(slid < 0.012, `feet slide ${(slid * 100).toFixed(1)} cm`);
  });

  test(`U-068 ${id}: he ${sits ? 'sits on his seat, not over it or in it' : 'stands clear of the float\'s front'}, clear of load and horse`, () => {
    const { m } = drive(id, 4, () => ({}));
    const { points, triangles } = skin(id, m, sits);
    assert.ok(triangles < 3100, `${triangles} triangles`);
    const [x, y, z] = kind.driver.at;
    if (sits) {
      const under = Math.min(...points.filter(({ p, bone }) => (bone === BONE.pelvis || BONE.leg.includes(bone)) && Math.abs(p[2] - z) < 0.13).map(({ p }) => p[1]));
      assert.ok(under - y < 0.01 && under - y > -0.03, `hips and thighs ${((under - y) * 100).toFixed(1)} cm from the seat`);
      const foot = Math.max(...points.map(({ p }) => p[2]));
      assert.ok(foot < 0.72, `a toe reaches z ${foot.toFixed(2)}, the horse's tail hangs at 0.71`);
    }
    const back = Math.min(...points.filter(({ bone }) => bone === BONE.pelvis || bone === BONE.chest).map(({ p }) => p[2]));
    // What stands behind him at the height of his back.
    const shape = cartShape(kind);
    const load = corners(shape);
    const behind = load.filter(([lx, ly, lz]) => Math.abs(lx - x) < 0.17 && ly > y + 0.08 && ly < y + 0.6 && lz < z);
    const nearest = behind.length ? Math.max(...behind.map((p) => p[2])) : -9;
    assert.ok(back > nearest - 0.02, `his back at ${back.toFixed(2)} is in the load at ${nearest.toFixed(2)}`);
    if (!sits) {
      // Legs, apron and boots stay behind the front panel, hands above it.
      const front = load.filter(([lx, , lz]) => Math.abs(lx - x) < 0.3 && lz > z + 0.2);
      const panel = Math.min(...front.map((p) => p[2]));
      const rail = Math.max(...front.map((p) => p[1]));
      const knees = Math.max(...points.filter(({ p }) => p[1] < rail).map(({ p }) => p[2]));
      assert.ok(front.length > 0 && knees < panel, `legs reach z ${knees.toFixed(2)}, the front stands at ${panel.toFixed(2)}`);
    }
    // The fists are over the front of the cart, short of the horse.
    const W = bones(m.joints, m.pose);
    for (const s of [0, 1]) assert.ok(point(W[BONE.hand[s]], [0, -FIST_M, 0])[2] + z < CART_JOINT.bodyFrontZ + 0.1);
  });

  test(`U-068 ${id}: hands, forearms and the loose rein end lie over his lap, not in it`, () => {
    const at = [];
    drive(id, 18, road, (m, _, t) => {
      if (t < 1 || Math.round(t * 60) % 90) return;
      const { points, middles } = skin(id, m, sits);
      const legs = [...points, ...middles].filter(({ bone }) => BONE.leg.includes(bone) || BONE.knee.includes(bone));
      const over = (bones) => points.filter(({ bone }) => bones.includes(bone)).reduce((least, { p }) => {
        const under = legs.filter((l) => Math.hypot(l.p[0] - p[0], l.p[2] - p[2]) < 0.045);
        return under.length ? Math.min(least, p[1] - Math.max(...under.map((l) => l.p[1]))) : least;
      }, 9);
      at.push({ t, hands: over(BONE.hand), arms: over(BONE.elbow) });
    });
    for (const { t, hands, arms } of at) assert.ok(hands > -0.015 && arms > -0.015, `at ${t.toFixed(1)} s: hand or rein end ${(hands * 100).toFixed(1)} cm, forearm ${(arms * 100).toFixed(1)} cm over the lap`);
    const { hold } = CARTERS[id];
    const rolling = at.filter(({ t }) => t < 5);
    if (hold === 'onKnees') for (const { t, arms } of rolling) assert.ok(arms < 0.045, `at ${t} s his forearms hang ${(arms * 100).toFixed(1)} cm over his thighs`);
    if (hold === 'leftHand') for (const { t, hands } of rolling) assert.ok(hands < 0.03, `at ${t} s his free hand hangs ${(hands * 100).toFixed(1)} cm over his thigh`);
  });

  test(`U-068 ${id}: his arms are not each other's mirror image`, () => {
    const gap = [];
    drive(id, 12, () => ({}), (m, _, t) => {
      if (t < 1) return;
      const W = bones(m.joints, m.pose);
      const [r, l] = [0, 1].map((s) => point(W[BONE.hand[s]], [0, -FIST_M, 0]));
      gap.push(Math.hypot(r[1] - l[1], r[2] - l[2]));
    });
    const mean = gap.reduce((n, v) => n + v, 0) / gap.length;
    assert.ok(mean > 0.028, `one hand is ${(mean * 100).toFixed(1)} cm above and ahead of the other`);
  });

  test(`U-068 ${id}: rides the road, holds in a shying horse, and is quiet when the cart stands`, () => {
    const track = [];
    drive(id, 18, road, (m, reins, t) => track.push({ t, chest: m.pose[POSE.chestPitch], roll: m.pose[POSE.chestRoll], rein: reins.reinEnds[1][2] }));
    const over = (a, b, key) => { const v = track.filter((q) => q.t > a && q.t < b).map((q) => q[key]); return { low: Math.min(...v), high: Math.max(...v), mean: v.reduce((n, q) => n + q, 0) / v.length }; };
    const rolling = over(1, 6, 'roll');
    assert.ok(rolling.high - rolling.low > 0.03 && rolling.high - rolling.low < 0.12, `trunk rolls ${rolling.high - rolling.low} rad on the road`);
    const still = over(9, 11, 'roll');
    assert.ok(still.high - still.low < 0.01, `trunk rolls ${still.high - still.low} rad on a standing cart`);
    assert.ok(over(15, 16, 'rein').mean < over(12.5, 14, 'rein').mean - 0.05, 'hands come back when the horse shies');
    // Nothing jumps from one tick to the next.
    for (let i = 60; i < track.length; i++) assert.ok(Math.abs(track[i].rein - track[i - 1].rein) < 0.012, `rein jumps at ${track[i].t}`);
  });
}

test('U-068: no two carters look or move alike', () => {
  const rows = IDS.map((id) => CARTERS[id]);
  for (const key of ['hold', 'seed']) assert.equal(new Set(rows.map((r) => r[key])).size, rows.length, key);
  assert.equal(new Set(rows.map((r) => r.dress.build)).size, rows.length, 'four builds');
  assert.equal(new Set(rows.map((r) => [r.dress.top, r.dress.cloth, r.dress.hat, r.dress.apron].join())).size, rows.length);
  // Same road, same speed, same clock: the trunks must not go up and down together.
  const rolls = IDS.map((id) => { const v = []; drive(id, 30, () => ({}), (m, _, t) => t > 1 && v.push(m.pose[POSE.chestRoll])); return v; });
  for (let a = 0; a < rolls.length; a++) for (let b = a + 1; b < rolls.length; b++) {
    const mean = (v) => v.reduce((n, q) => n + q, 0) / v.length;
    const [ma, mb] = [mean(rolls[a]), mean(rolls[b])];
    let [ab, aa, bb] = [0, 0, 0];
    rolls[a].forEach((v, i) => { ab += (v - ma) * (rolls[b][i] - mb); aa += (v - ma) ** 2; bb += (rolls[b][i] - mb) ** 2; });
    assert.ok(Math.abs(ab / Math.sqrt(aa * bb)) < 0.6, `${IDS[a]} and ${IDS[b]} sway together`);
  }
});

test('U-068: every build can sit on every seat', () => {
  for (const build of Object.keys(BUILDS).filter((b) => b.startsWith('man'))) for (const id of IDS) for (const hold of Object.keys(HOLDS)) {
    const m = new PersonMotion(build, 'worker', 'nothing', 3);
    m.takeReins(placeOn(CART_KINDS[id]), hold);
    for (let i = 0; i < 60; i++) m.step({ action: 'drive', dt: 1 / 60, elapsed: i / 60, movedM: 0.04, speedMps: 2.4 });
    assert.equal(m.pose.length, POSE_LENGTH);
    assert.ok(m.pose.every(Number.isFinite), `${build} on ${id}`);
    const { soles, slope } = placeOn(CART_KINDS[id]);
    const W = bones(m.joints, m.pose);
    for (const s of [0, 1]) for (const along of [-m.joints.heel, m.joints.ball]) {
      const p = point(W[BONE.ankle[s]], [0, -m.joints.ankleY, along]);
      assert.ok(Math.abs(p[1] - soles[0] - Math.sin(slope) * (p[2] - soles[1])) < 0.015, `${build} on ${id}, ${hold}: a foot is off the board`);
    }
  }
});

test('U-068: a man set down elsewhere has forgotten his fright', () => {
  const handsNow = ({ m, reins }) => {
    m.step({ action: 'drive', dt: 1 / 60, elapsed: 16, movedM: 0.04, speedMps: 2.6 });
    return reins.reinEnds[1][2];
  };
  const calm = handsNow(drive('brewery', 3, () => ({})));
  assert.ok(handsNow(drive('brewery', 15.5, road)) < calm - 0.05, 'frightened, his hands are back');
  const moved = drive('brewery', 15.5, road);
  moved.reins.reset();
  const now = handsNow(moved);
  assert.ok(Math.abs(now - calm) < 0.04, `after the reset his hands are ${((now - calm) * 100).toFixed(1)} cm from a calm man's`);
});

test('U-068: the horse is led by the fist on its own side, wherever cart and horse stand', async () => {
  const THREE = await import('three');
  const { createCartWorkshop } = await import('../src/sim/cartBodies.ts');
  const { createStreetPeople } = await import('../src/sim/people/streetPerson.ts');
  const { putDriverOn } = await import('../src/sim/cartDriver.ts');
  await withTraffic(() => {
    const workshop = createCartWorkshop((x) => x);
    const people = createStreetPeople((x) => x);
    for (const id of IDS) {
      const root = new THREE.Group();
      const cart = workshop.build(id);
      const horse = { group: new THREE.Group(), setReins: (left, right) => (horse.reins = [right, left]) };
      horse.group.position.z = CART_JOINT.horseZ;
      root.add(cart.group, horse.group);
      root.position.set(40, 3, -7);
      root.rotation.y = 0.8;
      const driver = putDriverOn(cart, horse, people);
      for (let i = 0; i < 90; i++) driver.drive({ dt: 1 / 60, elapsed: i / 60, movedM: 0.04, speedMps: 2.4 }, 5);
      root.updateMatrixWorld(true);
      const k = BUILDS[CARTERS[id].dress.build].height / 1.73;
      const fist = [0, 1].map((s) => root.getObjectByName(`hand-${s}`).localToWorld(new THREE.Vector3(0, -FIST_M * k, 0)));
      HOLDS[CARTERS[id].hold].reins.forEach((hand, rein) => {
        const end = horse.group.localToWorld(new THREE.Vector3(...horse.reins[rein]));
        assert.ok(end.distanceTo(fist[hand]) < 0.02, `${id}: rein ${rein} ends ${(end.distanceTo(fist[hand]) * 100).toFixed(1)} cm from his fist`);
      });
    }
  });
});

test('U-068: in the traffic, each driven cart has its own man, drawn in one call', async () => {
  await withTraffic((traffic) => {
    for (let i = 1; i <= 300; i++) traffic.update(1 / 60, i / 60, 0, false);
    for (const id of IDS) {
      const men = [];
      traffic.group.traverse((o) => o.name === `carter-${id}` && men.push(o));
      assert.equal(men.length, 1, `one man drives the ${CART_KINDS[id].label}`);
      const meshes = [];
      men[0].traverse((o) => o.isMesh && meshes.push(o));
      assert.equal(meshes.length, 1, 'one draw call');
      assert.equal(meshes[0].geometry.getAttribute('skinIndex').count > 0, true);
    }
  });
});

test('C-164: everybody in the street, on foot or on a cart, hangs on one skeleton, each on their own bones', async () => {
  await withTraffic((traffic) => {
    const bodies = [];
    traffic.group.traverse((o) => o.isSkinnedMesh && o.material.name === 'street-people' && bodies.push(o));
    assert.ok(bodies.length > 100, `${bodies.length} people found`);
    const { skeleton } = bodies[0];
    assert.equal(skeleton.boneInverses.length, skeleton.bones.length);
    for (const body of bodies) {
      assert.equal(body.skeleton, skeleton, 'a skeleton of their own costs a texture each');
      const own = new Set();
      body.parent.traverse((o) => o.isBone && own.add(o));
      const joints = body.geometry.getAttribute('skinIndex');
      const weights = body.geometry.getAttribute('skinWeight');
      for (let i = 0; i < joints.count; i++) for (let k = 0; k < 4; k++) {
        if (weights.getComponent(i, k) > 0) assert.ok(own.has(skeleton.bones[joints.getComponent(i, k)]), `${body.parent.name}: a corner hangs on somebody else`);
      }
    }
  });
});
