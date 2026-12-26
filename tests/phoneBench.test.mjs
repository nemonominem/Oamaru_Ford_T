import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { BENCH_STEPS, PLACES, middleMean, resultOf } from '../src/bench/benchPlan.ts';
import { addLoad } from '../src/bench/benchLoad.ts';

test('C-202: each street is measured as it is first and last, so that a phone growing hot shows', () => {
  for (const place of Object.keys(PLACES)) {
    const own = BENCH_STEPS.filter((s) => s.place === place);
    for (const end of [own[0], own.at(-1)]) assert.ok(!end.triangles && !end.calls && !end.pixels, `${place}: ${end.label}`);
  }
});

test('C-202: single hitches drop out, and a clock of whole milliseconds still gives tenths', () => {
  assert.equal(middleMean([10, 10, 10, 10, 10, 10, 10, 10, 10, 400]), 10);
  assert.equal(middleMean([8, 9, 8, 9, 8, 9, 8, 9, 8, 9]), 8.5);
  const r = resultOf(0, { intervals: [20, 20, 20], main: [5, 5, 5], whole: [12, 12, 12] }, { triangles: 1, calls: 1 });
  assert.deepEqual([r.fps, r.mainMs, r.cardMs], [50, 5, 7]);
});

/** A renderer that only counts, with one figure whose shadow shape lies behind its visible one, and one small still thing. */
function stand() {
  const figure = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  figure.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90), 3));
  figure.geometry.setIndex(Array.from({ length: 36 }, (_, i) => i % 30));
  figure.geometry.setDrawRange(0, 30);
  const thing = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const scene = new THREE.Scene().add(figure, thing);
  const camera = new THREE.PerspectiveCamera();
  let drawn;
  const renderer = {
    renderBufferDirect(_c, _s, geo) {
      drawn.calls++;
      drawn.triangles += Math.min(geo.drawRange.count, geo.index.count - geo.drawRange.start) / 3;
    },
  };
  const frame = () => {
    drawn = { calls: 0, triangles: 0 };
    scene.traverse((o) => o.isMesh && renderer.renderBufferDirect(camera, scene, o.geometry, o.material, o, null));
    return drawn;
  };
  return { renderer, scene, frame };
}

test('C-202: the load is what the step says, and comes off again without a trace', () => {
  const stage = stand();
  const own = stage.frame();
  for (const [step, extra] of [
    [{ triangles: 25 }, { calls: 0, triangles: 25 }],
    [{ calls: 7 }, { calls: 7, triangles: 7 * 12 }],
  ]) {
    const takeOff = addLoad(stage, step);
    assert.deepEqual(stage.frame(), { calls: own.calls + extra.calls, triangles: own.triangles + extra.triangles });
    takeOff();
    assert.deepEqual(stage.frame(), own);
  }
});

test('C-202: the test page sends nothing', () => {
  for (const file of readdirSync(new URL('../src/bench/', import.meta.url))) {
    const text = readFileSync(new URL(`../src/bench/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|https?:/, file);
  }
});
