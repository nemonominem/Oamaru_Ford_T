// The signs over people who wait for a lift: a name plate that floats above them. Used for fares (passengers.ts) and for
// friends and dogs (company.ts), so both read the same.
import * as THREE from 'three';

export interface Placard {
  sprite: THREE.Sprite;
  /** Name and the smaller line under it. */
  write: (title: string, subtitle: string) => void;
  /** Size and height for a viewer `distM` away: readable down the street, gone on the horizon. */
  float: (distM: number, baseY: number, bob: number) => void;
  dispose: () => void;
}

const WIDTH = 420;
const HEIGHT = 128;
const SIZE_M = { w: 2.45, h: 0.75 };
const SEEN_WITHIN_M = 95;

export function createPlacard(accentCss: string): Placard {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(SIZE_M.w, SIZE_M.h, 1);

  const write: Placard['write'] = (title, subtitle) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    // A rounded plate with a small point at the bottom.
    const [x, y, w, h, r] = [8, 8, WIDTH - 16, HEIGHT - 24, 18];
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + w * 0.54, y + h);
    ctx.lineTo(x + w * 0.5, y + h + 14);
    ctx.lineTo(x + w * 0.46, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(22, 20, 17, 0.90)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = accentCss;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8f3e8';
    ctx.font = 'bold 31px Georgia, serif';
    ctx.fillText(title, WIDTH * 0.5, 50);
    ctx.fillStyle = accentCss;
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(subtitle, WIDTH * 0.5, 86);
    texture.needsUpdate = true;
  };

  return {
    sprite,
    write,
    float: (distM, baseY, bob) => {
      const k = THREE.MathUtils.clamp(0.95 + distM * 0.025, 0.95, 2.5);
      sprite.scale.set(SIZE_M.w * k, SIZE_M.h * k, 1);
      sprite.position.y = baseY + bob * 0.08 + Math.min(1.4, distM * 0.02);
      sprite.visible = distM < SEEN_WITHIN_M;
    },
    dispose: () => {
      texture.dispose();
      material.dispose();
    },
  };
}
