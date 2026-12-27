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
import {
  bareheaded, BODY_PARTS, fitted, GENERATED_BODIES, GENERATED_HEADS, generatedFor, headAndBody, joinedModel, lightened, lighterOf, lighterSteps,
} from '../src/sim/people/generatedBody.ts';
import { buildProp } from '../src/sim/people/figure.ts';
import { armClear, tooStoutToFold, trunkOf } from '../src/sim/people/armsClear.ts';
import { outOf, plus, turned, within } from '../src/sim/people/limbs.ts';
import { ACTION_IDS, PersonMotion, POSE, POSE_LENGTH, STANCES, stancePose } from '../src/sim/people/motion.ts';
import { CLOTH, dressFor } from '../src/sim/people/outfits.ts';
import { rgb } from '../src/sim/people/shape.ts';
import { createStreetPeople, readBody } from '../src/sim/people/streetPerson.ts';
import { DRAW_RULES } from '../src/sim/render/drawBudget.ts';
import { finish } from '../src/sim/render/slices.ts';

const IDS = Object.keys(GENERATED_BODIES);
const spec = (id) => JSON.parse(readFileSync(new URL(`../tools/assets/specs/${id}.json`, import.meta.url), 'utf8'));
const models = Object.fromEntries(await Promise.all(IDS.map(async (id) => [id, readBody(await loadGlb(`public/models/${id}.glb`))])));
/** Cut at the collar, and the heads once more as they are under another hat. */
const cut = Object.fromEntries(IDS.map((id) => [id, headAndBody(models[id])]));
const bare = Object.fromEntries(IDS.map((id) => [id, bareheaded(cut[id].head, GENERATED_HEADS[id])]));
const STYLES_ON_FOOT = ['gentleman', 'worker', 'farmer', 'lady', 'mechanic', 'constable', 'captain'];
/** One person of each build for every pair of body and head. */
const wearers = (id) => {
  const by = {};
  for (const style of STYLES_ON_FOOT) for (let v = 0; v < 120; v++) {
    const d = dressFor(style, v);
    const layers = generatedFor(d, v);
    if (layers?.body === id) by[`${d.build} ${layers.head}`] ??= { d, head: layers.head };
  }
  return Object.values(by);
};
/** Body, head and what is built on them as one piece, as streetPerson.ts puts them together; `built`: what buildProp() was asked for. */
const person = (id, { d, head }) => {
  const own = d.hat === GENERATED_HEADS[head].madeWith;
  const top = own ? cut[head].head : bare[head];
  const [b, h] = [fitted(cut[id].body, GENERATED_BODIES[id], d), fitted(top, GENERATED_HEADS[head], d)];
  const built = { hat: own ? null : GENERATED_HEADS[head].fit, neck: id !== head };
  const on = buildProp({ ...d, prop: 'none' }, 0.0055, 0.004, built);
  const whole = joinedModel([{ ...cut[id].body, ...b }, { ...top, ...h }, { ...on, parts: new Uint8Array(on.positions.length / 3), rest: cut[id].body.rest }]);
  return { ...whole, built };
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
    for (const w of all) {
      const { d, head } = w;
      const f = person(id, w);
      const [lo, hi] = heights(f.positions);
      const h = BUILDS[d.build].height;
      assert.ok(Math.abs(lo) < 0.012, `${id} ${d.build}: soles at ${lo.toFixed(3)} m`);
      assert.ok(hi > h - 0.02 && hi < h + 0.16, `${id} ${d.build}: ${hi.toFixed(2)} m tall with a hat`);
      for (const list of [f.positions, f.normals, f.colors]) assert.ok(list.every(Number.isFinite));
      for (let i = 0; i < f.skinWeights.length; i += 4) assert.ok(Math.abs(f.skinWeights[i] + f.skinWeights[i + 1] + f.skinWeights[i + 2] + f.skinWeights[i + 3] - 1) < 2e-3);
      const hats = f.built.hat ? {} : GENERATED_HEADS[head].cloth(d);
      for (const [part, cloth] of Object.entries({ ...GENERATED_BODIES[id].cloth(d), ...hats })) {
        const [want, own] = [rgb(CLOTH[cloth]), [0, 0, 0]];
        let n = 0;
        f.parts.forEach((p, i) => { if (BODY_PARTS[p] === part) { n++; own.forEach((_, c) => (own[c] += f.colors[i * 3 + c])); } });
        assert.ok(n > 5, `${id}: no ${part}`);
        want.forEach((v, c) => assert.ok(Math.abs(Math.sqrt(own[c] / n) - Math.sqrt(v)) < 0.03, `${id} ${part} is not ${cloth}`));
      }
    }
  }
});

/** The corners in a pose, through the joints as streetPerson.ts turns them. */
function posed(f, joints, pose, trunk) {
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
    const [x, y, z, elbow] = armClear(pose, s, joints, trunk) ?? pose.slice(a, a + 4);
    bones[BONE.arm[s]].rotation.set(x, y, z);
    bones[BONE.elbow[s]].rotation.x = elbow;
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
  for (const id of IDS) for (const w of wearers(id)) {
    const { d } = w;
    const f = person(id, w);
    const trunk = trunkOf(f, f, jointsOf(BUILDS[d.build]), d.legs === 'trousers');
    for (const action of ACTION_IDS.filter((a) => a !== 'drive')) {
      const m = new PersonMotion(d.build, { 'street-gentleman-1914': 'gentleman', 'street-worker-1914': 'worker', 'street-townswoman-1914': 'lady' }[id], d.prop === 'none' ? 'nothing' : d.prop === 'cane' ? 'cane' : 'bag', 5);
      const moves = { walk: [0.08, 1.2], chase: [0.2, 3] }[action] ?? [0, 0];
      for (let i = 0; i < 45; i++) {
        m.step({ action, dt: 1 / 15, elapsed: i / 15, movedM: moves[0], speedMps: moves[1] });
        if (i < 20 || i % 8) continue;
        const now = posed(f, m.joints, m.pose, trunk);
        const heaviest = (v) => BONE_NAMES[f.skinIndices[v * 4 + [0, 1, 2, 3].reduce((a, b) => (f.skinWeights[v * 4 + b] > f.skinWeights[v * 4 + a] ? b : a), 0)]];
        const skin = { rest: f.positions, posed: now, index: f.indices, scale: 1, bone: heaviest, joints: {} };
        const most = MOST[WILD.includes(action) ? 'wild' : 'standing'];
        const { inside, crumpled } = looks(skin, { pixelM: 0.01, views: VIEWS });
        const pulled = pulledSkin(skin);
        const where = `${id} ${w.head} ${d.build} ${d.hat} ${action} ${i}`;
        assert.ok(inside.cm2 < most.insideCm2, `${where}: ${inside.cm2.toFixed(0)} cm2 of the inside shows at ${inside.at}`);
        assert.ok(crumpled.cm2 < most.crumpledCm2, `${where}: ${crumpled.cm2.toFixed(0)} cm2 crumpled at ${crumpled.at}`);
        assert.ok(pulled.m < most.pulledM, `${where}: pulled ${pulled.m.toFixed(2)} m at ${pulled.at}`);
        if (action !== 'chase') assert.ok(Math.abs(heights(now)[0]) < 0.02, `${where}: lowest point at ${heights(now)[0].toFixed(3)} m`);
      }
    }
  }
});

test('folded, clasped and pointing arms lie on the coat, not in it; hanging arms, and arms behind the back, are left alone', () => {
  const pose = new Float32Array(POSE_LENGTH);
  let moved = 0;
  for (const id of IDS) for (const w of wearers(id)) {
    const b = BUILDS[w.d.build];
    const j = jointsOf(b);
    const f = person(id, w);
    const trunk = trunkOf(f, f, j, w.d.legs === 'trousers');
    const where = `${id} ${w.d.build}`;
    const deep = (y) => trunk.front[Math.max(0, Math.floor(y / 0.04))];
    assert.ok(deep(j.waistY) > 0.12 && deep(j.waistY) < 0.32, `${where}: ${deep(j.waistY).toFixed(2)} m deep at the waist`);
    if (/Stout|Lean/.test(w.d.build) && !/woman/.test(w.d.build)) assert.equal(tooStoutToFold(trunk, j), w.d.build === 'manStout', `${where}: folds arms`);
    const check = (what) => {
      for (const s of [0, 1]) {
        const a = POSE.arm[s];
        const clear = armClear(pose, s, j, trunk);
        const palmOf = ([ax, ay, az, elbow]) => {
          const lower = turned(elbow, 0, 0);
          const palm = plus(outOf(lower, [0, -j.forearm, 0]), outOf(within(lower, turned(pose[a + 4], 0, 0)), [0, -0.07, 0]));
          return outOf(turned(ax, ay, az), plus([0, -j.upperArm, 0], palm));
        };
        const was = palmOf(pose.slice(a, a + 4));
        const p = palmOf(clear ?? pose.slice(a, a + 4));
        const more = Math.hypot(...plus(p, was, -1));
        assert.ok(Math.abs(p[1] - was[1]) < 0.09, `${where} ${what}: hand ${s} went ${((p[1] - was[1]) * 100).toFixed(0)} cm up`);
        const [x, y] = [Math.abs((s === 0 ? -1 : 1) * j.shoulderX + p[0]), j.shoulderY + p[1]];
        if (x < j.shoulderX * 0.62 && p[2] > 0.06 && y > j.hipY && y < j.shoulderY) assert.ok(p[2] > deep(y) * Math.sqrt(1 - (x / j.shoulderX) ** 2) + 0.005, `${where} ${what}: hand ${s} ${((deep(y) - p[2]) * 100).toFixed(1)} cm inside the coat`);
        const wide = trunk.side[Math.max(0, Math.floor(y / 0.04))];
        if (/Hip|akimbo/.test(what) && y > j.hipY + 0.05 && Math.abs(p[2]) < 0.1) assert.ok(x > wide * 0.86, `${where} ${what}: hand ${s} ${((wide - x) * 100).toFixed(1)} cm inside the hip`);
        if (what === 'behind' || (trunk.pockets && /pockets|even/.test(what))) assert.ok(more < 0.02, `${where} ${what}: arm ${s} moved by ${more.toFixed(2)} m`);
        if (more > 0.03) moved++;
      }
    };
    for (const stance of Object.keys(STANCES)) for (const side of [0, 1]) {
      stancePose(b, j, stance, side, 3, pose);
      check(stance);
    }
    for (const action of ACTION_IDS.filter((a) => a !== 'drive')) {
      const m = new PersonMotion(w.d.build, 'worker', 'nothing', 5);
      for (let i = 0; i < 60; i++) {
        m.step({ action, dt: 1 / 15, elapsed: i / 15, movedM: action === 'walk' ? 0.08 : 0, speedMps: action === 'walk' ? 1.2 : 0 });
        pose.set(m.pose);
        check(action);
      }
    }
  }
  assert.ok(moved > 50, `${moved} arms made way`);
});

test('further off: fewer triangles with distance, and the outline stays', () => {
  const { errorM } = DRAW_RULES.generatedPeople;
  assert.equal(errorM.length, DRAW_RULES.skinTiers.length);
  for (const id of IDS) for (const [kind, m, row, most] of [
    // A whole person with a built hat (150 to 500 triangles) comes to about 2,700 from 12 m, 2,300 from 24 to 125 m, then 1,500 and 700; built from rings 2,200, 1,000 and 700.
    ['body', cut[id].body, GENERATED_BODIES[id], [2350, 2000, 2000, 1200, 400]],
    ['head', cut[id].head, GENERATED_HEADS[id], [1400, 1250, 1250, 750, 280]],
    ['bare head', bare[id], GENERATED_HEADS[id], [620, 560, 560, 360, 150]],
  ]) {
    const near = fitted(m, row, wearers(id)[0].d);
    const shapes = finish(lighterSteps(m, m.rest[BONE.head * 3 + 1], errorM)).map((index) => lightened(near, finish(lighterOf(m, index))));
    const triangles = shapes.map((s) => s.indices.length / 3);
    // The fourth is finer since Thames Street is 40 m wide (C-200): the coarser one showed in the picture check.
    most.forEach((n, i) => assert.ok(triangles[i] <= n, `${id} ${kind}: ${triangles} triangles`));
    const box = (p) => [0, 1, 2].flatMap((c) => { const v = Array.from(p).filter((_, i) => i % 3 === c); return [v.reduce((a, b) => Math.min(a, b)), v.reduce((a, b) => Math.max(a, b))]; });
    shapes.forEach((s, i) => box(s.positions).forEach((v, k) => assert.ok(Math.abs(v - box(near.positions)[k]) < 0.05, `${id} ${kind} shape ${i}: its outline moved`)));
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

test('head and body are the whole model, and a bare head has no hat, no rags and nothing over its hairline', () => {
  for (const id of IDS) {
    assert.equal(cut[id].head.indices.length + cut[id].body.indices.length, models[id].indices.length, id);
    const { parts, positions, rest } = bare[id];
    const hat = Array.from(parts).filter((p) => ['hat', 'band'].includes(BODY_PARTS[p])).length;
    assert.ok(hat < 30, `${id}: ${hat} corners of the hat are left`); // eyes and brows as dark as a hat
    assert.ok(heights(positions)[1] <= rest[BONE.head * 3 + 1] + GENERATED_HEADS[id].hairline + 1e-6, id);
  }
});

test('the crown is closed: from above and from every side nobody is seen into, whatever hat they wear', () => {
  for (const id of IDS) for (const w of wearers(id)) {
    const f = person(id, w);
    if (!f.built.hat) continue;
    const { indices: index, positions } = f;
    const joints = jointsOf(BUILDS[w.d.build]).rest;
    const over = joints[BONE.head * 3 + 1] + 0.04;
    // Only what lies above the ears: the inside of a collar is there to be seen.
    const above = [];
    for (let t = 0; t < index.length; t += 3) if ([0, 1, 2].every((k) => positions[index[t + k] * 3 + 1] > over)) above.push(index[t], index[t + 1], index[t + 2]);
    const { inside } = looks({ rest: positions, posed: positions, index: above, scale: 1, bone: () => 'head', joints: {} }, { pixelM: 0.004, views: VIEWS });
    assert.ok(inside.cm2 < 20, `${id} ${w.head} ${w.d.build} ${w.d.hat}: ${inside.cm2.toFixed(0)} cm2 of the inside shows`);
  }
});

test('nobody meets their double: in a street group each head is worn once, and most of the people it fits get one', () => {
  const company = new Set();
  const three = [0, 1, 2].map((v) => generatedFor({ ...dressFor('gentleman', 0), hat: 'homburg' }, v, company));
  assert.deepEqual([three[0].head === three[1].head, three[2]], [false, null], 'two heads for men: the third man stays built');
  const src = readFileSync(new URL('../src/sim/oamaruTraffic.ts', import.meta.url), 'utf8');
  assert.equal(src.match(/createPedestrian\([^)]*, company\)/g).length, 3, 'talking groups, barriers and the band are asked for with their company');
  const from = src.indexOf('const conversationClusters');
  const groups = src.slice(from, src.indexOf('conversationClusters.forEach', from)).split('members: [').slice(1);
  assert.ok(groups.length > 8);
  const seen = new Set();
  let [fits, wears] = [0, 0];
  groups.forEach((g, ci) => {
    const here = new Set();
    [...g.matchAll(/style: '(\w+)'/g)].forEach(([, style], mi) => {
      const d = dressFor(style, ci * 7 + mi);
      if (generatedFor(d)) fits++;
      const layers = generatedFor(d, ci * 7 + mi, here);
      if (layers) { wears++; seen.add(`${layers.body} ${layers.head}`); }
    });
  });
  assert.ok(wears > fits * 0.9, `${wears} of ${fits}`);
  assert.equal(seen.size, 5, `every body with every head of its sex: ${[...seen]}`);
});

test('children, aprons, and cuts without a model stay built', () => {
  for (const style of ['newsboy', 'schoolboy', 'schoolgirl', 'constable', 'captain', 'mechanic']) for (let v = 0; v < 40; v++) assert.equal(generatedFor(dressFor(style, v), v), null);
  for (let v = 0; v < 80; v++) for (const style of ['worker', 'lady']) if (dressFor(style, v).apron) assert.equal(generatedFor(dressFor(style, v), v), null);
});
