// U-035: the skinned drivers built by the Blender pipeline (public/models/driver-*.glb) must hold the steering
// rim with both hands across the whole steering range. Loads the committed GLBs in Node, swaps them into the
// Model T exactly as the game does when the files load, turns the wheel from full left to full right and
// measures, for each hand, the grip bone (the centre of the bar the closed hand is modelled round) against the
// rim centreline computed from the wheel itself, and the grip axis against the rim tangent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stubDocument } from './stub-document.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGlb } from './loadGlb.mjs';
import { DRIVERS } from '../src/sim/roster.ts';
import { VEHICLE_SPECS } from '../src/sim/vehicles/vehicleSpecs.ts';
import { DRIVER_POSTURE } from '../src/sim/driverRig.ts';

/** Everybody who can be chosen at the start (U-075) keeps the rules of the seat. */
const PLAYERS = DRIVERS.map((row) => row.figure.model);

const ROOT = new URL('..', import.meta.url).pathname;

test('U-035 skinned driver and Arthur keep both hands on the rim from full left to full right lock', async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const { RIM_RADIUS } = await import('../src/sim/driverRig.ts');
    const { spokeDistance, HAND_HALF_SPAN, BAND_INNER, BAND_OUTER } = await import('../src/sim/gripPlanner.ts');

    const MAX_RIM_ERROR_M = 0.005; // grip centre within 5 mm of the rim centreline
    const MIN_AXIS_ALIGN = 0.97; // grip axis within ~14 degrees of the rim tangent
    const MAX_LOCK_RAD = 0.56 * 2.2; // physics maxSteer x viewport wheel ratio (about 70 degrees)

    const modelT = buildFordModelT();
    const wheel = modelT.steeringWheel;
    for (const [who, mode, file] of [
      ...PLAYERS.map((id) => ['player', 'player-driver', `public/models/${id}.glb`]),
      ['arthur', 'arthur-driver', 'public/models/driver-arthur-1914.glb'],
    ]) {
      const drv = modelT.adoptDriverModel(who, await loadGlb(file));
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
              assert.ok(vb.z >= 0.069, `${who} ${o.name} into the seat back by ${((0.07 - vb.z) * 1000).toFixed(0)} mm at x ${v.x.toFixed(2)} y ${v.y.toFixed(2)}`);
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
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const { GRIP_TUNING } = await import('../src/sim/driverRig.ts');
    const { STEERING_WHEEL, GRIP_BAR_RADIUS, spokeCurve } = await import('../src/sim/steeringWheel.ts');
    for (const spec of [...PLAYERS, 'driver-arthur-1914']) {
      const s = JSON.parse(readFileSync(join(ROOT, `tools/assets/specs/${spec}.json`), 'utf8'));
      const { gripBarRadius } = s.organic.driver;
      assert.ok(Math.abs(gripBarRadius - GRIP_BAR_RADIUS) < 2e-4, `${spec} gripBarRadius != GRIP_BAR_RADIUS`);
    }
    // Spoke centrelines, wheel-local, sampled every few millimetres.
    const spokePts = STEERING_WHEEL.spokeAngles.flatMap((a) => spokeCurve(a).getSpacedPoints(60));
    const SPOKE_CLEAR = STEERING_WHEEL.spokeWidth / 2 + 0.002;
    const MAX_LOCK_RAD = 0.56 * 2.2;
    const modelT = buildFordModelT();
    const wheel = modelT.steeringWheel;
    for (const [who, mode, file] of [
      ...PLAYERS.map((id) => ['player', 'player-driver', `public/models/${id}.glb`]),
      ['arthur', 'arthur-driver', 'public/models/driver-arthur-1914.glb'],
    ]) {
      const drv = modelT.adoptDriverModel(who, await loadGlb(file));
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
          const { high: most, low: least } = GRIP_TUNING.ownHand;
          assert.ok(drv.lastRoll[side] <= most + 1e-9 && drv.lastRoll[side] >= least - 1e-9);
          const fore = wrist.clone().sub(pos(`forearm_${side}`)).normalize();
          const hand = drv.figure.getObjectByName(`hand_${side}`);
          const knuckles = new THREE.Vector3(0, 1, 0).transformDirection(hand.matrixWorld); // bone axis, wrist -> knuckles
          const bend = (Math.acos(THREE.MathUtils.clamp(fore.dot(knuckles), -1, 1)) * 180) / Math.PI;
          // Knuckles point away from the driver and out towards the rim: the back of the hand is what he sees.
          const kl = knuckles.clone().transformDirection(invWheel);
          const out = new THREE.Vector3(wl.x, 0, wl.z).normalize();
          // A hand with its own fingers may hold the rim from outside (ownHand.low).
          assert.ok(kl.y < -0.2 && kl.dot(out) > -0.45, `${at}: ${side} hand not over the rim from the driver's side`);
          assert.ok(bend < 125, `${at}: ${side} wrist bent ${bend.toFixed(0)} deg`);
        }
        // Arms mesh (sleeves, cuffs, hands) against the spokes.
        const v = new THREE.Vector3();
        const toWheel = new THREE.Matrix4();
        // The player's arms are part of his body: his thighs under the wheel come nowhere near the spokes.
        drv.figure.traverse((o) => {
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
for (const id of PLAYERS)
test(`U-057 round 3 posture: arms reach the rim, eye follows the reclined head, hands in the cockpit view (${id})`, async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const gltf = await loadGlb(`public/models/${id}.glb`);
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
        // At the far end of the lock his shoulder comes along (SHOULDER_REACH): at 0.58 his elbow is still bent by 30 degrees.
        assert.ok(reach > 0.35 && reach < 0.58, `${at}: shoulder to grip ${reach.toFixed(3)} m`);
        assert.ok(E.y < S.y + 0.01 && E.z < W.z, `${at}: elbow not below the shoulder and behind the wrist`);
        assert.ok(inward < 0.17, `${at}: elbow ${inward.toFixed(3)} m inside the shoulder`);
      }
    }
    // Straight wheel: eye distance and the hands in view.
    wheel.rotation.y = 0;
    modelT.chassisGroup.updateMatrixWorld(true);
    modelT.updateOccupants(0, 0, 0, 20, 0, 0, 0);
    modelT.updateOccupants(0, 0, 0, 20.5, 0, 0, 0);
    modelT.chassisGroup.updateMatrixWorld(true);
    const eye = drv.eyeInCab;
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
const SEATED_TRIANGLES_MAX = 9900;
for (const id of PLAYERS)
test(`U-064 cockpit view: the driver sees his own chest, lap, legs and boots, and never the inside of his head (${id})`, async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const gltf = await loadGlb(`public/models/${id}.glb`);
    const triangles = (root) => {
      let n = 0;
      root.traverse((o) => o.isSkinnedMesh && (n += Math.min(o.geometry.index.count, o.geometry.drawRange.count) / 3));
      return n;
    };
    // The file holds two lower bodies, one that stands and one that sits (U-074); the seated man keeps his own and nothing else.
    const { settleShape } = await import('../src/sim/seatedShape.ts');
    const sitting = (await loadGlb(`public/models/${id}.glb`)).scene;
    settleShape(sitting, true);
    const before = triangles(sitting);
    assert.ok(before < triangles(gltf.scene) - 900 && before < SEATED_TRIANGLES_MAX, `${before} triangles drawn for the seated driver`);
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
    const inv = new THREE.Matrix4().copy(modelT.cab.matrixWorld).invert();
    const LOOKS = [0.61, 0, -0.1, -0.2, -0.3, -0.45, -0.61].flatMap((p) => [-1.83, -0.9, 0, 0.9, 1.83].map((y) => [p, y])); // as far as the game lets a head go
    const eyes = LOOKS.map(([p, y]) => [p, y, drv.eyeAt(p, y, new THREE.Vector3())]);
    const p4 = new THREE.Vector4();
    /** Whether a point of the cab lies inside the picture's four edges, however near the eye it is. */
    const inPicture = (p, y, eye, aspect, point) => {
      const key = `${p} ${y} ${aspect}`;
      if (!cameras.has(key)) {
        const portrait = THREE.MathUtils.clamp((1 - aspect) / 0.5, 0, 1);
        const camera = new THREE.PerspectiveCamera(DRIVER_POSTURE.lens.fov + portrait * DRIVER_POSTURE.lens.portrait, aspect, 0.12, 50);
        camera.position.copy(eye);
        camera.lookAt(new THREE.Vector3(0, -1, 14).applyEuler(new THREE.Euler(-p, y, 0, 'YXZ')).add(eye));
        camera.updateMatrixWorld(true);
        cameras.set(key, camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
      }
      p4.set(point.x, point.y, point.z, 1).applyMatrix4(cameras.get(key));
      return p4.w > 0 && Math.max(Math.abs(p4.x), Math.abs(p4.y)) < p4.w;
    };
    const cameras = new Map();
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
        for (const [p, y, eye] of eyes)
          assert.ok(v.distanceTo(eye) > NEAR_CORNER || !inPicture(p, y, eye, 16 / 9, v), `${o.name} (${name}) ${v.distanceTo(eye).toFixed(3)} m from the eye at pitch ${p}, yaw ${y}`);
      }
    });
    for (const n of ['chest', 'hips', 'thigh_L', 'thigh_R', 'shin_L', 'shin_R', 'foot_L', 'foot_R', 'upperarm_L'])
      assert.ok(seen.has(n), `${n} hidden in the cockpit view`);
    for (const n of ['head', 'neck']) assert.ok(!seen.has(n), `${n} drawn in the cockpit view`);
    drv.bodyGroup.traverse((o) => {
      if (o.isSkinnedMesh && ['shirt', 'tie'].includes(o.material.name)) assert.fail('shirt front drawn in the cockpit view');
    });

    // Where head and neck are cut off, the skin ends in an open edge: whatever the look, on a wide screen or a tall phone, in the Ford or on the
    // lower seat of the bus, no point of that edge is in the picture (U-092; pictures: tools/visual/ownviewshots.mjs).
    for (const head of drv.headParts) {
      assert.ok(head.visible && head.castShadow && !head.material.colorWrite, 'the hidden head throws its shadow');
      const body = drv.bodyGroup.children.find((o) => `${o.name}_head` === head.name);
      if (!body) continue;
      // By place, not by number: a vertex on a seam of the picture is in the file more than once.
      const place = (k) => ['getX', 'getY', 'getZ'].map((g) => body.geometry.attributes.position[g](k).toFixed(4)).join();
      const cut = new Set([...new Set(head.geometry.index.array)].map(place));
      const edge = [...new Set(body.geometry.index.array)].filter((k) => cut.has(place(k)));
      assert.ok(edge.length >= 10, `${body.name}: no cut found`);
      for (const { sitUp } of Object.values(VEHICLE_SPECS))
        for (const k of edge) {
          body.getVertexPosition(k, v).applyMatrix4(body.matrixWorld).applyMatrix4(inv);
          v.y += sitUp - VEHICLE_SPECS['model-t'].sitUp;
          for (const aspect of [16 / 9, 420 / 800])
            for (const [p, y, eye] of eyes)
              assert.ok(!inPicture(p, y, eye, aspect, v), `the cut neck is in the picture at pitch ${p}, yaw ${y}, ${aspect > 1 ? 'wide' : 'tall'} screen`);
        }
    }

    // A level (or raised) gaze keeps the tuned driving eye; the full downward look carries it 8 to 20 cm the way he looks.
    assert.ok(drv.eyeAt(0, 1, v).distanceTo(drv.eyeInCab) < 1e-9 && drv.eyeAt(0.4, 0, v).distanceTo(drv.eyeInCab) < 1e-9);
    for (const [yaw, axis, sign] of [[0, 'z', 1], [Math.PI / 2, 'x', 1], [-Math.PI / 2, 'x', -1]]) {
      const carried = sign * (drv.eyeAt(-0.61, yaw, new THREE.Vector3())[axis] - drv.eyeInCab[axis]);
      assert.ok(carried > 0.08 && carried < 0.2, `nod ${carried.toFixed(3)} m at yaw ${yaw.toFixed(1)}`);
    }

    // Every other view shows the whole man again.
    modelT.setOccupantMode('player-driver', false);
    drv.figure.traverse((o) => o.isSkinnedMesh && assert.ok(drawn(o), `${o.name} still hidden outside the cockpit`));
  } finally {
    restore();
  }
});

// U-074 (Gilles, 25 Dec 2026: "Forearms and hands on the wheel are not correct. Forearm is basic cylinder with weird hands
// dropping down from it"): his arms are his own mesh with bones in the fingers (tools/assets/builders/organic_arms.py). Across the whole lock:
//   - sleeve, cuff and hand are one mesh with the coat, and no edge is pulled more than the outside of a bent elbow needs (4 to 5 cm);
//   - the sleeve keeps its girth round the bent elbow (18 Dec: "like a fold in a balloon");
//   - the wrist bends less than 50 degrees, the hand turns about the forearm less than 90, the elbow is bent but not folded;
//   - every finger and the thumb touch the rim, and none goes into it further than flesh gives.
// Least bend of the elbow and most turn of the hand, degrees: a woman of 1.62 m on the same seat reaches further with her shorter arms than a man of 1.78 m; Arthur's thick fingers close best with the hand turned a little further.
for (const [id, leastBend, mostTurn] of [['driver-gilles-1914', 25, 90], ['passenger-amanda-1914', 15, 98], ['driver-arthur-1914', 25, 98]])
test(`U-074 a driver's own arms and hands: fingers on the rim, wrist in its range, a sleeve that bends without folding (${id})`, async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const { RIM_RADIUS } = await import('../src/sim/driverRig.ts');
    const { STEERING_WHEEL } = await import('../src/sim/steeringWheel.ts');
    const DEG = 180 / Math.PI;
    const MAX_LOCK_RAD = 0.56 * 2.2;
    const modelT = buildFordModelT();
    const wheel = modelT.steeringWheel;
    const drv = modelT.adoptDriverModel('player', await loadGlb(`public/models/${id}.glb`));
    modelT.setOccupantMode('player-driver', false);
    const meshes = [];
    drv.figure.traverse((o) => o.isSkinnedMesh && meshes.push(o));
    assert.ok(meshes.every((m) => m.material.name === meshes[0].material.name), 'one material: arms and coat are one surface');
    const mesh = meshes.find((m) => m.name === 'body');
    const names = mesh.skeleton.bones.map((b) => b.name);
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const weightOn = (v, re) => [0, 1, 2, 3].reduce((w, c) => w + (re.test(names[skinIndex.getComponent(v, c)]) ? skinWeight.getComponent(v, c) : 0), 0);
    const all = Array.from({ length: position.count }, (_, i) => i);
    const DIGITS = ['index', 'middle', 'ring', 'pinky', 'thumb'];
    const digit = {};
    const sleeve = {};
    for (const side of ['L', 'R']) {
      // Middle and end of each finger: the knuckle end belongs to the back of the hand.
      for (const d of DIGITS) digit[d + side] = all.filter((v) => weightOn(v, new RegExp(`^${d}[23]_${side}$`)) > 0.7);
      sleeve[side] = new Set(all.filter((v) => weightOn(v, new RegExp(`^(upperarm|elbow|forearm|twist|cuff|hand|${DIGITS.join('|')}).*_${side}$`)) > 0.95));
    }
    const rest = all.map((i) => new THREE.Vector3().fromBufferAttribute(position, i).multiplyScalar(0.9)); // he sits at 0.9 of his size
    const index = mesh.geometry.index.array;
    /** The girth of a sleeve cut square across at a joint: the total length of the cut. */
    const girth = (points, side, at, along) => {
      let sum = 0;
      for (let i = 0; i < index.length; i += 3) {
        const tri = [index[i], index[i + 1], index[i + 2]];
        if (!tri.every((v) => sleeve[side].has(v))) continue;
        const cut = [];
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
          const [pa, pb] = [points[tri[a]], points[tri[b]]];
          const [da, db] = [pa.clone().sub(at).dot(along), pb.clone().sub(at).dot(along)];
          if (da * db < 0) cut.push(pa.clone().lerp(pb, da / (da - db)));
        }
        if (cut.length === 2) sum += cut[0].distanceTo(cut[1]);
      }
      return sum;
    };
    const boneRest = (name) => new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[names.indexOf(name)].clone().invert()).multiplyScalar(0.9);
    const square = (s, e, w) => e.clone().sub(s).normalize().add(w.clone().sub(e).normalize()).normalize();
    const seen = { wrist: 0, turn: 0, elbow: [180, 0], girth: 9, stretch: 0, gap: [9, -9] };
    for (let i = 0; i <= 14; i++) {
      const rot = -MAX_LOCK_RAD + (2 * MAX_LOCK_RAD * i) / 14;
      wheel.rotation.y = rot;
      modelT.chassisGroup.updateMatrixWorld(true);
      for (const t of [1 + i, 1.5 + i]) modelT.updateOccupants(0, 0, rot / 2.2, t, 0, 0, 0);
      modelT.chassisGroup.updateMatrixWorld(true);
      const posed = all.map((v) => mesh.getVertexPosition(v, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
      const toWheel = new THREE.Matrix4().copy(wheel.matrixWorld).invert();
      for (const side of ['L', 'R']) {
        const at = `wheel ${(rot * DEG).toFixed(0)} deg ${side}`;
        const bone = (n) => drv.figure.getObjectByName(`${n}_${side}`);
        const [S, E, W] = ['upperarm', 'forearm', 'hand'].map((n) => bone(n).getWorldPosition(new THREE.Vector3()));
        const fore = W.clone().sub(E);
        const elbow = E.clone().sub(S).angleTo(fore) * DEG;
        const wrist = fore.angleTo(new THREE.Vector3(0, 1, 0).transformDirection(bone('hand').matrixWorld)) * DEG;
        const q = (n) => bone(n).getWorldQuaternion(new THREE.Quaternion());
        const turn = q('forearm').angleTo(q('cuff')) * DEG;
        seen.wrist = Math.max(seen.wrist, wrist);
        seen.turn = Math.max(seen.turn, turn);
        seen.elbow = [Math.min(seen.elbow[0], elbow), Math.max(seen.elbow[1], elbow)];
        assert.ok(wrist < 50, `${at}: wrist bent ${wrist.toFixed(0)} deg`);
        assert.ok(turn < mostTurn, `${at}: hand turned ${turn.toFixed(0)} deg about the forearm`);
        assert.ok(elbow > leastBend && elbow < 110, `${at}: elbow bent ${elbow.toFixed(0)} deg`);
        const [rS, rE, rW] = ['upperarm', 'forearm', 'hand'].map((n) => boneRest(`${n}_${side}`));
        const kept = girth(posed, side, E, square(S, E, W)) / girth(rest, side, rE, square(rS, rE, rW));
        seen.girth = Math.min(seen.girth, kept);
        assert.ok(kept > 0.9 && kept < 1.5, `${at}: the sleeve's girth at the elbow is ${(kept * 100).toFixed(0)} % of the straight one`);
        for (let k = 0; k < index.length; k++) {
          const [a, b] = [index[k], index[k % 3 === 2 ? k - 2 : k + 1]];
          if (!sleeve[side].has(a) || !sleeve[side].has(b)) continue;
          const pulled = posed[a].distanceTo(posed[b]) - rest[a].distanceTo(rest[b]);
          seen.stretch = Math.max(seen.stretch, pulled);
          assert.ok(pulled < 0.05, `${at}: an edge of the arm is pulled ${(pulled * 1000).toFixed(0)} mm longer`);
        }
        for (const d of DIGITS) {
          const gap = Math.min(...digit[d + side].map((v) => {
            const p = posed[v].clone().applyMatrix4(toWheel);
            return Math.hypot(Math.hypot(p.x, p.z) - RIM_RADIUS, p.y) - STEERING_WHEEL.rimTube;
          }));
          seen.gap = [Math.min(seen.gap[0], gap), Math.max(seen.gap[1], gap)];
          assert.ok(gap < 0.004 && gap > -0.005, `${at}: ${d} ${(gap * 1000).toFixed(1)} mm from the rim`);
        }
      }
    }
    console.log('driver arms', JSON.stringify(seen, (_k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
  } finally {
    restore();
  }
});

// U-074: his long coat over his thighs. It tore along the hem and stood off the legs like boards when coat and trousers
// did not follow the thigh alike (tools/assets/builders/organic_coat.py). Below the waist no edge of the cloth may be
// pulled out by more than STRETCH_MAX_M against its rest length, sitting at the wheel. The back is left out: he sits on it.
test('U-074 the driver\'s coat and trousers do not tear when he sits', async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const modelT = buildFordModelT();
    const drv = modelT.adoptDriverModel('player', await loadGlb('public/models/driver-gilles-1914.glb'));
    modelT.setOccupantMode('player-driver', false);
    modelT.updateOccupants(0, 0, 0, 1, 0, 0, 0);
    modelT.updateOccupants(0, 0, 0, 1.5, 0, 0, 0);
    modelT.chassisGroup.updateMatrixWorld(true);
    const STRETCH_MAX_M = 0.05;
    const SAT_ON_Z = -0.08;
    const LEGS = /^(hips|seat_|thigh_|shin_)/;
    let worst = 0;
    let edges = 0;
    drv.figure.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      assert.ok(!o.morphTargetInfluences?.length, `${o.name}: the seated shape should be settled into the mesh, not blended every frame`);
      const { position, skinIndex, skinWeight } = o.geometry.attributes;
      const index = o.geometry.index;
      const scale = drv.figure.getWorldScale(new THREE.Vector3()).x;
      const lower = (k) => [0, 1, 2, 3].every((j) => skinWeight.getComponent(k, j) < 0.02 || LEGS.test(o.skeleton.bones[skinIndex.getComponent(k, j)].name));
      const [a, b, p, q] = [0, 0, 0, 0].map(() => new THREE.Vector3());
      for (let i = 0; i < index.count; i++) {
        const [k, l] = [index.getX(i), index.getX(i % 3 === 2 ? i - 2 : i + 1)];
        if (!lower(k) || !lower(l) || Math.min(position.getZ(k), position.getZ(l)) < SAT_ON_Z) continue;
        const rest = a.fromBufferAttribute(position, k).distanceTo(b.fromBufferAttribute(position, l)) * scale;
        const now = o.getVertexPosition(k, p).applyMatrix4(o.matrixWorld).distanceTo(o.getVertexPosition(l, q).applyMatrix4(o.matrixWorld));
        worst = Math.max(worst, now - rest);
        edges++;
      }
    });
    assert.ok(edges > 1000, `only ${edges} edges below the waist`);
    assert.ok(worst < STRETCH_MAX_M, `cloth pulled out by ${(worst * 1000).toFixed(0)} mm`);
  } finally {
    restore();
  }
});

// U-093 (28 Dec 2026): a triangle that the generator left folded over lies with its dark back outward and has next to no patch of the picture. At the
// wheel one of them opened into a slit 4 cm long in the player's right sleeve. builders/organic_folds.py lays them flat (`organic.unfold`).
for (const id of PLAYERS)
test(`U-093 no triangle of the forearm lies folded over at the wheel (${id})`, async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const modelT = buildFordModelT();
    const drv = modelT.adoptDriverModel('player', await loadGlb(`public/models/${id}.glb`));
    let clock = 0;
    let looked = 0;
    for (const steer of [-0.56, 0, 0.56]) {
      modelT.steeringWheel.rotation.y = steer * 2.2;
      for (let i = 0; i < 3; i++) modelT.updateOccupants(0, 0, steer, ++clock, 0, 0, 0);
      modelT.chassisGroup.updateMatrixWorld(true);
      drv.figure.traverse((o) => {
        if (!o.isSkinnedMesh || o.name.endsWith('_head')) return;
        const { position, skinIndex, skinWeight } = o.geometry.attributes;
        const place = (k) => ['getX', 'getY', 'getZ'].map((g) => position[g](k).toFixed(5)).join();
        const bone = (k) => o.skeleton.bones[skinIndex.getComponent(k, [0, 1, 2, 3].reduce((a, b) => (skinWeight.getComponent(k, b) > skinWeight.getComponent(k, a) ? b : a)))].name;
        const index = o.geometry.index.array.slice(0, Math.min(o.geometry.index.count, o.geometry.drawRange.count));
        const normals = (at) => (ks) => new THREE.Triangle(...ks.map(at));
        const rest = normals((k) => new THREE.Vector3().fromBufferAttribute(position, k));
        const posed = normals((k) => o.getVertexPosition(k, new THREE.Vector3()));
        const faces = [];
        const beside = new Map();
        for (let i = 0; i < index.length; i += 3) {
          const ks = [...index.slice(i, i + 3)];
          const at = ks.map(place);
          at.forEach((a, j) => beside.set(`${a}|${at[(j + 1) % 3]}`, faces.length));
          faces.push({ ks, at });
        }
        const against = (shape, f, others) => others.map((g) => shape(f.ks).getNormal(new THREE.Vector3()).dot(shape(g.ks).getNormal(new THREE.Vector3())));
        for (const f of faces) {
          if (!f.ks.every((k) => /^(forearm|twist|cuff)_/.test(bone(k)))) continue;
          looked++;
          const others = f.at.map((a, j) => faces[beside.get(`${f.at[(j + 1) % 3]}|${a}`)]).filter(Boolean);
          const area = posed(f.ks).getArea() * 1e6;
          const folded = area > 15 && others.length === 3 && [rest, posed].every((shape) => Math.max(...against(shape, f, others)) < -0.25);
          assert.ok(!folded, `${area.toFixed(0)} mm2 folded over on ${bone(f.ks[0])} at wheel ${steer}`);
        }
      });
    }
    assert.ok(looked > 300, `only ${looked} triangles looked at`);
  } finally {
    restore();
  }
});
