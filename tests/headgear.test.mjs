// Hats (U-087, src/sim/headgear.ts): everybody who can be in a vehicle has a hat, nobody wears goggles, and no hair comes through.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { HATS, WORN, hairLimit, hatOn, putOnHat } from '../src/sim/headgear.ts';
import { cloneFigure } from '../src/sim/figureClone.ts';
import { COMPANY } from '../src/sim/roster.ts';
import { CARTERS } from '../src/sim/people/carters.ts';
import { RIDERS } from '../src/sim/people/riding.ts';
import { loadGlb } from './loadGlb.mjs';

test('everybody who can hold the wheel or come along has a row', () => {
  for (const row of COMPANY) if (row.kind !== 'dog') assert.ok(WORN[row.figure.model], `${row.id} has no row in WORN`);
  for (const id of ['driver-arthur-1914', 'passenger-lady-1914', 'passenger-schoolboy-1914', 'passenger-captain-1914', 'passenger-sheep-1914']) assert.ok(WORN[id], id);
});

test('motorists, cyclists and carters wear hats and no goggles', () => {
  for (const [id, { dress }] of Object.entries({ ...RIDERS, ...CARTERS })) {
    assert.notEqual(dress.hat, 'none', id);
    assert.ok(!('goggles' in dress), `${id} wears goggles`);
  }
});

for (const [id, worn] of Object.entries(WORN)) {
  if (!('hat' in worn)) continue;
  test(`${id}: the hat sits on the head bone of every copy and no hair comes through it`, async () => {
    const { scene } = await loadGlb(`public/models/${id}.glb`);
    const trianglesOf = (root) => {
      let n = 0;
      root.traverse((o) => o.isSkinnedMesh && (n += o.geometry.index.count / 3));
      return n;
    };
    const bare = trianglesOf(scene);
    putOnHat(id, scene);
    const figure = cloneFigure(scene);
    const skins = [];
    figure.traverse((o) => o.isSkinnedMesh && skins.push(o));
    const hat = hatOn(skins[0]);
    assert.ok(hat && hat.parent.name === 'head');
    const { crownM } = HATS[worn.hat];
    const { half } = worn.fit;
    figure.updateMatrixWorld(true);
    const toHat = hat.matrixWorld.clone().invert();
    const p = new THREE.Vector3();
    let above = 0;
    for (const mesh of skins)
      for (const v of new Set(mesh.geometry.index.array)) {
        mesh.getVertexPosition(v, p).applyMatrix4(mesh.matrixWorld).applyMatrix4(toHat);
        if (p.y < 0.001) continue;
        above++;
        assert.ok(p.y < crownM, `${id}: hair at ${p.y.toFixed(3)} m, crown ${crownM}`);
        const out = Math.hypot(p.x / half[0], p.z / half[1]);
        assert.ok(out < Math.max(hairLimit(p.y, crownM), 0) + 0.02, `${id}: hair stands ${out.toFixed(2)} of the band out at ${p.y.toFixed(3)} m`);
      }
    assert.ok(above > 20, 'the head reaches into the hat');
    const hatTris = hat.geometry.index.count / 3;
    console.log(`${id}: hat ${hatTris} triangles, hair under it gone ${bare - trianglesOf(figure)}`);
    assert.ok(hatTris < 1100);
  });
}
