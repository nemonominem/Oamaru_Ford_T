// U-086: the people in the car are fetched first, and nobody sees a code-built stand-in while its model is on its way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const asked = [];
const answers = new Map();
globalThis.window = {};
globalThis.fetch = (url) => {
  asked.push(url.replace(/^.*models\/|\.glb$/g, ''));
  return new Promise((resolve) => answers.set(asked.at(-1), resolve));
};
const { bringForward, firstModelsSettled, loadModel, showWith, standInFor, modelsPending } = await import('../src/sim/assetModels.ts');
const { firstFigures } = await import('../src/sim/roster.ts');
const settle = () => new Promise((r) => setTimeout(r, 5));
const seen = (o) => o.layers.test(new THREE.PerspectiveCamera().layers);

test('the first figures one after the other, then the others in their order; a stand-in shows only when its model cannot be had', async () => {
  const people = firstFigures('gilles');
  assert.deepEqual(people, ['driver-gilles-1914', 'driver-arthur-1914', 'passenger-amanda-1914']);
  const group = new THREE.Group();
  const mesh = new THREE.Mesh();
  group.add(mesh);
  bringForward(people, ['horse-draught-1914']);
  for (const id of ['dog-bibi', 'horse-draught-1914']) loadModel(id).catch(() => undefined);
  const show = standInFor('dog-bibi', group);
  await settle();
  assert.deepEqual(asked, people.slice(0, 1));
  assert.equal(seen(mesh), false);
  assert.equal(group.visible, true, 'visible stays the caller’s');

  let settled = false;
  firstModelsSettled().then(() => (settled = true));
  for (let i = 0; i < 5; i++) {
    if (i < 2) assert.equal(settled, false);
    if (i < asked.length) answers.get(asked[i])({ ok: false, status: 404 });
    await settle();
  }
  assert.deepEqual(asked, [...people, 'horse-draught-1914', 'dog-bibi']);
  assert.equal(modelsPending(), 0);
  assert.equal(seen(mesh), true, 'no model to be had: the stand-in after all');
  assert.equal(typeof show, 'function');

  globalThis.fetch = async (url) => new Response(readFileSync(new URL(`../public/${url.replace(/^\//, '')}`, import.meta.url)));
  const cart = new THREE.Mesh();
  showWith('animal-cat-1914', cart);
  assert.equal(seen(cart), false);
  await loadModel('animal-cat-1914').catch(() => undefined);
  await settle();
  assert.equal(seen(cart), true, 'the cart comes into sight with its horse');

  const late = new THREE.Mesh();
  standInFor('dog-bibi', late);
  assert.equal(seen(late), true);
});
