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
    const { RIM_RADIUS } = await import('../src/sim/driverRig.ts');
    const { spokeDistance, HAND_HALF_SPAN, BAND_INNER, BAND_OUTER } = await import('../src/sim/gripPlanner.ts');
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
        // One second per step: any re-grip has finished, so both hands are closed on the rim.
        modelT.updateOccupants(6, 0, rot / 2.2, 1.0 + i, 0, 0, 0);
        modelT.updateOccupants(6, 0, rot / 2.2, 1.5 + i, 0, 0, 0);
        modelT.chassisGroup.updateMatrixWorld(true);
        // Rim frame: the wheel's own matrix (it spins about its local Y; the rim is the RIM_RADIUS circle in XZ).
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
        // The whole posed figure stays inside the tub: out of both side panels (measured from the meshes), above the
        // floor (y 0.50) and out of the front seat back (same envelope as __oamaruQa.seatBoundsAudit).
        const invChassis = new THREE.Matrix4().copy(modelT.chassisGroup.matrixWorld).invert();
        const back = modelT.getSeatAuditRefs().cabMeshes.frontSeatBack;
        const { leftSide, rightSide } = modelT.getSeatAuditRefs().cabMeshes;
        const sidePanels = [leftSide, rightSide].map((m) => {
          m.updateMatrixWorld(true);
          return new THREE.Box3().setFromObject(m).applyMatrix4(invChassis).expandByScalar(-0.001);
        });
        const invBack = new THREE.Matrix4().copy(back.matrix).invert();
        const v = new THREE.Vector3();
        const vb = new THREE.Vector3();
        const toChassis = new THREE.Matrix4();
        drv.figure.traverse((o) => {
          if (!o.isSkinnedMesh) return;
          toChassis.multiplyMatrices(invChassis, o.matrixWorld);
          for (let k = 0; k < o.geometry.attributes.position.count; k++) {
            o.getVertexPosition(k, v).applyMatrix4(toChassis);
            // Body sides: nothing inside either side panel (a sleeve may rest over the top of the right one).
            for (const panel of sidePanels) {
              assert.ok(!panel.containsPoint(v), `${who} ${o.name} through the body side at x ${v.x.toFixed(3)} y ${v.y.toFixed(3)}`);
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
        // Each hand holds where GripPlanner says, in a spoke gap and on its own side of the wheel.
        const angle = (side) => {
          const p = drv.grips[side].getWorldPosition(new THREE.Vector3()).applyMatrix4(invWheel);
          return Math.atan2(p.x, p.z);
        };
        for (const side of ['L', 'R']) {
          const hold = drv.lastHolds[side];
          assert.equal(hold.moving, false);
          const local = angle(side);
          const want = Math.atan2(Math.sin(hold.plane - rot), Math.cos(hold.plane - rot));
          assert.ok(Math.abs(local - want) < 0.02, `${who} ${side} grip at the wrong place on the rim`);
          assert.ok(spokeDistance(local) >= HAND_HALF_SPAN - 0.02, `${who} ${side} hand on a spoke: local ${(local * 57.3).toFixed(1)} plane ${(hold.plane * 57.3).toFixed(1)} rot ${(rot * 57.3).toFixed(1)}`);
          const fromTop = (side === 'L' ? 1 : -1) * hold.plane;
          assert.ok(fromTop >= BAND_INNER - 1e-6 && fromTop <= BAND_OUTER + 1e-6, `${who} ${side} hand off its side`);
        }
      }
      assert.ok(worst < MAX_RIM_ERROR_M && worstAlign > MIN_AXIS_ALIGN);
    }
  } finally {
    restore();
  }
});

// U-057 (Gilles, 18 Dec 2026: "the arms and hands are awful"): the hands sat behind the rim, palms towards the driver,
// with the forearms passing under the spokes. These checks pin down the grip itself, across the whole lock:
//   - the wrist is on the driver's side of the rim plane (the hand holds the rim from his side, knuckles on top);
//   - the knuckles point away from the driver and outward (palm onto the rim, never towards him);
//   - no vertex of the arms mesh (sleeves, cuffs, hands) is inside a spoke;
//   - the angle between forearm and hand axes stays under 125 degrees (a closed fist on a rim, wrist cocked as in a real grip, measures 105-120 here);
//   - the Blender hands are built round the rim's real section (spec gripBarRadius = GRIP_BAR_RADIUS).
test('U-057 hands hold the rim from the driver side, clear of the spokes, across full lock', async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const { GRIP_TUNING } = await import('../src/sim/driverRig.ts');
    const { STEERING_WHEEL, GRIP_BAR_RADIUS, spokeCurve } = await import('../src/sim/steeringWheel.ts');
    const parse = (file) =>
      new Promise((resolve, reject) => {
        const b = readFileSync(join(ROOT, file));
        new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', resolve, reject);
      });
    for (const spec of ['driver-farmer-1914', 'driver-mechanic-1914']) {
      const s = JSON.parse(readFileSync(join(ROOT, `tools/assets/specs/${spec}.json`), 'utf8'));
      assert.ok(Math.abs(s.figure.gripBarRadius - GRIP_BAR_RADIUS) < 2e-4, `${spec} gripBarRadius != GRIP_BAR_RADIUS`);
    }
    // Spoke centrelines, wheel-local, sampled every few millimetres.
    const spokePts = STEERING_WHEEL.spokeAngles.flatMap((a) => spokeCurve(a).getSpacedPoints(60));
    const SPOKE_CLEAR = STEERING_WHEEL.spokeWidth / 2 + 0.002;
    const MAX_LOCK_RAD = 0.56 * 2.2;
    const modelT = buildFordModelT();
    const wheel = modelT.steeringWheel;
    for (const [who, mode, file] of [
      ['player', 'player-driver', 'public/models/driver-farmer-1914.glb'],
      ['arthur', 'arthur-driver', 'public/models/driver-mechanic-1914.glb'],
    ]) {
      const drv = modelT.adoptDriverModel(who, await parse(file));
      modelT.setOccupantMode(mode, false);
      for (let i = 0; i <= 10; i++) {
        const rot = -MAX_LOCK_RAD + (2 * MAX_LOCK_RAD * i) / 10;
        wheel.rotation.y = rot;
        modelT.chassisGroup.updateMatrixWorld(true);
        // Two updates half a second apart: any re-grip the turn started has finished.
        modelT.updateOccupants(0, 0, rot / 2.2, 1 + i, 0, 0, 0);
        modelT.updateOccupants(0, 0, rot / 2.2, 1.5 + i, 0, 0, 0);
        modelT.chassisGroup.updateMatrixWorld(true);
        const invWheel = new THREE.Matrix4().copy(wheel.matrixWorld).invert();
        const at = `${who} at wheel ${((rot * 180) / Math.PI).toFixed(0)} deg`;
        for (const side of ['L', 'R']) {
          const pos = (n) => drv.figure.getObjectByName(n).getWorldPosition(new THREE.Vector3());
          const wrist = pos(`hand_${side}`);
          const wl = wrist.clone().applyMatrix4(invWheel);
          assert.ok(wl.y > 0.012, `${at}: ${side} wrist ${(wl.y * 1000).toFixed(0)} mm from the rim plane, not on the driver's side`);
          assert.ok(drv.lastRoll[side] <= GRIP_TUNING.handRoll + 1e-9 && drv.lastRoll[side] >= GRIP_TUNING.lowRoll - 1e-9);
          const fore = wrist.clone().sub(pos(`forearm_${side}`)).normalize();
          const hand = drv.figure.getObjectByName(`hand_${side}`);
          const knuckles = new THREE.Vector3(0, 1, 0).transformDirection(hand.matrixWorld); // bone axis, wrist -> knuckles
          const bend = (Math.acos(THREE.MathUtils.clamp(fore.dot(knuckles), -1, 1)) * 180) / Math.PI;
          // Knuckles point away from the driver and out towards the rim: the back of the hand is what he sees.
          const kl = knuckles.clone().transformDirection(invWheel);
          const out = new THREE.Vector3(wl.x, 0, wl.z).normalize();
          assert.ok(kl.y < -0.2 && kl.dot(out) > 0.2, `${at}: ${side} hand not over the rim from the driver's side`);
          assert.ok(bend < 125, `${at}: ${side} wrist bent ${bend.toFixed(0)} deg`);
        }
        // Arms mesh (sleeves, cuffs, hands) against the spokes.
        const v = new THREE.Vector3();
        const toWheel = new THREE.Matrix4();
        drv.armsGroup.traverse((o) => {
          if (!o.isSkinnedMesh) return;
          toWheel.multiplyMatrices(invWheel, o.matrixWorld);
          for (let k = 0; k < o.geometry.attributes.position.count; k += 2) {
            o.getVertexPosition(k, v).applyMatrix4(toWheel);
            if (Math.hypot(v.x, v.z) > 0.17 || v.y < -0.05 || v.y > 0.03) continue;
            for (const p of spokePts) {
              assert.ok(v.distanceToSquared(p) > SPOKE_CLEAR * SPOKE_CLEAR, `${at}: ${o.name} vertex inside a spoke at r ${Math.hypot(v.x, v.z).toFixed(3)} y ${v.y.toFixed(3)} angle ${((Math.atan2(v.x, v.z) * 180) / Math.PI).toFixed(0)} spoke pt ${p.toArray().map((c) => c.toFixed(3))}`);
            }
          }
        });
      }
    }
  } finally {
    restore();
  }
});

test('U-057 GripPlanner: hands turn with the wheel near centre, re-grip in a spoke gap past their band', async () => {
  const { GripPlanner, HOME, REGRIP_SECONDS, spokeDistance, HAND_HALF_SPAN, BAND_INNER, BAND_OUTER } = await import(
    '../src/sim/gripPlanner.ts'
  );
  const p = new GripPlanner();
  // Small turns: both hands keep their hold in the wheel's frame (plane angle = home + turn), no re-grip.
  let t = 0;
  for (const deg of [0, 10, 20, 0, -20, -10, 0]) {
    const rot = (deg * Math.PI) / 180;
    const h = p.update(rot, (t += 0.05));
    assert.ok(Math.abs(h.L.plane - (HOME + rot)) < 1e-9 && Math.abs(h.R.plane - (-HOME + rot)) < 1e-9, `turn ${deg}`);
    assert.ok(!h.L.moving && !h.R.moving);
  }
  // A slow full turn each way: at every step either a hand is mid re-grip (lifted, moving) or it is closed on the
  // rim in a gap, on its own side; and each re-grip ends within REGRIP_SECONDS.
  let regrips = 0;
  for (const dir of [1, -1, 1]) {
    for (let i = 0; i <= 60; i++) {
      const rot = (dir * (i / 60) * 71 * Math.PI) / 180;
      const h = p.update(rot, (t += 1 / 30));
      for (const side of ['L', 'R']) {
        const hold = h[side];
        if (hold.moving) {
          assert.ok(hold.lift >= 0 && hold.lift <= 1);
          if (hold.lift > 0.99) regrips++;
          continue;
        }
        assert.equal(hold.lift, 0);
        const local = hold.plane - rot;
        assert.ok(spokeDistance(local) >= HAND_HALF_SPAN - 1e-6, `${side} on a spoke at ${dir * i}`);
        const fromTop = (side === 'L' ? 1 : -1) * hold.plane;
        assert.ok(fromTop >= BAND_INNER - 1e-6 && fromTop <= BAND_OUTER + 1e-6, `${side} off its side at ${dir * i}`);
      }
    }
  }
  assert.ok(regrips > 0, 'a full turn should make the hands re-grip');
  // A jump back in time settles any re-grip at once.
  p.update(1.2, (t += REGRIP_SECONDS / 3));
  const h = p.update(0, 0);
  assert.ok(!h.L.moving && !h.R.moving);
});

// U-057 round 3 (Gilles, 19 Dec, cockpit screenshot): the driver sits back against the seat, so his arms reach
// forward to the rim with the elbows bent, not folded under the wheel; the cockpit eye follows the reclined head.
//   - each shoulder is 35 to 54 cm from its grip (it was 29 to 39 cm sitting upright) (arm reach about 54 cm): the elbow is bent but not folded;
//   - each elbow sits below its shoulder and behind its wrist, and no more than 17 cm inside its shoulder;
//   - the eye is at least 55 cm from the hub and behind the shoulders' plane by no more than the head allows;
//   - with the wheel straight, both hands sit less than 30 degrees below the eye's level line (the cockpit view
//     looks 4 degrees down and reaches 32 degrees either side of that).
test('U-057 round 3 posture: arms reach the rim, eye follows the reclined head, hands in the cockpit view', async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const b = readFileSync(join(ROOT, 'public/models/driver-farmer-1914.glb'));
    const gltf = await new Promise((resolve, reject) =>
      new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', resolve, reject)
    );
    const modelT = buildFordModelT();
    const wheel = modelT.steeringWheel;
    const drv = modelT.adoptDriverModel('player', gltf);
    modelT.setOccupantMode('player-driver', true);
    const inv = () => new THREE.Matrix4().copy(modelT.chassisGroup.matrixWorld).invert();
    const pos = (n) => drv.figure.getObjectByName(n).getWorldPosition(new THREE.Vector3()).applyMatrix4(inv());
    const MAX_LOCK_RAD = 0.56 * 2.2;
    const report = [];
    for (let i = 0; i <= 8; i++) {
      const rot = -MAX_LOCK_RAD + (2 * MAX_LOCK_RAD * i) / 8;
      wheel.rotation.y = rot;
      modelT.chassisGroup.updateMatrixWorld(true);
      modelT.updateOccupants(0, 0, rot / 2.2, 1 + i, 0, 0, 0);
      modelT.updateOccupants(0, 0, rot / 2.2, 1.5 + i, 0, 0, 0);
      modelT.chassisGroup.updateMatrixWorld(true);
      for (const side of ['L', 'R']) {
        const S = pos(`upperarm_${side}`);
        const E = pos(`forearm_${side}`);
        const W = pos(`hand_${side}`);
        const G = drv.grips[side].getWorldPosition(new THREE.Vector3()).applyMatrix4(inv());
        const reach = S.distanceTo(G);
        const inward = side === 'L' ? S.x - E.x : E.x - S.x;
        report.push(`${(rot * 57.3).toFixed(0)} ${side} reach ${reach.toFixed(3)} inward ${inward.toFixed(3)}`);
        const at = `wheel ${(rot * 57.3).toFixed(0)} deg ${side}`;
        assert.ok(reach > 0.35 && reach < 0.54, `${at}: shoulder to grip ${reach.toFixed(3)} m`);
        assert.ok(E.y < S.y && E.z < W.z, `${at}: elbow not below the shoulder and behind the wrist`);
        assert.ok(inward < 0.17, `${at}: elbow ${inward.toFixed(3)} m inside the shoulder`);
      }
    }
    // Straight wheel: eye distance and the hands in view.
    wheel.rotation.y = 0;
    modelT.chassisGroup.updateMatrixWorld(true);
    modelT.updateOccupants(0, 0, 0, 20, 0, 0, 0);
    modelT.updateOccupants(0, 0, 0, 20.5, 0, 0, 0);
    modelT.chassisGroup.updateMatrixWorld(true);
    const eye = drv.eyeInChassis;
    const hub = wheel.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv());
    console.log(`posture: eye ${eye.toArray().map((c) => c.toFixed(3))} hub ${eye.distanceTo(hub).toFixed(3)} m; ${report.join('; ')}`);
    assert.ok(eye.distanceTo(hub) >= 0.55, `eye ${eye.distanceTo(hub).toFixed(3)} m from the hub`);
    assert.ok(eye.z > -0.5, `eye z ${eye.z.toFixed(3)}: behind the seat back`);
    for (const side of ['L', 'R']) {
      const G = drv.grips[side].getWorldPosition(new THREE.Vector3()).applyMatrix4(inv());
      const down = Math.atan2(eye.y - G.y, G.z - eye.z) * 57.3;
      assert.ok(down < 30, `${side} hand ${down.toFixed(1)} deg below the eye line, outside the 32 deg half-view`);
    }
  } finally {
    restore();
  }
});

// U-064 (Gilles, 19 Dec): in the cockpit view the driver has a body. Only what the eye sits inside (head, hat, neck,
// collar) is hidden; the chest, lap, legs and boots stay, never close enough to the eye to be cut by the near plane;
// and looking down nods the eye forward, past the edge of the chest.
test('U-064 cockpit view: the driver sees his own chest, lap, legs and boots, and never the inside of his head', async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const b = readFileSync(join(ROOT, 'public/models/driver-farmer-1914.glb'));
    const gltf = await new Promise((resolve, reject) =>
      new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', resolve, reject)
    );
    const triangles = (root) => {
      let n = 0;
      root.traverse((o) => o.isSkinnedMesh && (n += Math.min(o.geometry.index.count, o.geometry.drawRange.count) / 3));
      return n;
    };
    const before = triangles(gltf.scene);
    const modelT = buildFordModelT();
    const drv = modelT.adoptDriverModel('player', gltf);
    assert.equal(triangles(drv.figure), before, 'splitting off the head must keep every triangle once');

    const drawn = (o) => {
      for (let a = o; a; a = a.parent) if (!a.visible) return false;
      return o.material.colorWrite;
    };
    const NEAR_CORNER = 0.135; // the camera's near plane is 0.12 m ahead of the eye
    modelT.setOccupantMode('player-driver', true);
    modelT.chassisGroup.updateMatrixWorld(true);
    modelT.updateOccupants(0, 0, 0, 1, 0, 0, 0);
    modelT.updateOccupants(0, 0, 0, 2, 0, 0, 0);
    modelT.chassisGroup.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(modelT.chassisGroup.matrixWorld).invert();
    const eyes = [0.61, 0, -0.1, -0.2, -0.3, -0.45, -0.61].map((p) => [p, drv.eyeAt(p, new THREE.Vector3())]);
    const seen = new Set();
    const v = new THREE.Vector3();
    drv.figure.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const bones = o.skeleton.bones;
      const { skinIndex, skinWeight } = o.geometry.attributes;
      for (const k of new Set(o.geometry.index.array)) {
        let best = 0;
        for (let c = 1; c < 4; c++) if (skinWeight.getComponent(k, c) > skinWeight.getComponent(k, best)) best = c;
        const name = bones[skinIndex.getComponent(k, best)].name;
        if (!drawn(o)) continue;
        seen.add(name);
        o.getVertexPosition(k, v).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
        for (const [p, eye] of eyes)
          assert.ok(v.distanceTo(eye) > NEAR_CORNER, `${o.name} (${name}) ${v.distanceTo(eye).toFixed(3)} m from the eye at pitch ${p}`);
      }
    });
    for (const n of ['chest', 'hips', 'thigh_L', 'thigh_R', 'shin_L', 'shin_R', 'foot_L', 'foot_R', 'upperarm_L'])
      assert.ok(seen.has(n), `${n} hidden in the cockpit view`);
    for (const n of ['head', 'neck']) assert.ok(!seen.has(n), `${n} drawn in the cockpit view`);
    drv.bodyGroup.traverse((o) => {
      if (o.isSkinnedMesh && ['shirt', 'tie'].includes(o.material.name)) assert.fail('shirt front drawn in the cockpit view');
    });

    // A level (or raised) gaze keeps the tuned driving eye; the full downward look moves
    // it 5 to 12 cm forward, past the edge of the chest (what is in view then: tools/visual/cockpitshots.mjs).
    assert.ok(drv.eyeAt(0, v).distanceTo(drv.eyeInChassis) < 1e-9 && drv.eyeAt(0.4, v).distanceTo(drv.eyeInChassis) < 1e-9);
    const down = drv.eyeAt(-0.61, new THREE.Vector3());
    assert.ok(down.z - drv.eyeInChassis.z > 0.05 && down.z - drv.eyeInChassis.z < 0.12, `nod ${(down.z - drv.eyeInChassis.z).toFixed(3)} m`);

    // Every other view shows the whole man again.
    modelT.setOccupantMode('player-driver', false);
    drv.figure.traverse((o) => o.isSkinnedMesh && assert.ok(drawn(o), `${o.name} still hidden outside the cockpit`));
  } finally {
    restore();
  }
});
