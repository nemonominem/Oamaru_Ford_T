// U-078: the flask stands in the breast pocket of Archie's own model, half out of it, whichever way the model is rebuilt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
import { FLASK, IN_POCKET, putInPocket } from '../src/sim/pocketFlask.ts';

for (const id of Object.keys(IN_POCKET)) {
  test(`${id}: the flask is in the pocket, its foot behind the cloth and its cap in sight`, async () => {
    const { scene } = await loadGlb(`public/models/${id}.glb`);
    putInPocket(id, scene);
    scene.updateMatrixWorld(true);
    const flask = scene.getObjectByName('flask');
    assert.equal(flask.parent.name, 'chest');
    let body;
    scene.traverse((o) => o.isSkinnedMesh && (body = o));
    const cloth = new THREE.Mesh(body.geometry.clone(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    cloth.geometry.computeBoundingSphere();
    cloth.matrixWorld.copy(body.matrixWorld);
    /** How far a point at height y in the middle of the flask's front lies before the jacket, metres. */
    const before = (y, depth) => {
      const p = new THREE.Vector3(0, y, depth).applyMatrix4(flask.matrixWorld);
      const [hit] = new THREE.Raycaster(new THREE.Vector3(p.x, p.y, 1), new THREE.Vector3(0, 0, -1)).intersectObject(cloth);
      return p.z - hit.point.z;
    };
    const foot = FLASK[0], top = FLASK.at(-1);
    assert.ok(before(foot.y, foot.half[1]) < 0.002, `foot ${before(foot.y, foot.half[1]).toFixed(3)} m before the cloth`);
    const cap = before(top.y, 0);
    assert.ok(cap > -0.002 && cap < 0.02, `cap ${cap.toFixed(3)} m before the cloth`);
  });
}
