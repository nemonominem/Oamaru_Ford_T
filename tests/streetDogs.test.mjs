// The town's dogs (src/sim/streetDogs.ts, animalFigures.ts): where they may walk, and that the drawn ones share one skeleton,
// keep their paws where they land and cost no texture of their own.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';

const { DOG_MOVES_ABOVE_MPS, DOG_SPOTS, RIDING_HEAD_TURN, ridingLook, strollStop, strollPace } = await import('../src/sim/streetDogs.ts');
const { createAnimalFigures } = await import('../src/sim/animalFigures.ts');
const { createSharedSkeleton } = await import('../src/sim/sharedSkeleton.ts');
const { GREEN, TEMPERS, keepApart } = await import('../src/sim/dogPlay.ts');
const { PAIRS } = await import('../src/sim/roster.ts');
const { walkAt } = await import('../src/sim/pairWalk.ts');
const T = await import('../src/sim/terrain.ts');

const strollers = DOG_SPOTS.filter((d) => d.stroll);
/** One row for each model with corner colours, and the farm dogs, who have a picture. */
const drawn = strollers;
const farm = DOG_SPOTS.filter((d) => !d.stroll);

test('a dog that ambles about keeps to its own open patch, off the road, clear of walls and of the other dogs', () => {
  for (const d of strollers) {
    const s = d.stroll;
    assert.ok(d.x >= s.minX && d.x <= s.maxX && d.z >= s.minZ && d.z <= s.maxZ, `${d.id} does not start in its patch`);
    for (let x = s.minX; x <= s.maxX; x += 0.25) for (const z of [s.minZ, (s.minZ + s.maxZ) / 2, s.maxZ]) {
      const hit = T.WORLD_COLLIDERS.find((c) => x > c.minX - d.radius && x < c.maxX + d.radius && z > c.minZ - d.radius && z < c.maxZ + d.radius);
      assert.ok(!hit, `${d.id} at ${x}, ${z} is in ${hit?.label}`);
      for (const r of T.ROAD_RIBBON_SPECS) assert.ok(x < r.xMin || x > r.xMax || z < r.zMin - d.radius || z > r.zMax + d.radius, `${d.id} at ${x}, ${z} is on ${r.id}`);
    }
    for (const o of DOG_SPOTS) if (o !== d) {
      const p = o.stroll ?? { minX: o.x, maxX: o.x, minZ: o.z, maxZ: o.z };
      const gap = Math.max(p.minX - s.maxX, s.minX - p.maxX, p.minZ - s.maxZ, s.minZ - p.maxZ);
      assert.ok(gap >= d.radius + o.radius, `${d.id} can walk into ${o.id}`);
    }
  }
});

test('its next place is always inside the patch, the same on every run, and somewhere else than the last', () => {
  for (const d of strollers) for (let n = 1; n < 200; n++) {
    const times = TEMPERS[d.temper].restTimes;
    const a = strollStop(d, n);
    const b = strollStop(d, n - 1);
    assert.ok(a.x >= d.stroll.minX && a.x <= d.stroll.maxX && a.z >= d.stroll.minZ && a.z <= d.stroll.maxZ);
    assert.ok(a.restSec >= 2 * times && a.restSec <= 9 * times);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.5, `${d.id} stop ${n} is where it stood`);
  }
  assert.equal(strollPace(0), 1);
  for (const d of strollers) assert.ok(d.stroll.speedMps * strollPace(Math.PI) > 1.3 * DOG_MOVES_ABOVE_MPS, `${d.id} would stand for good with its back to its way`);
});

const load = async (id) => {
  const gltf = await loadGlb(`public/models/${id}.glb`);
  return { scene: gltf.scene, animations: gltf.animations };
};
const p = () => new THREE.Group();
const buildStandIn = () => ({ group: p(), headPivot: p(), tailPivot: p(), legPivots: [p(), p(), p(), p()], kneePivots: [p(), p(), p(), p()] });

test('all drawn dogs hang on one skeleton and share one plain material; planted paws stay put', async () => {
  for (const d of drawn) assert.ok(existsSync(new URL(`../public/models/${d.look.model}.glb`, import.meta.url)), d.look.model);
  const shared = createSharedSkeleton();
  const skins = [];
  const figures = createAnimalFigures({ shared, skins, load });
  const dogs = drawn.map((d) => figures.add(d.look, buildStandIn()));
  for (let i = 0; i < 400 && figures.report().some((r) => !r.skinned); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(figures.report().every((r) => r.skinned), 'every model is on');
  assert.equal(skins.length, drawn.length);
  assert.equal(new Set(skins.map((s) => s.mesh.skeleton)).size, 1);
  assert.equal(new Set(skins.map((s) => s.mesh.material)).size, 1);
  assert.equal(skins[0].mesh.material.map, null);
  assert.ok(shared.skeleton.bones.length > 20 * drawn.length);

  const camera = new THREE.PerspectiveCamera();
  const v = new THREE.Vector3();
  dogs.forEach((dog, n) => {
    const { mesh } = skins[n];
    const pos = mesh.geometry.attributes.position;
    const paws = [];
    for (let i = 0; i < pos.count; i += 3) if (pos.getY(i) < 0.02) paws.push(i);
    let last = null;
    let worst = 0;
    const step = 0.01;
    for (let k = 0; k < 160; k++) {
      dog.group.position.z += step;
      dog.move(step / drawn[n].stroll.speedMps, step);
      camera.position.copy(dog.group.position);
      figures.drawFrame(camera);
      dog.group.updateMatrixWorld(true);
      const now = paws.map((i) => mesh.localToWorld(mesh.applyBoneTransform(i, v.fromBufferAttribute(pos, i))).clone());
      // After the cross-fade out of standing, some paw is always on the ground and still while the body moves on.
      if (last && k > 60) worst = Math.max(worst, Math.min(...now.map((q, i) => (q.y < 0.03 ? Math.abs(q.z - last[i].z) : Infinity))));
      last = now;
    }
    assert.ok(worst < step * 0.25, `${drawn[n].id}: the stillest paw slides ${(worst * 1000).toFixed(1)} mm while the body goes ${step * 1000} mm`);
  });
  figures.dispose();
  shared.dispose();
});

test('a dog sits on its haunches: paws and haunches on the ground, no higher or longer than a seat takes', async () => {
  for (const d of drawn) {
    const { scene, animations } = await load(d.look.model);
    const clip = animations.find((a) => a.name === 'sitUp');
    assert.ok(clip, `${d.id} cannot sit`);
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(clip).play();
    mixer.update(0);
    scene.updateMatrixWorld(true);
    let mesh;
    scene.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
    mesh.skeleton.update();
    const box = new THREE.Box3();
    const base = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.localToWorld(mesh.applyBoneTransform(i, v.fromBufferAttribute(mesh.geometry.attributes.position, i)));
      box.expandByPoint(v);
      if (v.y < 0.03) base.expandByPoint(v);
    }
    assert.ok(box.min.y > -0.025 && box.min.y < 0.01, `${d.id}: lowest skin at ${box.min.y}`);
    assert.ok(Math.abs(base.min.z + base.max.z) / 2 < 0.03, `${d.id} does not sit over its origin`);
    assert.ok(base.max.z - base.min.z > 0.55 * (box.max.z - box.min.z), `${d.id} stands on its paws alone`);
    assert.ok(box.max.y < 0.7 && box.max.z - box.min.z < 0.7, `${d.id} is ${box.max.y} m high and ${box.max.z - box.min.z} m long`);
  }
  for (let t = 0; t < 120; t += 0.1) assert.ok(Math.abs(ridingLook(t, 3).headYaw) <= RIDING_HEAD_TURN);
});

test('the farm dogs share one model, dyed by coat; each has shade under it on the ground and none on a seat', async () => {
  assert.ok(farm.length >= 6 && farm.every((d) => d.look.model === 'dog-farm'));
  for (const d of farm) assert.equal(d.look.rest, d.canChase ? 'idle' : 'sitUp', `${d.id}: a watchdog sits, a chaser stands ready`);
  const shared = createSharedSkeleton();
  const skins = [];
  const shades = [];
  const shade = (parent) => {
    shades.push(p());
    parent.add(shades.at(-1));
    return shades.at(-1);
  };
  const figures = createAnimalFigures({ shared, skins, load, shade });
  const dogs = farm.map((d) => figures.add(d.look, buildStandIn()));
  for (let i = 0; i < 400 && figures.report().some((r) => !r.skinned); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(new Set(skins.map((s) => s.mesh.material)).size, new Set(farm.map((d) => d.look.coat)).size);
  assert.equal(shades.length, farm.length);
  for (const { scale, position } of shades) assert.ok(scale.x > 0.3 && scale.x < 0.6 && scale.z > 0.7 && scale.z < 1 && position.y > 0 && position.y < 0.03, `shade ${scale.x} x ${scale.z}`);
  dogs[0].sit(true);
  assert.equal(shades[0].visible, false);
  dogs[0].sit(false);
  assert.equal(shades[0].visible, true);
  figures.dispose();
  shared.dispose();
});

test('in the traffic they walk, stop and walk again inside their patches, and stand to bark at a car', async () => {
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' || k === 'createImageData' ? () => ({ data: new Uint8ClampedArray(64 * 64 * 4) }) : () => {}), set: () => true });
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: { createElement: (tag) => (tag === 'canvas' ? { width: 64, height: 64, getContext: () => ctx } : {}) } });
  const { buildOamaruTraffic } = await import('../src/sim/oamaruTraffic.ts');
  const traffic = buildOamaruTraffic();
  const five = () => traffic.getDogReport().filter((d) => d.id !== 'dog-farm');
  const run = (sec, car, each) => {
    for (let i = 0; i < sec * 60; i++) {
      traffic.beginFrame();
      traffic.update(1 / 60, i / 60, 2, false, { z: 60, x: 0, yaw: 0, speedMps: 0, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: false, surface: 'macadam', trialMode: 'pre-race', nightFactor: 0, lapCount: 0, ...car });
      each(five());
    }
  };
  try {
    const seen = strollers.map(() => ({ last: null, walked: 0, stood: 0, setsOff: 0, moving: false }));
    run(90, {}, (dogs) => dogs.forEach((d, i) => {
      const s = seen[i];
      const p = strollers[i].stroll;
      assert.ok(d.x > p.minX - 0.3 && d.x < p.maxX + 0.3 && d.z > p.minZ - 0.2 && d.z < p.maxZ + 0.2, `${d.id} left its patch: ${d.x.toFixed(2)}, ${d.z.toFixed(2)}`);
      const step = s.last ? Math.hypot(d.x - s.last.x, d.z - s.last.z) : 0;
      assert.ok(step * 60 <= p.speedMps * 1.02, `${d.id} goes ${(step * 60).toFixed(2)} m/s`);
      const moving = step * 60 > DOG_MOVES_ABOVE_MPS;
      if (moving && !s.moving) s.setsOff += 1;
      s.moving = moving;
      s.walked += step;
      s.stood += moving ? 0 : 1 / 60;
      s.last = { x: d.x, z: d.z };
    }));
    seen.forEach((s, i) => assert.ok(s.setsOff >= 4 && s.walked > (strollers[i].temper === 'old' ? 6 : 12) && s.stood > 15 * Math.min(1, TEMPERS[strollers[i].temper].restTimes), `${strollers[i].id}: set off ${s.setsOff} times, walked ${s.walked.toFixed(0)} m, stood ${s.stood.toFixed(0)} s`));
    // A car going by: once they have seen it they stand.
    const car = { x: -49, z: 196, speedMps: 5 };
    run(2, car, () => {});
    const before = five();
    run(2, car, () => {});
    five().forEach((d, i) => assert.ok(Math.hypot(d.x - before[i].x, d.z - before[i].z) < 0.05, `${d.id} walks on past a car`));
    // Into the car and out again: one dog, off the street while it rides, back at its spot after.
    const spot = strollers[0];
    const inStreet = (o) => o.actorType === 'dog' && o.radius > 0;
    const solid = traffic.getObstacles().filter(inStreet).length;
    const seat = new THREE.Group();
    seat.position.set(500, 1, 500);
    assert.equal(traffic.rideDog('nobody', seat), false);
    assert.equal(traffic.rideDog('criterion', seat), false, 'a farm dog stays at its yard');
    assert.equal(traffic.rideDog(spot.id, seat), true);
    run(3, { x: spot.x, z: 196, speedMps: 5 }, () => {});
    assert.equal(seat.children.length, 1);
    assert.deepEqual(seat.children[0].position.toArray(), [0, 0, 0]);
    assert.equal(traffic.dogPlace(spot.id), null);
    assert.equal(traffic.getObstacles().filter(inStreet).length, solid - 1);
    assert.equal(five().find((d) => d.id === spot.look.model).x, 500);
    const bench = new THREE.Group(); // somebody sits down in front: the dog moves to the other seat
    assert.equal(traffic.rideDog(spot.id, bench), true);
    assert.deepEqual([seat.children.length, bench.children.length], [0, 1]);
    traffic.rideDog(spot.id, null);
    assert.equal(bench.children.length, 0);
    assert.equal(seat.children.length, 0);
    assert.deepEqual(traffic.dogPlace(spot.id), { x: spot.x, z: spot.z, busy: false });
    assert.equal(traffic.getObstacles().filter(inStreet).length, solid);
    let gone = 0;
    run(30, {}, () => { const p = traffic.dogPlace(spot.id); gone = Math.max(gone, Math.hypot(p.x - spot.x, p.z - spot.z)); });
    assert.ok(gone > 0.5, `${spot.id} does not stroll again`);
    // The car stands at the green: somebody in it throws the ball (dogPlay.ts). Three run after it, on the green and no faster than they
    // can; Satchi stays in her own patch. In the Race nobody plays.
    const best = Object.fromEntries(strollers.map((d) => [d.id, 0]));
    let last = null;
    let crossed = 0;
    const throwsBefore = traffic.getBallReport().throws;
    assert.equal(throwsBefore, 0, 'a ball was thrown with nobody there');
    const atGreen = { x: -48, z: 200.5, yaw: -Math.PI / 2 };
    run(45, atGreen, (dogs) => {
      dogs.forEach((d, i) => {
        const { id, runMps, radius, stroll } = strollers[i];
        assert.ok(d.x > GREEN.minX - 1 && d.x < GREEN.maxX + 1 && d.z > 202.5 && d.z < GREEN.maxZ + 1, `${id} is at ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`);
        if (id === 'satchi') assert.ok(d.z > stroll.minZ - 0.9, 'Satchi plays after all');
        if (last) best[id] = Math.max(best[id], Math.min(runMps + 1, Math.hypot(d.x - last[i].x, d.z - last[i].z) * 60));
        const { yaw } = five()[i];
        dogs.forEach((o, k) => {
          const push = k === i ? null : keepApart({ ...d, yaw, radius }, { ...o, radius: strollers[k].radius });
          if (push) crossed = Math.max(crossed, 2 * Math.hypot(push.x, push.z));
        });
      });
      last = dogs.map(({ x, z }) => ({ x, z }));
      // No ride is offered over a round; between two it is.
      const { phase } = traffic.getBallReport();
      if (throwsBefore < traffic.getBallReport().throws) for (const d of strollers) assert.equal(traffic.dogPlace(d.id).busy, phase !== 'held', `${d.id}, ball ${phase}`);
    });
    assert.ok(traffic.getBallReport().throws >= 3, `${traffic.getBallReport().throws} throws in 45 s`);
    assert.ok(crossed < 0.12, `two dogs are ${(crossed * 100).toFixed(0)} cm into each other`);
    for (const d of strollers) if (TEMPERS[d.temper].fetches) assert.ok(best[d.id] > 0.8 * d.runMps, `${d.id} ran ${best[d.id].toFixed(1)} m/s`);
    // Out along the road with the two on foot (roster.ts): the big ones go along, on the grass.
    const { walk } = PAIRS[0];
    let t = 0;
    run(40, {}, () => {
      t += 1 / 60;
      const two = walkAt(walk, t, 0);
      traffic.pairOnFoot({ ...two, watching: false }, false);
      for (const id of ['bibi', 'teddy']) {
        const at = traffic.dogPlace(id);
        assert.ok(t < 25 || (at.z > 203.9 && Math.hypot(at.x - two.x, at.z - two.z) < 6), `${id} at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}, the two at ${two.x.toFixed(1)}, after ${t.toFixed(0)} s`);
      }
    });
    const threw = traffic.getBallReport().throws;
    traffic.pairOnFoot(null, false);
    run(12, atGreen, () => {});
    assert.equal(traffic.getBallReport().throws, threw, 'somebody else threw their ball');
    traffic.pairOnFoot(null, true);
    run(12, { ...atGreen, trialMode: 'race' }, () => {});
    assert.equal(traffic.getBallReport().throws, threw, 'they play in the Race');
  } finally {
    traffic.dispose();
    if (prev) Object.defineProperty(globalThis, 'document', prev);
    else delete globalThis.document;
  }
});
