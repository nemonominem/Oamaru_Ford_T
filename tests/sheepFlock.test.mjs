// C-145: the paddock sheep. Their places and looks, the ewe without her rosette, the lighter shapes, the gallop, and
// the drawn figure driven as the game drives it (the committed GLB loaded in Node).
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const { SHEEP_SPOTS, RACE_EWE_LOOK, sheepPose, SHEEP_GALLOP_FROM_MPS } = await import('../src/sim/sheepFlock.ts');
const { DRAW_RULES } = await import('../src/sim/render/drawBudget.ts');
const { createSheepFigures, gallopClip, prepareSheepModel, withoutRosette } = await import('../src/sim/sheepFigure.ts');
const { finish } = await import('../src/sim/render/slices.ts');
const { withTraffic } = await import('./trafficHarness.mjs');

const load = () =>
  new Promise((resolve, reject) => {
    const b = readFileSync(new URL('../public/models/passenger-sheep-1914.glb', import.meta.url));
    new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', (g) => resolve({ scene: g.scene, animations: g.animations }), reject);
  });
const skinOf = (scene) => {
  let mesh;
  scene.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  return mesh;
};
const blue = (geo) => {
  const c = geo.getAttribute('color');
  let n = 0;
  for (let i = 0; i < c.count; i++) if (c.getZ(i) > c.getX(i) * 1.1) n++;
  return n;
};

test('C-145: eleven sheep in their paddocks, no two alike', () => {
  assert.equal(SHEEP_SPOTS.length, 11);
  assert.equal(SHEEP_SPOTS.filter((s) => s.look.ram).length, 4);
  for (const s of SHEEP_SPOTS) assert.ok(s.x > s.minX && s.x < s.maxX && s.z > s.minZ && s.z < s.maxZ, `(${s.x}, ${s.z}) in its paddock`);
  const looks = [...SHEEP_SPOTS.map((s) => s.look), RACE_EWE_LOOK];
  for (let i = 0; i < looks.length; i++) {
    assert.ok(looks[i].scale >= 0.8 && looks[i].scale <= 1.15);
    for (let j = 0; j < i; j++) {
      const [a, b] = [looks[i], looks[j]];
      const apart = Math.abs(a.scale - b.scale) / 0.03 + Math.abs(a.girth - b.girth) / 0.04 + Math.abs(a.fleece[1] - b.fleece[1]) / 0.08
        + (a.ram !== b.ram ? 2 : 0) + (a.mirrored !== b.mirrored ? 1 : 0);
      assert.ok(apart >= 1.5, `sheep ${i} and ${j} are twins (${apart.toFixed(2)})`);
    }
  }
});

test('C-145: pose follows speed, then a rhythm of its own', () => {
  assert.equal(sheepPose(5.3, 0, 1, 'graze'), 'gallop');
  assert.equal(sheepPose(1.1, 0, 1, 'graze'), 'walk');
  assert.equal(sheepPose(1.5, 0, 1, 'walk'), 'walk');
  assert.equal(sheepPose(1.5, 0, 1, 'gallop'), 'gallop', 'no flicker on the line');
  assert.ok(SHEEP_GALLOP_FROM_MPS > 1.1, 'the walk home stays a walk');
  assert.equal(sheepPose(0, 1, 1, 'gallop'), 'idle', 'looks about after a fright');
  for (let t = 0; t < 60; t++) assert.equal(sheepPose(0, t, 11, 'idle', false), 'idle', 'the Race ewe does not graze the road');
  const grazing = [];
  for (let t = 60; t < 240; t += 1) grazing.push(SHEEP_SPOTS.filter((_, i) => sheepPose(0, t + i * 7, i, 'graze') === 'graze').length);
  const mean = grazing.reduce((a, b) => a + b) / grazing.length / 11;
  assert.ok(mean > 0.6 && mean < 0.88, `share grazing ${mean.toFixed(2)}`);
  assert.ok(new Set(grazing).size > 2, 'heads do not go up together');
});

test('C-145: the rosette goes, the ewe under it stays, Baa-bara keeps hers', async () => {
  const { scene } = await load();
  const source = skinOf(scene).geometry;
  assert.ok(blue(source) > 60, 'the model wears blue');
  const before = source.getAttribute('position').array.slice();
  const { geometry, patch } = withoutRosette(source);
  assert.equal(blue(geometry), 0);
  assert.ok(blue(source) > 60, "Baa-bara's own geometry is untouched");
  assert.deepEqual(source.getAttribute('position').array, before);
  const touched = new Set(patch);
  assert.ok(patch.length < 260, `${patch.length} vertices`);
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    if (!touched.has(i)) assert.equal(pos.getZ(i), before[i * 3 + 2]);
  }
  // The ribbon's tails hung clear of the chest, below the knot: they are drawn in to it.
  const wasBlue = (i) => source.getAttribute('color').getZ(i) > source.getAttribute('color').getX(i) * 1.1;
  const tails = patch.filter((i) => wasBlue(i) && before[i * 3 + 1] < 0.52);
  assert.ok(tails.length > 5, `${tails.length} vertices in the tails`);
  const moved = tails.reduce((sum, i) => sum + Math.hypot(pos.getX(i) - before[i * 3], pos.getY(i) - before[i * 3 + 1], pos.getZ(i) - before[i * 3 + 2]), 0) / tails.length;
  assert.ok(moved > 0.04, `the tails moved ${(moved * 100).toFixed(1)} cm on average`);
  // Nothing is left standing out: each vertex of the patch lies where its neighbours are.
  const near = new Map(patch.map((i) => [i, new Set()]));
  const index = geometry.index;
  for (let i = 0; i < index.count; i += 3) {
    const t = [0, 1, 2].map((k) => index.getX(i + k));
    for (const v of t) for (const n of t) if (n !== v) near.get(v)?.add(n);
  }
  for (const [v, ring] of near) {
    const mid = [0, 1, 2].map((c) => [...ring].reduce((sum, n) => sum + pos.getComponent(n, c), 0) / ring.size);
    const off = Math.hypot(...mid.map((m, c) => m - pos.getComponent(v, c)));
    assert.ok(off < 0.002, `vertex ${v} stands out by ${(off * 1000).toFixed(1)} mm`);
  }
});

test('C-145: each lighter shape is whole, much cheaper, and off by less than a pixel or two where it is used', async () => {
  const model = finish(prepareSheepModel(await load()));
  const pos = model.full.getAttribute('position');
  const counts = model.shapes.map((s) => s.index.count / 3);
  console.log(`# sheep triangles: full ${model.full.index.count / 3}, by distance ${counts.join(' / ')}`);
  const most = [3800, 1900, 1100, 700];
  counts.forEach((n, i) => assert.ok(n <= most[i] && n > 150, `tier ${i}: ${n} triangles`));
  // Pixels in a window 1,080 high at the 50 degree driving view.
  const pixelsPerRadian = 1080 / (2 * Math.tan((25 * Math.PI) / 180));
  model.shapes.forEach((shape, tier) => {
    assert.equal(shape.getAttribute('position'), pos, 'shares the vertices');
    const uses = new Map();
    const tris = [];
    for (let i = 0; i < shape.index.count; i += 3) {
      const t = [0, 1, 2].map((k) => shape.index.getX(i + k));
      for (let k = 0; k < 3; k++) {
        const key = [t[k], t[(k + 1) % 3]].sort((a, b) => a - b).join();
        uses.set(key, (uses.get(key) ?? 0) + 1);
      }
      tris.push(new THREE.Triangle(...t.map((v) => new THREE.Vector3().fromBufferAttribute(pos, v))));
    }
    assert.ok([...uses.values()].every((n) => n === 2), `tier ${tier}: no holes`);
    const v = new THREE.Vector3();
    const near = new THREE.Vector3();
    const off = [];
    for (let i = 0; i < pos.count; i += 7) {
      v.fromBufferAttribute(pos, i);
      off.push(Math.min(...tris.map((t) => t.closestPointToPoint(v, near).distanceTo(v))));
    }
    off.sort((a, b) => a - b);
    const p98 = off[Math.floor(off.length * 0.98)];
    const from = Math.max(6, DRAW_RULES.skinnedTiers[tier].fromM);
    console.log(`# tier ${tier}: 98% within ${(p98 * 1000).toFixed(1)} mm, ${((p98 / from) * pixelsPerRadian).toFixed(2)} px at ${from} m; worst ${(off.at(-1) * 1000).toFixed(0)} mm`);
    assert.ok((p98 / from) * pixelsPerRadian < 1.8);
  });
});

test('C-145: the gallop puts hooves on the ground and holds them there', async () => {
  const { scene } = await load();
  const clip = gallopClip(scene);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const legs = ['front_L', 'front_R', 'hind_L', 'hind_R'].map((l) => scene.getObjectByName(`${l}_pastern`));
  const at = (o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  scene.updateMatrixWorld(true);
  const rest = legs.map((l) => at(l).y);
  const samples = [];
  for (let t = 0; t < 1; t += 0.02) {
    mixer.setTime(t);
    scene.updateMatrixWorld(true);
    samples.push(legs.map((l, i) => ({ up: at(l).y - rest[i], z: at(l).z })));
  }
  const low = samples.map((s) => Math.min(...s.map((l) => l.up)));
  assert.ok(Math.min(...low) > -0.012, `a hoof sinks ${Math.min(...low).toFixed(3)} m`);
  assert.ok(low.filter((y) => y < 0.012).length > samples.length * 0.6, 'mostly on the ground');
  assert.ok(Math.max(...low) > 0.03, 'and off it once a stride');
  for (let i = 0; i < 4; i++) assert.ok(Math.max(...samples.map((s) => s[i].up)) > 0.05, 'every leg lifts');
  // The hoof that bears the weight travels back at the ground's speed, so it does not slide.
  const back = [];
  for (let k = 1; k < samples.length; k++) {
    for (let i = 0; i < 4; i++) {
      const v = (samples[k - 1][i].z - samples[k][i].z) / 0.02;
      if (samples[k][i].up < 0.012 && samples[k - 1][i].up < 0.012 && v > 0) back.push(v);
    }
  }
  const mean = back.reduce((a, b) => a + b, 0) / back.length;
  console.log(`# gallop: bearing hooves move back ${mean.toFixed(2)} m a stride (${back.length} samples)`);
  assert.ok(Math.abs(mean - 1.53) < 0.2, `${mean.toFixed(2)} m a stride`);
});

const standIn = () => {
  const g = () => new THREE.Group();
  const group = g();
  const rig = { group, headPivot: g(), tailPivot: g(), legPivots: [g(), g(), g(), g()], kneePivots: [g(), g(), g(), g()] };
  group.add(rig.headPivot, rig.tailPivot, ...rig.legPivots);
  return rig;
};
const modelled = async (figures) => {
  for (let i = 0; i < 1000 && !figures.report().every((r) => r.model); i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(figures.report().every((r) => r.model), 'the model took over');
};
const cameraAt = (z) => {
  const c = new THREE.PerspectiveCamera(50, 1.6, 0.1, 900);
  c.position.set(0, 1.5, z);
  c.lookAt(0, 0.5, 0);
  c.updateMatrixWorld(true);
  return c;
};

test('C-145: a figure is posed only on screen, gets lighter with distance and gallops by distance', async () => {
  const cloth = new THREE.MeshStandardMaterial();
  let dressed = 0;
  const figures = createSheepFigures(standIn, load);
  const ram = figures.add(SHEEP_SPOTS[0].look, 0);
  const ewe = figures.add(RACE_EWE_LOOK, 11, { clothMaterial: cloth, plateMaterial: cloth, dressStandIn: () => dressed++ });
  ewe.group.position.set(200, 0, 0);
  const near = cameraAt(8);
  figures.present(near, 1, false); // The stand-in, before the model has loaded.
  assert.equal(figures.report()[0].model, false);
  await modelled(figures);
  assert.equal(dressed, 1, 'the stand-in wears the sash');
  const bone = (f, name) => f.group.getObjectByName(name);
  const mesh = skinOf(ram.group);
  assert.equal(blue(mesh.geometry), 0);
  let horns = 0;
  bone(ram, 'head').traverse((o) => { if (o.isMesh) horns++; });
  assert.equal(horns, 1);
  assert.equal(bone(ewe, 'head').children.filter((o) => o.isMesh).length, 0);

  figures.present(near, 1, false);
  const still = bone(ewe, 'front_L_upper').quaternion.toArray();
  for (let i = 0; i < 30; i++) {
    ram.move(5.3 / 60, 1 / 60);
    ewe.move(5.3 / 60, 1 / 60);
    figures.present(near, 1, false);
  }
  const [r, e] = figures.report();
  assert.equal(r.pose, 'gallop');
  assert.ok(r.seen && !e.seen);
  assert.deepEqual(bone(ewe, 'front_L_upper').quaternion.toArray(), still, 'the ewe out of view is not posed');
  const pose = bone(ram, 'front_L_upper').quaternion.toArray();
  figures.present(near, 1, false); // A second camera in the same frame.
  assert.deepEqual(bone(ram, 'front_L_upper').quaternion.toArray().map((x) => x.toFixed(5)), pose.map((x) => x.toFixed(5)), 'two cameras, one step');

  // Out of view its skeleton keeps no texture on the graphics card.
  mesh.skeleton.computeBoneTexture();
  figures.present(near, 1, false);
  assert.ok(mesh.skeleton.boneTexture);
  const away = cameraAt(8);
  away.rotation.y += Math.PI;
  away.updateMatrixWorld(true);
  figures.present(away, 1, false);
  assert.ok(!figures.report()[0].seen);
  assert.equal(mesh.skeleton.boneTexture, null);
  const triangles = [8, 20, 50, 100].map((z) => (figures.present(cameraAt(z), 1, false), figures.report()[0]));
  assert.deepEqual(triangles.map((t) => t.tier), [0, 1, 2, 3]);
  assert.ok(triangles.every((t, i) => !i || t.triangles < triangles[i - 1].triangles));
  figures.present(cameraAt(100), 1, true);
  assert.equal(figures.report()[0].triangles, 8000, 'full for comparisons');
  figures.present(near, 1, false);
  figures.dispose();
});

test('C-145: posing the whole flock at once, all near and galloping, is cheap', async () => {
  const figures = createSheepFigures(standIn, load);
  const flock = SHEEP_SPOTS.map((s, i) => {
    const f = figures.add(s.look, i);
    f.group.position.set((i % 4) * 1.5 - 2, 0, -i);
    return f;
  });
  await modelled(figures);
  const camera = cameraAt(9);
  const frame = () => {
    flock.forEach((f) => f.move(5.3 / 60, 1 / 60));
    figures.present(camera, 1, false);
  };
  for (let i = 0; i < 120; i++) frame();
  const t = performance.now();
  for (let i = 0; i < 300; i++) frame();
  const ms = (performance.now() - t) / 300;
  assert.ok(figures.report().every((r) => r.seen && r.pose === 'gallop'));
  console.log(`# posing 11 sheep: ${ms.toFixed(2)} ms a frame`);
  assert.ok(ms < 5, `${ms.toFixed(2)} ms`);
  figures.dispose();
});

test('C-145: a sheep far off when the model arrives gets the light shape at once', async () => {
  const figures = createSheepFigures(standIn, load);
  figures.add(SHEEP_SPOTS[0].look, 0);
  const far = cameraAt(100);
  figures.present(far, 1, false);
  await modelled(figures);
  figures.present(far, 1, false);
  assert.ok(figures.report()[0].triangles < 700, `${figures.report()[0].triangles} triangles at 100 m`);
  figures.dispose();
});

test('C-145: a rebuilt scene uses the prepared model again, and sheep added late are dressed', async () => {
  const shared = await load();
  const first = createSheepFigures(standIn, async () => shared);
  const early = first.add(SHEEP_SPOTS[0].look, 0);
  first.dispose(); // Gone before the model is ready.
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(early.group.getObjectByName('skinned-figure'), undefined, 'nothing is dressed after dispose');
  const second = createSheepFigures(standIn, async () => shared);
  const a = second.add(SHEEP_SPOTS[1].look, 1);
  await modelled(second);
  const third = createSheepFigures(standIn, async () => shared);
  const b = third.add(SHEEP_SPOTS[2].look, 2);
  await modelled(third);
  assert.equal(skinOf(a.group).geometry, skinOf(b.group).geometry, 'one prepared model for both');
  assert.notEqual(skinOf(a.group).material, skinOf(b.group).material, 'each its own fleece');
  second.dispose();
  const late = third.add(SHEEP_SPOTS[3].look, 3);
  assert.ok(skinOf(late.group), 'a sheep added late has the model at once');
  third.present(cameraAt(8), 1, false);
  third.dispose();
  assert.ok(blue(skinOf(shared.scene).geometry) > 60, 'the shared model is as it was');
});

test('C-145: a frightened sheep held by its fence watches, it does not graze', async () => {
  const figures = createSheepFigures(standIn, load);
  const sheep = figures.add(SHEEP_SPOTS[0].look, 0);
  await modelled(figures);
  const poses = new Set();
  for (let i = 0; i < 60 * 40; i++) {
    sheep.move(0, 1 / 60, true);
    figures.present(cameraAt(8), 1, false);
    poses.add(figures.report()[0].pose);
  }
  assert.deepEqual([...poses], ['idle']);
  figures.dispose();
});

test('C-145: a model that cannot be prepared leaves the stand-ins and says so', async () => {
  const said = [];
  const { error } = console;
  console.error = (...m) => said.push(m);
  try {
    const figures = createSheepFigures(standIn, async () => {
      const g = await load();
      g.scene.getObjectByName('root').name = 'renamed';
      return g;
    });
    figures.add(SHEEP_SPOTS[0].look, 0);
    for (let i = 0; i < 400 && !said.length; i++) await new Promise((r) => setTimeout(r, 5));
    assert.equal(said.length, 1);
    figures.present(cameraAt(8), 1, false);
    assert.equal(figures.report()[0].model, false);
    figures.dispose();
  } finally {
    console.error = error;
  }
});

test('C-145: preparing the model never holds the game up for long', async () => {
  const steps = prepareSheepModel(await load());
  let worst = 0;
  let total = 0;
  for (;;) {
    const t = performance.now();
    const { done } = steps.next();
    const ms = performance.now() - t;
    worst = Math.max(worst, ms);
    total += ms;
    if (done) break;
  }
  console.log(`# preparing the model: ${total.toFixed(0)} ms in all, longest step ${worst.toFixed(0)} ms`);
  assert.ok(worst < 60, `${worst.toFixed(0)} ms in one step`);
});

test('C-145: the race cloth sits on the back between its two lines', async () => {
  const model = finish(prepareSheepModel(await load()));
  const { cloth, plate } = model.race;
  cloth.computeBoundingBox();
  const { min, max } = cloth.boundingBox;
  assert.ok(Math.abs(min.z + 0.13) < 1e-6 && Math.abs(max.z - 0.1) < 1e-6, 'straight edges');
  assert.ok(min.y > 0.33 && max.y < 0.75, `y ${min.y.toFixed(3)} to ${max.y.toFixed(3)}`);
  assert.ok(max.x > 0.18 && min.x < -0.18, 'over both sides');
  assert.ok((cloth.index.count + plate.index.count) / 3 < 600);
  // Nothing of the fleece shows through: under the cloth every point of the body lies inside the net.
  const pos = model.full.getAttribute('position');
  const net = new THREE.Mesh(cloth, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  let through = 0;
  let checked = 0;
  for (let i = 0; i < pos.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i);
    if (p.z < -0.12 || p.z > 0.09 || p.y < 0.5) continue;
    checked++;
    const from = new THREE.Vector3(0, 0.49, p.z);
    ray.set(from, p.clone().sub(from).normalize());
    const hit = ray.intersectObject(net)[0];
    if (hit && hit.distance < p.distanceTo(from)) through++;
  }
  assert.ok(checked > 100 && through / checked < 0.02, `${through} of ${checked} points of fleece show through`);
});

test('C-145: the flock behaves as before: a fright spreads to flockmates within 12 m, they flee and stay in', async () => {
  await withTraffic((traffic) => {
    traffic.setTrialMode('pre-race');
    const player = (x, z, speedMps) => ({ x, z, yaw: 0, speedMps, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: false, surface: 'gravel', trialMode: 'pre-race' });
    const run = (sec, p) => { for (let i = 0; i < sec * 60; i++) { traffic.beginFrame(); traffic.update(1 / 60, i / 60, 2, false, p); } };
    const paddock = () => traffic.getSheepReport().slice(0, 11);
    run(1, player(60, 60, 0));
    const calm = paddock();
    assert.ok(calm.every((s) => s.panicSec === 0 && s.speedMps < 0.01));
    // 12 m from the nearest sheep of the headland only.
    run(0.5, player(24, 128, 0));
    const spread = paddock();
    assert.ok(spread.slice(4, 7).every((s) => s.panicSec > 3), 'the three of the headland');
    assert.ok(spread.slice(7).every((s) => s.panicSec === 0), 'not the summit flock');
    run(1.5, player(24, 128, 0));
    const fled = paddock();
    for (let i = 4; i < 7; i++) {
      assert.ok(Math.hypot(fled[i].x - 24, fled[i].z - 128) > Math.hypot(calm[i].x - 24, calm[i].z - 128) + 2, `sheep ${i} ran away`);
      const s = SHEEP_SPOTS[i];
      assert.ok(fled[i].x >= s.minX && fled[i].x <= s.maxX && fled[i].z >= s.minZ && fled[i].z <= s.maxZ);
    }
    // Hit by the car: thrown and frightened.
    const ob = traffic.getObstacles().find((o) => o.actorType === 'sheep' && o.actorIdx === 8);
    traffic.notifyActorCollision(ob, 1, 0, 6);
    const hit = paddock()[8];
    assert.ok(hit.panicSec > 4.5 && hit.speedMps > 1);
    traffic.stageRaceGrid();
  });
});

test('C-145: preparation in slices ends in few frames even where a frame takes long', async () => {
  const { finishInSlices } = await import('../src/sim/render/slices.ts');
  const work = function* () {
    for (let i = 0; i < 200; i++) {
      const until = performance.now() + 1;
      while (performance.now() < until);
      yield;
    }
    return 'done';
  };
  // A game that draws for 100 ms each time it gets the thread.
  let frames = 0;
  const drawing = setInterval(() => {
    frames++;
    const until = performance.now() + 100;
    while (performance.now() < until);
  }, 0);
  try {
    assert.equal(await finishInSlices(work()), 'done');
  } finally {
    clearInterval(drawing);
  }
  assert.ok(frames >= 2 && frames < 20, `${frames} frames`);
});
