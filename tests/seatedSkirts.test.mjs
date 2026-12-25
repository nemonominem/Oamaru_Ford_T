// U-076: how the two women of the game sit in their long skirts.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
import { seatFigure, seatIn } from '../src/sim/carSeats.ts';
import { attachSkinnedFigure } from '../src/sim/skinnedFigure.ts';

const skins = (root) => {
  const out = [];
  root.traverse((o) => o.isSkinnedMesh && out.push(o));
  return out;
};

// U-076: the seated skirt is a shape of its own (tools/assets/builders/organic_skirt.py). Bent out of the standing one it lay
// rolled up over the knees and ended in spikes; the hands went through it.
for (const [name, id, tall] of [['Amanda', 'passenger-amanda-1914', 1.62], ['Mrs Kensington', 'passenger-lady-1914', 1.65]])
  test(`U-076 ${name}'s skirt: no cloth pulled out when she sits, knees covered, hands on it; one shape drawn at a time`, async () => {
    const gltf = await loadGlb(`public/models/${id}.glb`);
    const pose = (clip) => {
      const group = new THREE.Group();
      const headPivot = new THREE.Object3D();
      group.add(headPivot);
      const figure = attachSkinnedFigure({ group, headPivot }, gltf, clip, seatFigure(tall, seatIn('model-t', 'front')));
      figure.update(1 / 60);
      group.updateMatrixWorld(true);
      return { figure, mesh: skins(figure.root)[0] };
    };
    const { figure, mesh } = pose('sitLap');
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    assert.ok(!mesh.morphTargetInfluences?.length, 'the seated shape should be settled into the mesh');
    const boneOf = (k) => {
      let best = 0;
      for (let j = 1; j < 4; j++) if (skinWeight.getComponent(k, j) > skinWeight.getComponent(k, best)) best = j;
      return mesh.skeleton.bones[skinIndex.getComponent(k, best)].name;
    };
    const at = (k) => mesh.getVertexPosition(k, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
    const scale = figure.root.getWorldScale(new THREE.Vector3()).x;
    const own = (k) => new THREE.Vector3().fromBufferAttribute(position, k);
    const LEGS = /^(seat_|thigh_|knee_|shin_)/;
    const ARM = /^(elbow|forearm|twist|cuff|hand|index|middle|ring|pinky|thumb)/;
    let worst = 0;
    const used = new Set();
    for (let i = 0; i < index.count; i++) {
      const [k, l] = [index.getX(i), index.getX(i % 3 === 2 ? i - 2 : i + 1)];
      used.add(k);
      // Behind the legs the cloth is drawn together on purpose and hidden by the seat.
      const cloth = LEGS.test(boneOf(k)) && LEGS.test(boneOf(l)) && Math.min(position.getZ(k), position.getZ(l)) >= 0;
      if (!cloth && !ARM.test(boneOf(k)) && !ARM.test(boneOf(l))) continue;
      worst = Math.max(worst, at(k).distanceTo(at(l)) - own(k).distanceTo(own(l)) * scale);
    }
    assert.ok(worst < 0.06, `skirt or arm pulled out by ${(worst * 1000).toFixed(0)} mm`);

    // The cloth over the knees is higher than the knee joints, and the hands lie on the lap, not in it.
    const knee = figure.root.getObjectByName('shin_L').getWorldPosition(new THREE.Vector3());
    const points = [...used].map((k) => ({ p: at(k), bone: boneOf(k) }));
    const cloth = points.filter(({ bone }) => LEGS.test(bone)).map(({ p }) => p);
    assert.ok(Math.max(...cloth.map((p) => p.y)) > knee.y + 0.03, 'her knees are bare');
    const HAND = /^(hand|index|middle|ring|pinky|thumb)/;
    const lap = [];
    for (let i = 0; i < index.count; i += 3) {
      const f = [0, 1, 2].map((c) => index.getX(i + c));
      if (f.every((k) => LEGS.test(boneOf(k)))) lap.push(f.map(at));
    }
    const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)).ray;
    const hit = new THREE.Vector3();
    let deepest = 0;
    for (const { p, bone } of points) {
      if (!HAND.test(bone)) continue;
      down.origin.set(p.x, 3, p.z);
      for (const [a, b, c] of lap) if (down.intersectTriangle(a, b, c, false, hit)) deepest = Math.max(deepest, hit.y - p.y);
    }
    assert.ok(deepest < 0.02, `a hand lies ${(deepest * 1000).toFixed(0)} mm in the skirt`);

    const walker = pose('walk').mesh;
    const all = gltf.scene.getObjectByProperty('isSkinnedMesh', true).geometry.index.count / 3;
    const [sits, stands] = [index.count / 3, walker.geometry.index.count / 3];
    // Boots and hips serve both shapes; were both skirts drawn at once, every face of the legs would be in both.
    const legFaces = (ix) => {
      const out = new Set();
      for (let i = 0; i < ix.count; i += 3) {
        const f = [0, 1, 2].map((c) => ix.getX(i + c));
        if (f.every((k) => LEGS.test(boneOf(k)))) out.add(f.join());
      }
      return out;
    };
    const [seatedLegs, standingLegs] = [legFaces(index), legFaces(walker.geometry.index)];
    const shared = [...seatedLegs].filter((f) => standingLegs.has(f)).length;
    assert.ok(shared < 0.25 * Math.min(seatedLegs.size, standingLegs.size), `${shared} faces of the skirt and legs drawn in both shapes, of ${seatedLegs.size} seated and ${standingLegs.size} standing`);
    assert.ok(sits < all && stands < all, `${sits} seated and ${stands} standing of ${all} triangles`);
    console.log(id, JSON.stringify({ stretchMm: Math.round(worst * 1000), handMm: Math.round(deepest * 1000), sits, stands, all, shared, legs: [seatedLegs.size, standingLegs.size] }));
  });
