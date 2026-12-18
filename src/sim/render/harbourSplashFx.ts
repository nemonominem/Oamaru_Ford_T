/**
 * U-031: the visible half of a car going into the harbour. Reads the plunge record (harbourPlunge.ts) and draws:
 *   - a splash burst of spray when splashSeq changes (strength from the record),
 *   - a short white ring of foam spreading on the surface,
 *   - bubbles breaking at the surface above the car while bubbleRate > 0.
 * It never writes the sim. One pool, preallocated; seeded so QA frames repeat.
 */
import * as THREE from 'three';
import { HARBOUR_WATER_SURFACE_Y } from '../terrain';
import type { HarbourPlungeState } from '../harbourPlunge';
import { createSeededRng } from '../seededRng';

const SPRAY_COUNT = 140;
const BUBBLE_COUNT = 60;

export interface HarbourSplashFx {
  /** Call once per frame with the car's plunge record (null on land) and its position. */
  update: (plunge: HarbourPlungeState | null, carX: number, carZ: number, frameDt: number) => void;
  /** Clears every particle (restart, applyState). */
  clear: () => void;
  dispose: () => void;
}

export function createHarbourSplashFx(scene: THREE.Scene, sprite: THREE.Texture): HarbourSplashFx {
  const rng = createSeededRng(0x0031);
  const waterY = HARBOUR_WATER_SURFACE_Y + 0.04;

  // Spray: thrown up and out, falls back under gravity.
  const sprayPos = new Float32Array(SPRAY_COUNT * 3).fill(-80);
  const sprayVel = new Float32Array(SPRAY_COUNT * 3);
  const sprayLife = new Float32Array(SPRAY_COUNT);
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  const sprayMat = new THREE.PointsMaterial({
    color: 0xe9f0f2,
    size: 0.55,
    map: sprite,
    alphaTest: 0.02,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const spray = new THREE.Points(sprayGeo, sprayMat);
  spray.frustumCulled = false;
  spray.name = 'harbour-splash-spray';
  scene.add(spray);

  // Bubbles: small, rise a hand's breadth at the surface and burst.
  const bubblePos = new Float32Array(BUBBLE_COUNT * 3).fill(-80);
  const bubbleLife = new Float32Array(BUBBLE_COUNT);
  const bubbleGeo = new THREE.BufferGeometry();
  bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
  const bubbleMat = new THREE.PointsMaterial({
    color: 0xf4f8f6,
    size: 0.22,
    map: sprite,
    alphaTest: 0.02,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const bubbles = new THREE.Points(bubbleGeo, bubbleMat);
  bubbles.frustumCulled = false;
  bubbles.name = 'harbour-splash-bubbles';
  scene.add(bubbles);

  // Foam ring on the surface.
  const ringGeo = new THREE.RingGeometry(0.85, 1.0, 40);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf2f5f3, transparent: true, opacity: 0, depthWrite: false });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.visible = false;
  ring.name = 'harbour-splash-ring';
  scene.add(ring);
  let ringT = -1;
  let ringStrength = 0;

  let lastSplashSeq = 0;
  let sprayCursor = 0;
  let bubbleCursor = 0;
  let bubbleDebt = 0;

  const burst = (x: number, z: number, strength: number) => {
    const n = Math.round(60 + strength * 80);
    for (let k = 0; k < n; k++) {
      const i = sprayCursor++ % SPRAY_COUNT;
      const a = rng.next() * Math.PI * 2;
      const r = 0.6 + rng.next() * 1.4;
      const out = (1.2 + rng.next() * 2.6) * strength;
      sprayPos[i * 3] = x + Math.cos(a) * r;
      sprayPos[i * 3 + 1] = waterY;
      sprayPos[i * 3 + 2] = z + Math.sin(a) * r;
      sprayVel[i * 3] = Math.cos(a) * out;
      sprayVel[i * 3 + 1] = (3.2 + rng.next() * 4.2) * (0.55 + strength * 0.6);
      sprayVel[i * 3 + 2] = Math.sin(a) * out;
      sprayLife[i] = 1;
    }
    ring.position.set(x, waterY, z);
    ringT = 0;
    ringStrength = strength;
  };

  const clear = () => {
    sprayPos.fill(-80);
    sprayLife.fill(0);
    bubblePos.fill(-80);
    bubbleLife.fill(0);
    sprayGeo.attributes.position.needsUpdate = true;
    bubbleGeo.attributes.position.needsUpdate = true;
    ring.visible = false;
    ringT = -1;
    lastSplashSeq = 0;
    bubbleDebt = 0;
  };

  const update = (plunge: HarbourPlungeState | null, carX: number, carZ: number, frameDt: number) => {
    if (plunge && plunge.splashSeq !== lastSplashSeq) {
      lastSplashSeq = plunge.splashSeq;
      if (plunge.splashSeq > 0) burst(plunge.splashX, plunge.splashZ, plunge.splashStrength);
    }
    if (!plunge) lastSplashSeq = 0;

    for (let i = 0; i < SPRAY_COUNT; i++) {
      if (sprayLife[i] <= 0) continue;
      sprayVel[i * 3 + 1] -= 9.81 * frameDt;
      sprayPos[i * 3] += sprayVel[i * 3] * frameDt;
      sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * frameDt;
      sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * frameDt;
      sprayLife[i] -= frameDt * 0.75;
      if (sprayPos[i * 3 + 1] < waterY - 0.1 || sprayLife[i] <= 0) {
        sprayLife[i] = 0;
        sprayPos[i * 3 + 1] = -80;
      }
    }
    sprayGeo.attributes.position.needsUpdate = true;

    const rate = plunge ? plunge.bubbleRate : 0;
    bubbleDebt += rate * 38 * frameDt;
    while (bubbleDebt >= 1) {
      bubbleDebt -= 1;
      const i = bubbleCursor++ % BUBBLE_COUNT;
      bubblePos[i * 3] = carX + (rng.next() - 0.5) * 2.2;
      bubblePos[i * 3 + 1] = waterY - 0.05;
      bubblePos[i * 3 + 2] = carZ + (rng.next() - 0.5) * 2.2;
      bubbleLife[i] = 0.5 + rng.next() * 0.6;
    }
    for (let i = 0; i < BUBBLE_COUNT; i++) {
      if (bubbleLife[i] <= 0) continue;
      bubbleLife[i] -= frameDt;
      bubblePos[i * 3 + 1] += 0.12 * frameDt;
      if (bubbleLife[i] <= 0) bubblePos[i * 3 + 1] = -80;
    }
    bubbleGeo.attributes.position.needsUpdate = true;

    if (ringT >= 0) {
      ringT += frameDt;
      const life = 2.4;
      const k = ringT / life;
      ring.visible = k < 1;
      ring.scale.setScalar(1.6 + k * (3 + ringStrength * 4));
      ringMat.opacity = Math.max(0, 0.7 * (1 - k));
      if (k >= 1) ringT = -1;
    }
  };

  return {
    update,
    clear,
    dispose: () => {
      scene.remove(spray, bubbles, ring);
      sprayGeo.dispose();
      sprayMat.dispose();
      bubbleGeo.dispose();
      bubbleMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
    },
  };
}
