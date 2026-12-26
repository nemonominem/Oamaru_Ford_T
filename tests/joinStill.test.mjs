// C-117: the still parts of a building are joined into one mesh per material (src/sim/render/joinStill.ts): nothing moves, nothing is lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { joinStillParts, partsOf } from '../src/sim/render/joinStill.ts';
import { auditCarIntrusions } from '../src/qa/carIntrusionAudit.ts';
import { stubDocument } from './stub-document.mjs';

const stone = new THREE.MeshStandardMaterial();
const iron = new THREE.MeshStandardMaterial();
const lace = new THREE.MeshStandardMaterial({ transparent: true });

/** Every triangle under `root` in world space, with the way it faces: the drawn corners in drawn order. */
function triangles(root) {
  root.updateMatrixWorld(true);
  const out = [];
  const v = [0, 1, 2].map(() => new THREE.Vector3());
  root.traverse((m) => {
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position;
    const uv = m.geometry.attributes.uv;
    const index = m.geometry.index;
    const n = index ? index.count : pos.count;
    const turned = m.matrixWorld.determinant() < 0;
    for (let i = 0; i < n; i += 3) {
      const at = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      if (turned) [at[0], at[1]] = [at[1], at[0]];
      const corners = at.map((c, k) => {
        v[k].fromBufferAttribute(pos, c).applyMatrix4(m.matrixWorld);
        return `${v[k].toArray().map((x) => (Math.round(x * 1000) / 1000 + 0).toFixed(3))}/${uv.getX(c).toFixed(3)},${uv.getY(c).toFixed(3)}`;
      });
      const first = corners.indexOf([...corners].sort()[0]);
      out.push(`${m.material.uuid} ${m.castShadow} ${[0, 1, 2].map((k) => corners[(first + k) % 3]).join(' ')}`);
    }
  });
  return out.sort();
}
const box = (material, x, set) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.5), material);
  m.position.set(x, 1, 0);
  set?.(m);
  return m;
};

function building() {
  const root = new THREE.Group();
  root.position.set(40, 1, -7);
  root.rotation.y = 0.7;
  const wing = new THREE.Group();
  wing.position.x = 5;
  wing.rotation.y = 0.3;
  wing.add(box(stone, 0), box(stone, 2, (m) => m.scale.set(-1, 1, 1)));
  const hand = new THREE.Group();
  hand.userData.moves = true;
  hand.add(box(iron, 0), box(iron, 1));
  root.add(
    box(stone, 0), box(stone, 2, (m) => (m.rotation.z = 0.4)), box(stone, 4, (m) => (m.castShadow = true)),
    box(iron, 0), box(iron, 3), box(lace, 0), box(lace, 1),
    box(stone, 6, (m) => (m.userData.surfaceLabel = 'steps')), box(stone, 8, (m) => (m.visible = false)), hand, wing,
    new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3, 7).toNonIndexed(), iron),
  );
  return root;
}

test('C-117: the joined building has exactly the triangles of its parts, mirrored ones facing the right way', () => {
  const root = building();
  const before = triangles(root);
  const made = joinStillParts(root);
  assert.equal(made.length, 2, 'one mesh of stone, one of iron');
  assert.deepEqual(triangles(root), before);
});

test('C-117: what moves, is walked on, is see-through, hidden or throws a shadow of its own stays by itself', () => {
  const root = building();
  joinStillParts(root);
  const joined = root.children.filter((c) => c.name === 'joined-parts');
  assert.deepEqual(joined.map((j) => partsOf(j).length).sort(), [3, 4]);
  const own = [];
  root.traverse((m) => m.isMesh && m.name !== 'joined-parts' && own.push(m));
  assert.equal(own.length, 7, 'shadow caster, two of lace, steps, hidden part, two on the hand');
  assert.equal(root.children.filter((c) => c.userData.moves)[0].children.length, 2);
});

test('C-117: the audit of things standing in the car still sees each part of a joined building', () => {
  const car = new THREE.Group();
  car.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.8, 3.4).translate(0, 0.9, 0), iron));
  const world = new THREE.Group();
  const house = new THREE.Group();
  // Two posts far apart, the car between them: their common box holds the car, neither post does.
  house.add(box(stone, -5), box(stone, 5));
  world.add(house);
  joinStillParts(house);
  const look = () => auditCarIntrusions(car, [{ name: 'world', object: world }], () => 0).intrusions.length;
  assert.equal(look(), 0);
  car.position.x = 5;
  assert.equal(look(), 1);
});

test('C-206: a street is joined square by square, and its parts still say where the ground is', () => {
  const street = new THREE.Group();
  const flag = (x) => box(stone, x, (m) => (m.userData.surfaceLabel = 'footpath'));
  const parts = [flag(1), flag(9), flag(41), flag(55), flag(130)];
  street.add(...parts);
  const before = triangles(street);
  joinStillParts(street, { tileM: 40, walkedOn: true });
  assert.deepEqual(street.children.map((m) => partsOf(m).length).sort(), [1, 2, 2]);
  assert.deepEqual(triangles(street), before);
  const down = new THREE.Raycaster(new THREE.Vector3(55, 10, 0), new THREE.Vector3(0, -1, 0));
  const [hit] = down.intersectObjects(parts, false);
  assert.equal(hit.object.userData.surfaceLabel, 'footpath');
  assert.ok(Math.abs(hit.point.y - 2) < 1e-6);
});

test("C-205: the player's car joined shows what its parts showed, top up and top down, and its levers still move", async () => {
  const restore = stubDocument();
  try {
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const car = buildFordModelT(false);
    /** Material, corners and place of all that is shown: the sums do not depend on how the triangles are shared out over meshes. */
    const shown = () => {
      car.root.updateMatrixWorld(true);
      const sums = new Map();
      const v = new THREE.Vector3();
      car.root.traverseVisible((m) => {
        if (!m.isMesh || m.isSkinnedMesh) return;
        const { position } = m.geometry.attributes;
        const index = m.geometry.index;
        const key = `${m.material.uuid} ${m.castShadow}`;
        const sum = sums.get(key) ?? [0, 0, 0, 0, 0];
        const n = index ? index.count : position.count;
        sum[0] += n / 3;
        for (let i = 0; i < n; i++) {
          v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(m.matrixWorld);
          sum[1] += v.x;
          sum[2] += v.y;
          sum[3] += v.z;
          sum[4] += v.lengthSq();
        }
        sums.set(key, sum);
      });
      return sums;
    };
    const pose = (n) => {
      car.setTopUp(n % 2 === 1);
      car.pedals.low.rotation.x = -0.35 - n * 0.1;
      car.handCrank.rotation.z = n;
      car.coolingFan.rotation.z = n * 0.7;
      car.sparkLeverPivot.rotation.y = n * 0.3;
      car.throttleLeverPivot.rotation.y = -n * 0.2;
      car.handbrakeLever.rotation.x = n * 0.2;
      car.speedometerNeedle.rotation.z = n * 0.5;
      car.steeringWheel.rotation.z = n * 0.4;
      car.wheelSpinGroups.forEach((w, i) => (w.rotation.x = n + i));
    };
    const meshes = () => {
      let n = 0;
      car.root.traverseVisible((m) => m.isMesh && n++);
      return n;
    };
    const poses = [0, 1, 2, 3];
    const before = poses.map((n) => (pose(n), shown()));
    pose(0);
    const was = meshes();
    car.joinParts();
    assert.ok(meshes() < was - 80, `${was} meshes before, ${meshes()} after`);
    poses.forEach((n) => {
      pose(n);
      const after = shown();
      assert.deepEqual([...after.keys()].sort(), [...before[n].keys()].sort());
      for (const [key, sum] of before[n]) sum.forEach((x, k) => assert.ok(Math.abs(after.get(key)[k] - x) < 0.02, `pose ${n}, ${key}, sum ${k}: ${x} became ${after.get(key)[k]}`));
    });
    assert.equal(car.getSeatAuditRefs().cabMeshes.canopyRoof.visible, true, 'pose 3 has the top up');
    car.dispose();
  } finally {
    restore();
  }
});
