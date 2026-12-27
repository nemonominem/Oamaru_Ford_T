// Windscreens join (C-222): Gilles saw the bars of the bus's screen stop short of the uprights. On what is drawn, not on the tables:
// a line of sight on every bar, right into the upright at both ends, and at both ends of every brace, meets metal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './setup-node.mjs';
import { stubDocument } from './stub-document.mjs';

stubDocument();

const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
const { createVehicleRig } = await import('../src/sim/vehicles/vehicleRig.ts');
const { BUS } = await import('../src/sim/vehicles/searleBus.ts');
const { FORD } = await import('../src/sim/vehicles/fordTable.ts');
const { BUICK } = await import('../src/sim/vehicles/buickTable.ts');
const { createBuickModel } = await import('../src/sim/vehicles/buick25.ts');

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Everything solid of a vehicle: panes are looked through. */
function solids(root) {
  root.updateMatrixWorld(true);
  const out = [];
  root.traverseVisible((o) => {
    if (o.isMesh && !o.isSkinnedMesh && !o.material.transparent) out.push(o);
  });
  for (const o of out) if (o.material.side !== undefined) o.material.side = THREE.DoubleSide;
  return out;
}
/** Is there metal at this place of the screen, seen from straight ahead? */
function metalAt(meshes, p, within = 0.03) {
  const ray = new THREE.Raycaster(V(p.x, p.y, p.z + within), V(0, 0, -1), 0, within * 2);
  return ray.intersectObjects(meshes, false).length > 0;
}
function joined(name, meshes, { z, half, bars, sides }) {
  const gaps = [];
  for (const y of bars) for (let x = -half; x <= half + 1e-6; x += half / 200) if (!metalAt(meshes, V(x, y[0], y[1]))) gaps.push(`bar at ${y[0]} m, x ${x.toFixed(3)}`);
  for (const [from, to] of sides)
    for (const s of [-1, 1]) for (let k = 0; k <= 60; k++) {
      const p = from.clone().lerp(to, k / 60);
      if (!metalAt(meshes, V(s * p.x, p.y, p.z))) gaps.push(`side ${s} at ${p.y.toFixed(3)} m`);
    }
  assert.deepEqual(gaps.slice(0, 6), [], `${name}: ${gaps.length} places without metal`);
}

const ford = buildFordModelT(true);
const rig = createVehicleRig(ford, true);

test("the bus's bars run into the uprights, its braces from the bar to the frame, and the roof stands on its posts", () => {
  rig.show('searle-bus');
  const meshes = solids(rig.body().group);
  const { z, halfWidth: half, foot, bar, top, stayFoot } = BUS.screen;
  joined('bus', meshes, { half, bars: [[bar, z]], sides: [[V(half, foot + 0.06, z), V(half, top - 0.06, z)], [V(half, bar, z), V(half, bar, z).lerp(V(...stayFoot), 0.35)]] });
  joined('bus, foot and top', meshes, { half: half - 0.06, bars: [[foot, z], [top, z]], sides: [] });
  // Bonnet and lamps cross the brace's lower half in this view: its foot is held by the table, on the frame.
  assert.ok(Math.abs(stayFoot[1] - (BUS.frame.y + BUS.frame.height / 2)) < 0.01 && Math.abs(stayFoot[0] - BUS.frame.halfWidth) < 0.05, 'the brace ends on the frame');
  // Each roof post from the cowl to the canvas.
  const { line } = BUS.roofPosts;
  joined('roof posts', meshes, { half, bars: [], sides: line.slice(1).map((p, i) => [V(...p), V(...line[i])]) });
  const [x, y, at] = line[0];
  for (const s of [-1, 1]) {
    const canvas = new THREE.Raycaster(V(s * x, y - 0.06, at + 0.02), V(0, 1, 0), 0, 0.12).intersectObjects(meshes, false)[0];
    assert.ok(canvas, 'the post ends in the canvas');
  }
});

for (const up of [false, true])
  test(`the Ford's frame is closed, hood ${up ? 'up' : 'down'}`, () => {
    rig.show('model-t');
    ford.setTopUp(up);
    const { half, foot, bar, top, tube } = FORD.screen;
    const at = ([z, y]) => V(half, y, z);
    const upper = [bar[0], top - tube];
    joined('Ford', solids(ford.root), { half, bars: [[bar[1], bar[0]]], sides: [[at([foot[0] - 0.02, foot[1] + 0.05]), at(bar)], [at(bar), at([upper[0], upper[1] - 0.05])]] });
    joined('Ford, foot and top', solids(ford.root), { half: half - 0.05, bars: [[foot[1], foot[0]], [upper[1], upper[0]]], sides: [] });
    if (!up) return;
    // The iron that holds the hood runs from its front bow to the frame.
    const { hoodUp } = FORD;
    joined("Ford's hood iron", solids(ford.root), { half, bars: [], sides: [[V(half, top - 0.02, bar[0]), V(hoodUp.half - 0.03, hoodUp.line[0][1] - 0.06, hoodUp.line[0][0])]] });
  });

test("the other motorists' Buick: bars, uprights and braces", () => {
  const car = createBuickModel((x) => x, new THREE.MeshStandardMaterial()).car('blue', 'down');
  const { z, half, bar, foot, top, stay } = BUICK.screen;
  joined('Buick', solids(car.group), { half, bars: [[bar, z]], sides: [[V(half, foot + 0.06, z), V(half, top - 0.07, z)], [V(half, bar + 0.02, z), V(...stay)]] });
});
