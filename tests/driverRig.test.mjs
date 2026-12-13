// U-035: the skinned drivers built by the Blender pipeline (public/models/driver-*.glb) must hold the steering
// rim with both hands across the whole steering range. Loads the committed GLBs in Node, swaps them into the
// Model T exactly as the game does when the files load, turns the wheel from full left to full right and
// measures, for each hand, the grip bone (the centre of the bar the closed hand is modelled round) against the
// rim centreline computed from the wheel itself, and the grip axis against the rim tangent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;

function stubDocument() {
  const ctx = new Proxy(
    {},
    {
      get: (_t, k) => {
        if (k === 'measureText') return (s) => ({ width: String(s).length * 8 });
        if (k === 'getImageData' || k === 'createImageData')
          return (a, b, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, (w || a) * (h || b)) * 4) });
        if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
        return () => {};
      },
      set: () => true,
    }
  );
  const canvas = () => ({ width: 128, height: 128, style: {}, getContext: () => ctx });
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: { createElement: (tag) => (tag === 'canvas' ? canvas() : {}) },
  });
  return () => {
    if (prev) Object.defineProperty(globalThis, 'document', prev);
    else delete globalThis.document;
  };
}

test('U-035 skinned driver and Arthur keep both hands on the rim from full left to full right lock', async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const { RIM_RADIUS, gripAngle } = await import('../src/sim/driverRig.ts');
    const parse = (file) =>
      new Promise((resolve, reject) => {
        const b = readFileSync(join(ROOT, file));
        new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', resolve, reject);
      });

    const MAX_RIM_ERROR_M = 0.005; // grip centre within 5 mm of the rim centreline
    const MIN_AXIS_ALIGN = 0.97; // grip axis within ~14 degrees of the rim tangent
    const MAX_LOCK_RAD = 0.56 * 2.2; // physics maxSteer x viewport wheel ratio (about 70 degrees)

    const modelT = buildFordModelT();
    const wheel = modelT.steeringWheel;
    for (const [who, mode, file] of [
      ['player', 'player-driver', 'public/models/driver-farmer-1914.glb'],
      ['arthur', 'arthur-driver', 'public/models/driver-mechanic-1914.glb'],
    ]) {
      const drv = modelT.adoptDriverModel(who, await parse(file));
      modelT.setOccupantMode(mode, false);
      const rig = who === 'player' ? modelT.driverRig : modelT.arthurDriverRig;
      assert.equal(rig.skinned, drv, `${who}: rig should now drive the skinned figure`);
      let worst = 0;
      let worstAlign = 1;
      for (let i = 0; i <= 14; i++) {
        const rot = -MAX_LOCK_RAD + (2 * MAX_LOCK_RAD * i) / 14;
        wheel.rotation.y = rot;
        modelT.chassisGroup.updateMatrixWorld(true);
        modelT.updateOccupants(6, 0, rot / 2.2, 1.0 + i * 0.1, 0, 0, 0);
        modelT.chassisGroup.updateMatrixWorld(true);
        // Rim frame: the wheel's own matrix (it spins about its local Y; the rim is the r = 0.19 circle in XZ).
        const invWheel = new THREE.Matrix4().copy(wheel.matrixWorld).invert();
        for (const side of ['L', 'R']) {
          const grip = drv.grips[side];
          const p = grip.getWorldPosition(new THREE.Vector3()).applyMatrix4(invWheel);
          const radial = Math.hypot(p.x, p.z);
          const err = Math.hypot(radial - RIM_RADIUS, p.y);
          const axis = new THREE.Vector3(0, 1, 0).transformDirection(grip.matrixWorld).transformDirection(invWheel);
          const tangent = new THREE.Vector3(p.z, 0, -p.x).normalize();
          const align = Math.abs(axis.dot(tangent));
          worst = Math.max(worst, err);
          worstAlign = Math.min(worstAlign, align);
          assert.ok(
            err <= MAX_RIM_ERROR_M,
            `${who} ${side} hand ${(err * 1000).toFixed(1)} mm off the rim at wheel ${((rot * 180) / Math.PI).toFixed(0)} deg`
          );
          assert.ok(align >= MIN_AXIS_ALIGN, `${who} ${side} grip not along the rim (|cos| ${align.toFixed(3)})`);
          // Left hand on the driver's left (+X) half of the wheel at the centre position.
          if (Math.abs(rot) < 1e-6) assert.ok(side === 'L' ? p.x > 0.1 : p.x < -0.1, `${who} ${side} hand on wrong side`);
        }
        // The whole posed figure stays inside the tub: right body side (x -0.46 between y 0.49 and 1.25), above the
        // floor (y 0.50) and out of the front seat back (same envelope as __oamaruQa.seatBoundsAudit).
        const invChassis = new THREE.Matrix4().copy(modelT.chassisGroup.matrixWorld).invert();
        const back = modelT.getSeatAuditRefs().cabMeshes.frontSeatBack;
        const invBack = new THREE.Matrix4().copy(back.matrix).invert();
        const v = new THREE.Vector3();
        const vb = new THREE.Vector3();
        const toChassis = new THREE.Matrix4();
        drv.figure.traverse((o) => {
          if (!o.isSkinnedMesh) return;
          toChassis.multiplyMatrices(invChassis, o.matrixWorld);
          for (let k = 0; k < o.geometry.attributes.position.count; k++) {
            o.getVertexPosition(k, v).applyMatrix4(toChassis);
            if (v.y >= 0.49 && v.y <= 1.25 && v.z >= -1.33 && v.z <= 0.29) {
              assert.ok(v.x >= -0.461 && v.x <= 0.461, `${who} ${o.name} through the body side at x ${v.x.toFixed(3)}`);
            }
            if (Math.abs(v.x) <= 0.48 && v.z >= -1.345 && v.z <= 0.305) {
              assert.ok(v.y >= 0.499, `${who} ${o.name} through the floor at y ${v.y.toFixed(3)}`);
            }
            vb.copy(v).applyMatrix4(invBack);
            if (Math.abs(vb.x) <= 0.46 && Math.abs(vb.y) <= 0.21 && vb.z > -0.25) {
              assert.ok(vb.z >= 0.069, `${who} ${o.name} into the seat back by ${((0.07 - vb.z) * 1000).toFixed(0)} mm`);
            }
          }
        });
        // The hands turn with the wheel: their wheel-local angles do not change.
        const angle = (side) => {
          const p = drv.grips[side].getWorldPosition(new THREE.Vector3()).applyMatrix4(invWheel);
          return Math.atan2(p.x, p.z);
        };
        // gripAngle is measured in the non-spinning wheel plane; wheel-local angle = gripAngle - rot.
        for (const side of ['L', 'R']) {
          const want = gripAngle(side, rot) - rot;
          assert.ok(Math.abs(angle(side) - want) < 0.02, `${who} ${side} grip at the wrong place on the rim`);
          if (Math.abs(rot) <= (20 * Math.PI) / 180) {
            const base = ((side === 'L' ? 55 : -55) * Math.PI) / 180;
            assert.ok(Math.abs(angle(side) - base) < 0.02, `${who} ${side} grip should not slide within 20 deg of turn`);
          }
        }
      }
      assert.ok(worst < MAX_RIM_ERROR_M && worstAlign > MIN_AXIS_ALIGN);
    }
  } finally {
    restore();
  }
});
