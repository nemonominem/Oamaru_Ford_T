// TEMPORARY (U-057 part 2 branch): sweeps driver posture parameters and prints the arm metrics, so one CI run
// picks the values. Not part of npm test; removed before merge.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('..', import.meta.url).pathname;
const ctx = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? (s) => ({ width: String(s).length * 8 }) : k === 'getImageData' || k === 'createImageData' ? (a, b, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, (w || a) * (h || b)) * 4) }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document = { createElement: (tag) => (tag === 'canvas' ? { width: 128, height: 128, style: {}, getContext: () => ctx } : {}) };
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
const { DRIVER_POSTURE, GRIP_TUNING } = await import('../src/sim/driverRig.ts');
const b = readFileSync(join(ROOT, 'public/models/driver-farmer-1914.glb'));
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej));
const MAX = 0.56 * 2.2;
const rows = [];
for (const recline of [0.05, -0.08, -0.14, -0.21]) {
  for (const roll of [40, 50, 60, 70]) {
    for (const poleL of [0.1, -0.1, -0.2]) {
      for (const pz of [-0.95, -0.6]) {
        DRIVER_POSTURE.recline = recline;
        GRIP_TUNING.handRoll = (roll * Math.PI) / 180;
        GRIP_TUNING.poleInward.L = poleL;
        GRIP_TUNING.poleInward.R = Math.max(0, poleL);
        GRIP_TUNING.pole = [0.1, -0.3, pz];
        const modelT = buildFordModelT();
        const wheel = modelT.steeringWheel;
        const drv = modelT.adoptDriverModel('player', gltf);
        modelT.setOccupantMode('player-driver', true);
        const inv = () => new THREE.Matrix4().copy(modelT.chassisGroup.matrixWorld).invert();
        const pos = (n) => drv.figure.getObjectByName(n).getWorldPosition(new THREE.Vector3()).applyMatrix4(inv());
        let maxBend = 0, minReach = 9, maxReach = 0, maxIn = -9, badSide = 0, badKnuckle = 0, badElbow = 0, minElbowY = 9, maxOutR = -9;
        for (let i = 0; i <= 10; i++) {
          const rot = -MAX + (2 * MAX * i) / 10;
          wheel.rotation.y = rot;
          modelT.chassisGroup.updateMatrixWorld(true);
          modelT.updateOccupants(0, 0, rot / 2.2, 1 + i, 0, 0, 0);
          modelT.updateOccupants(0, 0, rot / 2.2, 1.5 + i, 0, 0, 0);
          modelT.chassisGroup.updateMatrixWorld(true);
          const invWheel = new THREE.Matrix4().copy(wheel.matrixWorld).invert();
          for (const side of ['L', 'R']) {
            const S = pos(`upperarm_${side}`), E = pos(`forearm_${side}`), W = pos(`hand_${side}`);
            const G = drv.grips[side].getWorldPosition(new THREE.Vector3()).applyMatrix4(inv());
            const r = S.distanceTo(G); minReach = Math.min(minReach, r); maxReach = Math.max(maxReach, r);
            maxIn = Math.max(maxIn, side === 'L' ? S.x - E.x : E.x - S.x);
            if (side === 'R') maxOutR = Math.max(maxOutR, -E.x);
            minElbowY = Math.min(minElbowY, E.y);
            if (!(E.y < S.y && E.z < W.z)) badElbow++;
            const wristW = drv.figure.getObjectByName(`hand_${side}`).getWorldPosition(new THREE.Vector3());
            const wl = wristW.clone().applyMatrix4(invWheel);
            if (!(wl.y > 0.012)) badSide++;
            const fore = wristW.clone().sub(drv.figure.getObjectByName(`forearm_${side}`).getWorldPosition(new THREE.Vector3())).normalize();
            const hand = drv.figure.getObjectByName(`hand_${side}`);
            const kn = new THREE.Vector3(0, 1, 0).transformDirection(hand.matrixWorld);
            maxBend = Math.max(maxBend, (Math.acos(THREE.MathUtils.clamp(fore.dot(kn), -1, 1)) * 180) / Math.PI);
            const kl = kn.clone().transformDirection(invWheel);
            const out = new THREE.Vector3(wl.x, 0, wl.z).normalize();
            if (!(kl.y < -0.2 && kl.dot(out) > 0.2)) badKnuckle++;
          }
        }
        wheel.rotation.y = 0; modelT.chassisGroup.updateMatrixWorld(true);
        modelT.updateOccupants(0, 0, 0, 30, 0, 0, 0); modelT.updateOccupants(0, 0, 0, 30.5, 0, 0, 0); modelT.chassisGroup.updateMatrixWorld(true);
        const eye = drv.eyeInChassis; const hub = wheel.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv());
        const downs = ['L', 'R'].map((s) => { const G = drv.grips[s].getWorldPosition(new THREE.Vector3()).applyMatrix4(inv()); return Math.atan2(eye.y - G.y, G.z - eye.z) * 57.3; });
        const S = pos('upperarm_L');
        rows.push(`SWEEP rec ${recline} roll ${roll} poleL ${poleL} pz ${pz} | bend ${maxBend.toFixed(0)} reach ${minReach.toFixed(3)}-${maxReach.toFixed(3)} in ${maxIn.toFixed(3)} outR ${maxOutR.toFixed(3)} elbowYmin ${minElbowY.toFixed(3)} badElbow ${badElbow} badSide ${badSide} badKn ${badKnuckle} | eye ${eye.toArray().map((c) => c.toFixed(3))} hub ${eye.distanceTo(hub).toFixed(3)} down ${downs.map((d) => d.toFixed(1))} shoulderL ${S.toArray().map((c) => c.toFixed(3))}`);
      }
    }
  }
}
console.log(rows.join('\n'));
