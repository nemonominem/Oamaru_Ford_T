// U-062: the cart horses on the shipped model. The gait, the bones and the harness are measured, not looked at.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';

const { createHorseStable, legWeights } = await import('../src/sim/harnessedHorse.ts');
const { HARNESS_JOINTS } = await import('../src/sim/horseHarness.ts');
const { CART_JOINT } = await import('../src/sim/cartKinds.ts');
const { HORSEBACK_CONTROLS } = await import('../src/sim/ridingTack.ts');
const { DRAW_RULES } = await import('../src/sim/render/drawBudget.ts');

const load = async () => {
  const gltf = await loadGlb('public/models/horse-draught-1914.glb');
  return { scene: gltf.scene, animations: gltf.animations };
};
const pool = {
  buildHorse: () => {
    const p = () => new THREE.Group();
    return { group: p(), headPivot: p(), tailPivot: p(), legPivots: [p(), p(), p(), p()], kneePivots: [p(), p(), p(), p()] };
  },
};
const COAT = 0x804728;

/** One horse in a cart, its camera beside it. */
async function yard() {
  const stable = createHorseStable(pool, { load });
  const horse = stable.add(COAT, 1);
  const cart = new THREE.Group();
  horse.group.position.z = 1.72;
  cart.add(horse.group);
  for (let i = 0; i < 200 && !stable.report()[0].skinned; i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(stable.report()[0].skinned, 'the model is on');
  const camera = new THREE.PerspectiveCamera();
  /** Drive for `secs`; `speed(t)` m/s, `turn` radians a metre. `each` sees every frame. */
  const drive = (secs, speed, turn = 0, each = () => {}, dt = 1 / 60) => {
    for (let t = 0; t < secs; t += dt) {
      const v = speed(t);
      cart.rotation.y += turn * v * dt;
      cart.position.x += Math.sin(cart.rotation.y) * v * dt;
      cart.position.z += Math.cos(cart.rotation.y) * v * dt;
      horse.move(dt, v);
      camera.position.copy(cart.position);
      stable.drawFrame(camera);
      each(t);
    }
  };
  const bone = (n) => horse.group.getObjectByName(n);
  return { stable, horse, cart, drive, bone };
}
const mesh = (y, name) => {
  let found;
  y.horse.group.traverse((o) => {
    if (o.isSkinnedMesh && (o.name === 'cart-harness') === (name === 'harness')) found = o;
  });
  return found;
};
const posed = (m, i) => m.localToWorld(m.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position, i)));

test('a planted hoof stays where it landed: cart speeds, turns, changes of pace, slow frames', async () => {
  const y = await yard();
  const runs = [
    ['walk', () => 1.15], ['milk cart', () => 2.45], ['baker', () => 2.7], ['grain dray', () => 3.1],
    ['turning', () => 2.7, 0.2],
    ['stop and go', (t) => Math.max(0, 1.6 + 1.6 * Math.sin(t * 0.9)), 0.05],
    ['8 frames a second', () => 2.7, 0, 1 / 8],
  ];
  for (const [name, speed, turn, dt] of runs) {
    y.stable.report();
    y.drive(12, speed, turn, undefined, dt);
    const r = y.stable.report()[0];
    assert.ok(r.slipM < 0.004, `${name}: a planted hoof moved ${(r.slipM * 1000).toFixed(1)} mm`);
  }
});

test('a horse shoved by a crash steps after it: hooves stay put until they lift, and the body does not sink into the street', async () => {
  for (const [name, speed, dx, dz, secs] of [['parked, to the side', 0, 1, 0, 0.4], ['parked, forward', 0, 0, 1.4, 0.5], ['trotting, to the side', 2.7, 1, 0, 0.4]]) {
    const y = await yard();
    y.drive(2, () => speed);
    y.stable.report();
    let low = Infinity;
    const shove = (t) => {
      const k = t < secs ? 1 / 60 / secs : 0;
      y.cart.position.x += dx * k;
      y.cart.position.z += dz * k;
      low = Math.min(low, y.bone('chest').getWorldPosition(new THREE.Vector3()).y);
    };
    const high = y.bone('chest').getWorldPosition(new THREE.Vector3()).y;
    y.drive(3, () => speed, 0, shove);
    // drawFrame ran before each push, so a last frame without one is measured.
    const r = y.stable.report()[0];
    assert.ok(high - low < 0.13, `${name}: the body dropped ${((high - low) * 1000).toFixed(0)} mm`);
    assert.ok(r.slipM < 0.004, `${name}: a planted hoof moved ${(r.slipM * 1000).toFixed(1)} mm`);
    if (!speed) assert.equal(r.plantedHooves, 4, `${name}: stands again after 3 s`);
  }
});

test('it walks slowly, trots at cart speed, and stands square and still when stopped', async () => {
  const y = await yard();
  y.drive(5, () => 1.2);
  assert.equal(y.stable.report()[0].trot, 0, 'walks at 1.2 m/s');
  y.drive(5, () => 2.45);
  assert.equal(y.stable.report()[0].trot, 1, 'trots at 2.45 m/s');
  // Steps a second at the fastest cart: a trot of under 1.8 strides, where the walk clip needed 2.6.
  let lifts = 0;
  let was = 0;
  y.drive(4, () => 3.1, 0, () => {
    const up = y.bone('front_L_pastern').getWorldPosition(new THREE.Vector3()).y > 0.33 ? 1 : 0;
    if (up && !was) lifts++;
    was = up;
  });
  assert.ok(lifts >= 5 && lifts <= 8, `${lifts} strides in 4 s at 3.1 m/s`);
  y.drive(6, () => 0);
  assert.equal(y.stable.report()[0].plantedHooves, 4, 'all four hooves down');
  const before = ['front_L_pastern', 'front_R_pastern', 'hind_L_pastern', 'hind_R_pastern'].map((n) => y.bone(n).getWorldPosition(new THREE.Vector3()));
  y.drive(3, () => 0);
  ['front_L_pastern', 'front_R_pastern', 'hind_L_pastern', 'hind_R_pastern'].forEach((n, i) => {
    assert.ok(y.bone(n).getWorldPosition(new THREE.Vector3()).distanceTo(before[i]) < 0.02, `${n} stays`);
  });
  const gap = Math.abs(before[0].z - before[1].z) + Math.abs(before[2].z - before[3].z);
  assert.ok(gap < 0.15, `square: ${gap.toFixed(2)} m between the hooves of the pairs`);
});

test('knees, hocks and fetlocks bend; no joint jumps; the body does not bounce', async () => {
  const y = await yard();
  y.drive(4, () => 2.7);
  const joints = ['front_L_cannon', 'hind_L_cannon', 'front_L_pastern', 'hind_L_pastern', 'hind_L_lower', 'front_L_lower'];
  const last = {};
  const range = {};
  const first = {};
  let lo = Infinity;
  let hi = -Infinity;
  y.drive(4, () => 2.7, 0, () => {
    for (const n of joints) {
      const q = y.bone(n).quaternion.clone();
      first[n] ??= q;
      range[n] = Math.max(range[n] ?? 0, first[n].angleTo(q));
      if (last[n]) assert.ok(last[n].angleTo(q) < 0.35, `${n} turns ${((last[n].angleTo(q) * 180) / Math.PI).toFixed(0)} degrees in one frame`);
      last[n] = q;
    }
    const back = y.bone('chest').getWorldPosition(new THREE.Vector3()).y;
    lo = Math.min(lo, back);
    hi = Math.max(hi, back);
  });
  const deg = (n) => (range[n] * 180) / Math.PI;
  assert.ok(deg('front_L_cannon') > 40, `knee ${deg('front_L_cannon').toFixed(0)}`);
  assert.ok(deg('hind_L_cannon') > 25, `hock ${deg('hind_L_cannon').toFixed(0)}`);
  assert.ok(deg('front_L_pastern') > 25 && deg('hind_L_pastern') > 20, `fetlocks ${deg('front_L_pastern').toFixed(0)}, ${deg('hind_L_pastern').toFixed(0)}`);
  assert.ok(hi - lo < 0.07, `back rises and falls ${((hi - lo) * 1000).toFixed(0)} mm`);
});

test('chains end on the shafts and reins in the hands, whatever the horse does', async () => {
  const y = await yard();
  y.horse.setReins([0.15, 1.6, -1.2], [-0.15, 1.6, -1.2]);
  const harness = mesh(y, 'harness');
  const names = harness.skeleton.bones.map((b) => b.name);
  const { skinIndex, skinWeight, position } = harness.geometry.attributes;
  const ends = { cart: [], hand_L: [], hand_R: [] };
  for (let i = 0; i < position.count; i++) {
    const n = names[skinIndex.getX(i)];
    if (n in ends && skinWeight.getX(i) > 0.999) ends[n].push(i);
  }
  assert.ok(ends.cart.length >= 6 * 4, `${ends.cart.length} chain ends on the shafts`);
  y.horse.startle(3);
  for (const [secs, v] of [[1, 0], [2.3, 2.7]]) {
    y.drive(secs, () => v);
    y.cart.updateMatrixWorld(true);
    for (const i of ends.cart) {
      const p = y.horse.group.worldToLocal(posed(harness, i));
      // On a 6 cm shaft, from the cart to its tip.
      assert.ok(Math.abs(Math.abs(p.x) - CART_JOINT.shaftX) < 0.06 && Math.abs(p.y - CART_JOINT.shaftY - CART_JOINT.shaftRise * (p.z + CART_JOINT.horseZ - CART_JOINT.shaftZ)) < 0.055 && p.z > -1.6 && p.z < CART_JOINT.shaftTipZ - CART_JOINT.horseZ, `chain end at ${p.toArray().map((c) => c.toFixed(3))}`);
    }
    for (const [n, x] of [['hand_L', 0.15], ['hand_R', -0.15]]) {
      assert.ok(ends[n].length > 0);
      for (const i of ends[n]) assert.ok(y.horse.group.worldToLocal(posed(harness, i)).distanceTo(new THREE.Vector3(x, 1.6, -1.2)) < 0.02);
    }
  }
  for (const j of Object.values(HARNESS_JOINTS)) if (j.bone === 'cart') assert.ok(j.at[0] > 0.39 && j.at[0] < 0.44);
});

test('harness lies on the horse: close to its skin and not buried in it, standing and trotting', async () => {
  const y = await yard();
  const [skin, harness] = [mesh(y, 'skin'), mesh(y, 'harness')];
  const names = harness.skeleton.bones.map((b) => b.name);
  const { skinIndex, position, color } = harness.geometry.attributes;
  const index = skin.geometry.index.array.subarray(0, skin.geometry.drawRange.count); // behind it lies the shape of the shadow
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0.31, 0.52, 0.795).normalize());
  const hit = new THREE.Vector3();
  const check = (label) => {
    y.cart.updateMatrixWorld(true);
    const pts = Array.from({ length: skin.geometry.attributes.position.count }, (_, i) => posed(skin, i));
    let far = 0;
    let buried = 0;
    let n = 0;
    for (let i = 0; i < position.count; i += 7) {
      if (['cart', 'hand_L', 'hand_R'].includes(names[skinIndex.getX(i)])) continue;
      const p = posed(harness, i);
      let near = Infinity;
      for (const q of pts) near = Math.min(near, q.distanceToSquared(p));
      n++;
      // The mesh's corners are up to 15 cm apart on the flank; chains, reins and the hames' horns stand clear.
      if (Math.sqrt(near) > 0.2) far++;
      ray.origin.copy(p);
      let crossed = 0;
      for (let t = 0; t < index.length; t += 3) if (ray.intersectTriangle(pts[index[t]], pts[index[t + 1]], pts[index[t + 2]], false, hit)) crossed++;
      if (crossed % 2) buried++;
    }
    assert.ok(n > 100);
    assert.ok(far / n < 0.12, `${label}: ${far} of ${n} harness points are far from the horse`);
    // The undersides of straps are laid a few millimetres into the skin on purpose; their tops are not.
    assert.ok(buried / n < 0.3, `${label}: ${buried} of ${n} harness points are inside the horse`);
  };
  check('standing');
  y.drive(2.3, () => 2.7);
  check('trotting');
  assert.ok(color.count === position.count);
});

test('only the leg moves the hoof, and every weight still adds up', async () => {
  const { scene } = await load();
  let m;
  scene.traverse((o) => o.isSkinnedMesh && (m = o));
  const names = m.skeleton.bones.map((b) => b.name);
  const w = legWeights(m.geometry, names);
  const { position, skinIndex } = m.geometry.attributes;
  let hoof = 0;
  for (let i = 0; i < position.count; i++) {
    let sum = 0;
    let trunk = 0;
    for (let k = 0; k < 4; k++) {
      sum += w.getComponent(i, k);
      if (['chest', 'hips'].includes(names[skinIndex.getComponent(i, k)])) trunk += w.getComponent(i, k);
    }
    assert.ok(Math.abs(sum - 1) < 1e-3, `vertex ${i}: ${sum}`);
    if (position.getY(i) < 0.3) {
      hoof++;
      assert.ok(trunk < 1e-6, `vertex ${i} at ${position.getY(i)} m follows the trunk by ${trunk}`);
    }
  }
  assert.ok(hoof > 100);
});

test('drawing cost: two draw calls, shapes for the distance, coats share one set of triangles', async () => {
  const y = await yard();
  y.stable.add(0x9b9a95, 2);
  const { skins } = y.stable;
  assert.equal(skins.length, 4, 'skin and harness of two horses');
  const tris = skins.slice(0, 2).map((s) => s.shapes.map((g) => g.drawRange.count / 3));
  const shadows = skins.slice(0, 2).map((s) => s.shapes.map((g) => (g.index.count - g.drawRange.count) / 3));
  console.log(`# horse ${tris[0].join(' / ')} triangles, harness ${tris[1].join(' / ')}, from 0 / ${DRAW_RULES.skinTiers.map((t) => t.fromM).join(' / ')} m`);
  for (const t of tris) for (let i = 1; i < t.length; i++) assert.ok(t[i] < t[i - 1], `cheaper with distance: ${t}`);
  const sum = tris[0].map((n, i) => n + tris[1][i]);
  const shadow = shadows[0][0] + shadows[1][0];
  assert.ok(shadows.every((s) => s.every((n) => n === s[0])), 'one shadow for every distance');
  // Drawn twice, once for the eye and once for the shadow: what a team costs in all.
  const cost = sum.map((n) => n + shadow);
  console.log(`# with its shadow (${shadow}): ${cost.join(' / ')}`);
  // The shape from 45 m on is finer since Thames Street is 40 m wide (C-200): the coarser one showed in the picture check.
  assert.ok(cost[0] < 14000 && cost[2] < 10100 && cost[3] < 9000 && cost[4] < 6000 && cost[5] < 5000, `horse and harness: ${cost.join(' / ')}`);
  assert.equal(skins[0].shapes[0].index, skins[2].shapes[0].index);
  assert.notEqual(skins[0].shapes[0].attributes.color, skins[2].shapes[0].attributes.color);
  assert.equal(skins[1].shapes[0].attributes.position, skins[3].shapes[0].attributes.position);
  // One bone texture for the stable: both horses on one skeleton, each on its own bones.
  assert.equal(skins[0].mesh.skeleton, skins[3].mesh.skeleton);
  assert.equal(skins[2].shapes[0].attributes.skinIndex.getX(0) - skins[0].shapes[0].attributes.skinIndex.getX(0), skins[0].mesh.skeleton.bones.length / 2);
  y.stable.dispose();
});

test('without the model the code-built horse stays and its legs still go by distance', () => {
  const built = pool.buildHorse();
  const stable = createHorseStable({ buildHorse: () => built }, { load: () => Promise.reject(new Error('no network')) });
  const horse = stable.add(COAT);
  horse.move(1 / 60, 0);
  assert.ok(Math.abs(built.legPivots[0].rotation.x) < 1e-9, 'stands still');
  for (let i = 0; i < 20; i++) horse.move(1 / 60, 2.7);
  assert.ok(Math.abs(built.legPivots[0].rotation.x) > 0.05, 'walks');
  stable.dispose();
});

test('C-097: the street hears a hoof when one lands, and nothing when the horse sets off', async () => {
  const { footfalls } = await import('../src/sim/streetSounds.ts');
const { HORSEBACK_CONTROLS } = await import('../src/sim/ridingTack.ts');
  const y = await yard();
  const strides = () => y.horse.gaitPhase() / (2 * Math.PI);
  let down = 4;
  const landed = [];
  const watch = () => {
    const now = y.stable.report()[0].plantedHooves;
    if (now > down) landed.push(((strides() % 1) + 1) % 1);
    down = now;
  };
  y.drive(4, () => 2.7);
  y.drive(6, () => 2.7, 0, watch);
  assert.ok(landed.length > 12, `${landed.length} landings in 6 s`);
  for (const at of landed) assert.ok(Math.min(Math.abs(at - 0.25), Math.abs(at - 0.75)) < 0.06, `a hoof lands at ${at.toFixed(2)} of the stride`);
  y.drive(4, () => 0);
  const stood = strides();
  y.drive(1 / 60, () => 2.7);
  assert.equal(footfalls(stood, strides(), 2.7).length, 0, 'no clatter as it leans into the collar');
});

test('C-176: every hoof is dark horn with a flat sole on the ground, and no coat dyes it or the white legs', async () => {
  const { recolourCoat } = await import('../src/sim/skinnedFigure.ts');
  for (const coat of [0x7a3b1e, 0x9a5630, 0x8d9094]) {
    const { scene } = await load();
    recolourCoat(scene, coat);
    let mesh;
    scene.traverse((o) => o.isSkinnedMesh && (mesh = o));
    const [pos, col] = [mesh.geometry.getAttribute('position'), mesh.geometry.getAttribute('color')];
    const soles = [[], [], [], []];
    let [pale, reddish] = [0, 0];
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const [r, g, b] = [col.getX(i), col.getY(i), col.getZ(i)];
      if (y < 0.002) {
        soles[(z > 0 ? 0 : 2) + (x > 0 ? 0 : 1)].push([x, z]);
        assert.ok(r < 0.12 && r < 2.2 * b, `horn of colour ${[r, g, b].map((v) => v.toFixed(2))}`);
      } else if (y > 0.13 && y < 0.3 && r > 0.35) {
        pale++;
        if (b < 0.5 * r) reddish++;
      }
    }
    for (const sole of soles) {
      const size = [0, 1].map((k) => Math.max(...sole.map((p) => p[k])) - Math.min(...sole.map((p) => p[k])));
      assert.ok(sole.length >= 16 && size[0] > 0.13 && size[1] > 0.15 && size[1] < 1.6 * size[0], `a sole of ${size.map((v) => v.toFixed(2))} m`);
    }
    assert.ok(pale > 60 && reddish < 0.05 * pale, `${reddish} of ${pale} pale points dyed`);
  }
});

test('C-172: the reins end in the rider\'s fists, whatever the back does, and the number stands on the cloth on both sides', async () => {
  const stable = createHorseStable(pool, { load, groundY: () => 0 });
  const horse = stable.add(COAT, 1, true);
  for (let i = 0; i < 200 && !stable.report()[0].skinned; i++) await new Promise((r) => setTimeout(r, 10));
  const camera = new THREE.PerspectiveCamera();
  let rocked = 0;
  for (let t = 0; t < 4; t += 1 / 60) {
    horse.group.position.z += 8 / 60;
    horse.move(1 / 60, 8);
    camera.position.copy(horse.group.position);
    stable.drawFrame(camera);
    horse.group.updateMatrixWorld(true);
    rocked = Math.max(rocked, Math.abs(horse.rock()));
    for (const s of [0, 1]) {
      const fist = horse.back.localToWorld(new THREE.Vector3(...HORSEBACK_CONTROLS.hand(s)));
      const rein = horse.group.getObjectByName(s ? 'hand_L' : 'hand_R').getWorldPosition(new THREE.Vector3());
      assert.ok(fist.distanceTo(rein) < 0.002, `rein ${fist.distanceTo(rein).toFixed(3)} m from the fist`);
    }
  }
  assert.ok(rocked > 0.03);
  let tack;
  horse.group.traverse((o) => o.name === 'riding-tack' && (tack = o));
  const [pos, col] = [tack.geometry.getAttribute('position'), tack.geometry.getAttribute('color')];
  const white = [[], []];
  for (let i = 0; i < pos.count; i++) if (col.getX(i) > 0.7 && col.getZ(i) > 0.5) white[pos.getX(i) > 0 ? 1 : 0].push([pos.getY(i), pos.getZ(i)]);
  assert.ok(white[0].length > 20 && white[0].length === white[1].length);
  // A seven leans on its foot: its lowest points lie towards the reader's left, which is ahead on the horse's left and behind on its right.
  const foot = (side) => {
    const middle = (Math.min(...side.map((p) => p[1])) + Math.max(...side.map((p) => p[1]))) / 2;
    return side.reduce((a, b) => (b[0] < a[0] ? b : a))[1] - middle;
  };
  assert.ok(foot(white[1]) > 0 && foot(white[0]) < 0, 'the figure is mirrored on one side');
  stable.dispose();
});

test('C-168: the race horse gallops: hooves planted, body rocking, one leap a stride, and it stands for the start', async () => {
  const stable = createHorseStable(pool, { load, groundY: () => 0 });
  const horse = stable.add(COAT, 1, true);
  for (let i = 0; i < 200 && !stable.report()[0].skinned; i++) await new Promise((r) => setTimeout(r, 10));
  const names = [];
  horse.group.traverse((o) => o.isSkinnedMesh && names.push(o.name));
  // H-108: he is ridden, so he wears bridle, saddle and a numbered cloth, and nothing of a cart horse's.
  assert.equal(names.length, 2, names.join());
  assert.ok(names.includes('riding-tack'));
  const camera = new THREE.PerspectiveCamera();
  const bone = (n) => horse.group.getObjectByName(n).getWorldPosition(new THREE.Vector3());
  const run = (secs, speed, each = () => {}) => {
    for (let t = 0; t < secs; t += 1 / 60) {
      horse.group.position.z += speed(t) / 60;
      horse.move(1 / 60, speed(t));
      camera.position.copy(horse.group.position);
      stable.drawFrame(camera);
      each(t);
    }
  };
  for (const speed of [6.5, 8, 11, 13.6]) {
    run(3, () => speed);
    stable.report();
    let [low, high, landings, was, aloft] = [Infinity, -Infinity, 0, 1, 0];
    const last = {};
    run(4, () => speed, () => {
      const y = bone('chest').y;
      [low, high] = [Math.min(low, y), Math.max(high, y)];
      const down = bone('front_L_pastern').y < 0.3 ? 1 : 0;
      if (down && !was) landings++;
      was = down;
      if (stable.report()[0].plantedHooves === 0) aloft++;
      for (const n of ['front_L_cannon', 'hind_L_cannon']) {
        const p = bone(n).sub(horse.group.position);
        if (last[n]) assert.ok(p.distanceTo(last[n]) < 0.25, `${n} jumps ${(p.distanceTo(last[n]) * 100).toFixed(0)} cm in a frame at ${speed} m/s`);
        last[n] = p;
      }
    });
    assert.ok(landings / 4 > 1.7 && landings / 4 < 3.2, `${landings / 4} strides a second at ${speed} m/s`);
    assert.ok(high - low > 0.05 && high - low < 0.3, `the body moves ${((high - low) * 100).toFixed(0)} cm at ${speed} m/s`);
    assert.ok(aloft > 4 * 60 * 0.08, `aloft ${aloft} of 240 frames at ${speed} m/s`);
  }
  let slip = 0;
  run(12, (t) => 7 + 6 * Math.sin(t * 0.8), () => (slip = Math.max(slip, stable.report()[0].slipM)));
  assert.ok(slip < 0.012, `a planted hoof moved ${(slip * 1000).toFixed(1)} mm`);
  run(4, () => 0);
  assert.equal(stable.report()[0].plantedHooves, 4);
});

test('C-168: a cart horse never gallops, whatever its cart does', async () => {
  const y = await yard();
  y.drive(4, () => 9);
  const chest = y.bone('chest').getWorldPosition(new THREE.Vector3()).y;
  assert.ok(chest > 0.8 && y.stable.report()[0].trot === 1);
});
