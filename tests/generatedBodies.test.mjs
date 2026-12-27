// C-141, P-30: the street people drawn from generated models (src/sim/people/generatedBody.ts, tools/assets/streetBodies/). The files are what
// their specs build, they fit every build they are worn on, clothes hold together in every pose, and distance costs no visible change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
import { bodyOf } from '../tools/assets/streetBodies/build.mjs';
import { looks, pulledSkin } from '../tools/assets/figureCheck/measure.mjs';
import { BONE, BONE_COUNT, BONE_NAMES, BONE_PARENT, BUILDS, jointsOf } from '../src/sim/people/builds.ts';
import { BODY_PARTS, fitted, GENERATED_BODIES, generatedFor, lightened, lighterOf, lighterSteps } from '../src/sim/people/generatedBody.ts';
import { buildProp } from '../src/sim/people/figure.ts';
import { ACTION_IDS, PersonMotion, POSE } from '../src/sim/people/motion.ts';
import { CLOTH, dressFor } from '../src/sim/people/outfits.ts';
import { rgb } from '../src/sim/people/shape.ts';
import { createStreetPeople, readBody } from '../src/sim/people/streetPerson.ts';
import { DRAW_RULES } from '../src/sim/render/drawBudget.ts';
import { finish } from '../src/sim/render/slices.ts';

const IDS = Object.keys(GENERATED_BODIES);
const spec = (id) => JSON.parse(readFileSync(new URL(`../tools/assets/specs/${id}.json`, import.meta.url), 'utf8'));
const models = Object.fromEntries(await Promise.all(IDS.map(async (id) => [id, readBody(await loadGlb(`public/models/${id}.glb`))])));
/** One dress of each build that wears this body. */
const wearers = (id) => {
  const by = {};
  for (let v = 0; v < 200; v++) {
    const d = dressFor(GENERATED_BODIES[id].wears.style, v);
    if (generatedFor(d) === id) by[d.build] ??= d;
  }
  return Object.values(by);
};
const heights = (p) => { let lo = Infinity, hi = -Infinity; for (let i = 1; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return [lo, hi]; };

test('each file is what its spec builds now: rebuild with npx tsx tools/assets/streetBodies/build.mjs', () => {
  for (const id of IDS) {
    const [is, now] = [models[id], bodyOf(spec(id))];
    assert.equal(is.indices.length, now.indices.length, id);
    assert.equal(is.parts.length, now.parts.length, id);
    now.rest.forEach((v, i) => assert.ok(Math.abs(v - is.rest[i]) < 1e-4, `${id}: bone ${BONE_NAMES[Math.floor(i / 3)]} has moved`));
    const count = (parts) => BODY_PARTS.map((_, p) => parts.reduce((n, q) => n + (q === p), 0));
    assert.deepEqual(count(is.parts), count(now.parts), `${id}: corners of each cloth`);
    assert.ok(count(is.parts)[BODY_PARTS.indexOf('skin')] > 200, `${id}: a face`);
    // Packing may put the corners in another order: each one is looked for by place, then its colour and its bones are compared.
    const key = (m, i) => [0, 1, 2].map((c) => Math.round(m.positions[i * 3 + c] * 100)).join();
    const cells = new Map();
    is.parts.forEach((_, i) => cells.set(key(is, i), [...(cells.get(key(is, i)) ?? []), i]));
    const heaviest = (m, i) => { let k = 0; for (let q = 1; q < 4; q++) if (m.skinWeights[i * 4 + q] > m.skinWeights[i * 4 + k]) k = q; return m.skinWeights[i * 4 + k] > 0.6 ? m.skinIndices[i * 4 + k] : -1; };
    let same = 0;
    now.parts.forEach((part, i) => {
      const near = [];
      for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
        near.push(...(cells.get([0, 1, 2].map((c) => Math.round(now.positions[i * 3 + c] * 100) + [x, y, z][c]).join()) ?? []));
      }
      const far = (v) => Math.hypot(...[0, 1, 2].map((c) => is.positions[v * 3 + c] - now.positions[i * 3 + c]));
      if (near.some((v) => far(v) < 0.002 && is.parts[v] === part && heaviest(is, v) === heaviest(now, i) && [0, 1, 2].every((c) => Math.abs(is.colors[v * 3 + c] - now.colors[i * 3 + c]) < 0.02))) same++;
    });
    assert.ok(same > now.parts.length * 0.98, `${id}: ${now.parts.length - same} of ${now.parts.length} corners differ in place, colour or bone`);
  }
});

test('worn by every build: feet on the ground, the height of the build, sound numbers, and the cloth of the dress', () => {
  for (const id of IDS) {
    const all = wearers(id);
    assert.ok(all.length >= 3, `${id}: only ${all.length} builds wear it`);
    for (const d of all) {
      const f = fitted(models[id], id, d);
      const [lo, hi] = heights(f.positions);
      const h = BUILDS[d.build].height;
      assert.ok(Math.abs(lo) < 0.012, `${id} ${d.build}: soles at ${lo.toFixed(3)} m`);
      assert.ok(hi > h - 0.02 && hi < h + 0.14, `${id} ${d.build}: ${hi.toFixed(2)} m tall with a hat`);
      for (const list of [f.positions, f.normals, f.colors]) assert.ok(list.every(Number.isFinite));
      for (let i = 0; i < f.skinWeights.length; i += 4) assert.ok(Math.abs(f.skinWeights[i] + f.skinWeights[i + 1] + f.skinWeights[i + 2] + f.skinWeights[i + 3] - 1) < 2e-3);
      for (const [part, cloth] of Object.entries(GENERATED_BODIES[id].cloth(d))) {
        const [want, own] = [rgb(CLOTH[cloth]), [0, 0, 0]];
        let n = 0;
        models[id].parts.forEach((p, i) => { if (BODY_PARTS[p] === part) { n++; own.forEach((_, c) => (own[c] += f.colors[i * 3 + c])); } });
        assert.ok(n > 5, `${id}: no ${part}`);
        want.forEach((v, c) => assert.ok(Math.abs(Math.sqrt(own[c] / n) - Math.sqrt(v)) < 0.03, `${id} ${part} is not ${cloth}`));
      }
    }
  }
});

/** The corners in a pose, through the joints as streetPerson.ts turns them. */
function posed(f, joints, pose) {
  const bones = BONE_NAMES.map(() => new THREE.Bone());
  const at = (i, k) => (i < 0 ? 0 : joints.rest[i * 3 + k]);
  bones.forEach((b, i) => {
    const p = BONE_PARENT[i];
    b.rotation.order = 'ZXY';
    b.position.set(at(i, 0) - at(p, 0), at(i, 1) - at(p, 1), at(i, 2) - at(p, 2));
    if (p >= 0) bones[p].add(b);
  });
  bones[BONE.body].position.add(new THREE.Vector3(pose[POSE.bodyX], pose[POSE.bodyY], pose[POSE.bodyZ]));
  bones[BONE.body].rotation.z = pose[POSE.bodyRoll];
  for (const [bone, k] of [[BONE.pelvis, 'pelvis'], [BONE.chest, 'chest'], [BONE.head, 'head']]) bones[bone].rotation.set(pose[POSE[`${k}Pitch`]], pose[POSE[`${k}Yaw`]], pose[POSE[`${k}Roll`]]);
  for (const s of [0, 1]) {
    const [a, l] = [POSE.arm[s], POSE.leg[s]];
    bones[BONE.arm[s]].rotation.set(pose[a], pose[a + 1], pose[a + 2]);
    bones[BONE.elbow[s]].rotation.x = pose[a + 3];
    bones[BONE.hand[s]].rotation.x = pose[a + 4];
    bones[BONE.leg[s]].rotation.set(pose[l], pose[l + 5], pose[l + 1]);
    bones[BONE.knee[s]].rotation.x = pose[l + 2];
    bones[BONE.ankle[s]].rotation.set(pose[l + 3], pose[l + 4], 0);
  }
  bones[0].updateMatrixWorld(true);
  const turn = bones.map((b, i) => b.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(-at(i, 0), -at(i, 1), -at(i, 2))));
  const out = new Float32Array(f.positions.length);
  const v = new THREE.Vector3();
  for (let i = 0; i < out.length; i += 3) {
    for (let k = 0; k < 4; k++) {
      const w = f.skinWeights[(i / 3) * 4 + k];
      if (!w) continue;
      v.fromArray(f.positions, i).applyMatrix4(turn[f.skinIndices[(i / 3) * 4 + k]]);
      out[i] += w * v.x;
      out[i + 1] += w * v.y;
      out[i + 2] += w * v.z;
    }
  }
  return out;
}

/**
 * The measures of the figure check (tools/assets/figureCheck/measure.mjs), a little above what the figures have on 26 Dec 2026. Seen by eye: at these
 * numbers a lifted arm draws a fold of the coat along and a skirt folds between the knees. At 0.34 m pulled the shoulder stood open in a dark fan.
 */
const MOST = { standing: { insideCm2: 40, crumpledCm2: 350, pulledM: 0.25 }, wild: { insideCm2: 40, crumpledCm2: 700, pulledM: 0.28 } };
const WILD = ['cheer', 'chase', 'stagger', 'threaten'];
const VIEWS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.sin((i * Math.PI) / 4), 0, Math.cos((i * Math.PI) / 4)]);

test('clothes hold together in every stance, walk and gesture, and soles stay on the ground', () => {
  for (const id of IDS) for (const d of wearers(id)) {
    const model = models[id];
    const f = fitted(model, id, d);
    for (const action of ACTION_IDS.filter((a) => a !== 'drive')) {
      const m = new PersonMotion(d.build, GENERATED_BODIES[id].wears.style, d.prop === 'none' ? 'nothing' : d.prop === 'cane' ? 'cane' : 'bag', 5);
      const moves = { walk: [0.08, 1.2], chase: [0.2, 3] }[action] ?? [0, 0];
      for (let i = 0; i < 45; i++) {
        m.step({ action, dt: 1 / 15, elapsed: i / 15, movedM: moves[0], speedMps: moves[1] });
        if (i < 20 || i % 8) continue;
        const now = posed(f, m.joints, m.pose);
        const heaviest = (v) => BONE_NAMES[f.skinIndices[v * 4 + [0, 1, 2, 3].reduce((a, b) => (f.skinWeights[v * 4 + b] > f.skinWeights[v * 4 + a] ? b : a), 0)]];
        const skin = { rest: f.positions, posed: now, index: model.indices, scale: 1, bone: heaviest, joints: {} };
        const most = MOST[WILD.includes(action) ? 'wild' : 'standing'];
        const { inside, crumpled } = looks(skin, { pixelM: 0.01, views: VIEWS });
        const pulled = pulledSkin(skin);
        const where = `${id} ${d.build} ${action} ${i}`;
        assert.ok(inside.cm2 < most.insideCm2, `${where}: ${inside.cm2.toFixed(0)} cm2 of the inside shows at ${inside.at}`);
        assert.ok(crumpled.cm2 < most.crumpledCm2, `${where}: ${crumpled.cm2.toFixed(0)} cm2 crumpled at ${crumpled.at}`);
        assert.ok(pulled.m < most.pulledM, `${where}: pulled ${pulled.m.toFixed(2)} m at ${pulled.at}`);
        if (action !== 'chase') assert.ok(Math.abs(heights(now)[0]) < 0.02, `${where}: lowest point at ${heights(now)[0].toFixed(3)} m`);
      }
    }
  }
});

test('further off: fewer triangles with distance, and the outline stays', () => {
  const { errorM } = DRAW_RULES.generatedPeople;
  assert.equal(errorM.length, DRAW_RULES.skinTiers.length);
  for (const id of IDS) {
    const m = models[id];
    const near = fitted(m, id, wearers(id)[0]);
    const shapes = finish(lighterSteps(m, m.rest[BONE.head * 3 + 1], errorM)).map((index) => lightened(near, finish(lighterOf(m, index))));
    const triangles = shapes.map((s) => s.indices.length / 3);
    // A built figure has about 2,500 triangles up to 45 m, then 2,100, 1,000 and 700.
    // 12 to 125 m: 3,350 until the light grass of C-174 showed what the coarser shape left out (DRAW_RULES.generatedPeople).
    // The fourth is finer since Thames Street is 40 m wide (C-200): the coarser one showed in the picture check.
    [3850, 3700, 3700, 1600, 650].forEach((most, i) => assert.ok(triangles[i] <= most, `${id}: ${triangles} triangles`));
    const box = (p) => [0, 1, 2].flatMap((c) => { const v = Array.from(p).filter((_, i) => i % 3 === c); return [v.reduce((a, b) => Math.min(a, b)), v.reduce((a, b) => Math.max(a, b))]; });
    shapes.forEach((s, i) => box(s.positions).forEach((v, k) => assert.ok(Math.abs(v - box(near.positions)[k]) < 0.05, `${id} shape ${i}: its outline moved`)));
    for (const s of shapes) assert.ok(s.indices.every((v) => v < s.positions.length / 3) && s.normals.every(Number.isFinite) && s.colors.every(Number.isFinite));
  }
});

test('in the street: the model takes the place of the built body on the same bones; without the model the built one stays', async () => {
  const keep = (t) => t;
  const v = Array.from({ length: 60 }, (_, i) => i).find((i) => generatedFor(dressFor('gentleman', i)) && dressFor('gentleman', i).prop === 'cane');
  const skins = [];
  const people = createStreetPeople(keep, undefined, { skins, load: (id) => loadGlb(`public/models/${id}.glb`) });
  const person = people.create('gentleman', v);
  const bodies = (p) => { const out = []; p.group.traverse((o) => o.isSkinnedMesh && out.push(o)); return out; };
  const [built] = bodies(person);
  assert.equal(built.name, 'body');
  person.group.position.set(40, 1, -7);
  person.group.updateMatrixWorld(true);
  for (let i = 0; i < 200 && !skins.length; i++) await new Promise((r) => setTimeout(r, 20));
  const [now, ...more] = bodies(person);
  assert.equal(more.length, 0, 'one body, not two');
  assert.equal(now.name, 'street-gentleman-1914');
  assert.equal(now.material, built.material, 'no shader of its own');
  assert.equal(now.skeleton, built.skeleton, 'no texture of its own');
  assert.equal(now.geometry.getAttribute('color').itemSize, 3);
  assert.equal(skins[0].mesh, now);
  assert.equal(skins[0].shapes.length, DRAW_RULES.skinTiers.length + 1);
  // Drawn where the built one was, cane included, though the person has moved since.
  now.updateMatrixWorld(true);
  const tip = (mesh) => { let low = Infinity; const p = new THREE.Vector3(); const g = mesh.geometry.getAttribute('position'); for (let i = 0; i < g.count; i++) { mesh.getVertexPosition(i, p); low = Math.min(low, p.applyMatrix4(mesh.matrixWorld).y); } return low; };
  now.skeleton.update();
  assert.ok(Math.abs(tip(now) - 1) < 0.03, `lowest point ${tip(now).toFixed(3)} m, the ground is at 1`);

  // The cane reaches from the hand to the ground, outside the leg.
  const cane = buildProp(person.dress, 0.004, 0.0015);
  const ends = heights(cane.positions);
  const hand = jointsOf(BUILDS[person.dress.build]).rest;
  assert.ok(ends[0] < 0.07 && ends[1] > hand[BONE.hand[1] * 3 + 1] - 0.12, `cane from ${ends[0].toFixed(2)} to ${ends[1].toFixed(2)} m`);

  // A model that comes after the street was taken down changes nothing.
  const taken = [];
  const late = [];
  let come;
  const gone = createStreetPeople((t) => (taken.push(t), t), undefined, { skins: late, load: () => new Promise((r) => (come = r)) }).create('gentleman', v);
  taken.forEach((t) => t.dispose());
  come(await loadGlb('public/models/street-gentleman-1914.glb'));
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(late.length, 0);
  assert.equal(bodies(gone)[0].name, 'body');

  const alone = createStreetPeople(keep, undefined, { load: () => Promise.reject(new Error('offline')) }).create('gentleman', v);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(bodies(alone)[0].name, 'body');
});

test('nobody meets their double: in a street group each generated body is worn once', async () => {
  const src = readFileSync(new URL('../src/sim/oamaruTraffic.ts', import.meta.url), 'utf8');
  const from = src.indexOf('const conversationClusters');
  const groups = src.slice(from, src.indexOf('conversationClusters.forEach', from)).split('members: [').slice(1);
  assert.ok(groups.length > 8);
  const seen = new Set();
  groups.forEach((g, ci) => {
    const worn = [...g.matchAll(/style: '(\w+)'/g)].map(([, style], mi) => generatedFor(dressFor(style, ci * 7 + mi))).filter(Boolean);
    assert.equal(new Set(worn).size, worn.length, `group ${ci}: ${worn}`);
    worn.forEach((id) => seen.add(id));
  });
  assert.deepEqual([...seen].sort(), [...IDS].sort(), 'all of them are in the street');
});
