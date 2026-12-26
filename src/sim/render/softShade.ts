// The soft dark spots on the ground, under the car and its tyres and under whoever stands in the street: one picture with a cell for
// each, because the number of pictures in a view is limited (tools/visual/budget-baseline.json, `textures`).
import * as THREE from 'three';

const [W, H] = [192, 128];
/** Left edge, top and side of each cell, in pixels. */
const CELLS = { car: [0, 0, 128], foot: [128, 0, 64] } as const;
export type ShadeCell = keyof typeof CELLS;

export function createSoftShade(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const spot = (cell: ShadeCell, inner: number, outer: number, stops: readonly (readonly [number, string])[]) => {
    const [x, y, side] = CELLS[cell];
    const grad = g.createRadialGradient(x + side / 2, y + side / 2, inner, x + side / 2, y + side / 2, outer);
    for (const [at, color] of stops) grad.addColorStop(at, color);
    g.fillStyle = grad;
    g.fillRect(x, y, side, side);
  };
  spot('car', 8, 62, [[0, 'rgba(15, 13, 10, 0.62)'], [0.65, 'rgba(15, 13, 10, 0.24)'], [1, 'rgba(15, 13, 10, 0)']]);
  // Black, and nothing else: it is laid on after the tone mapping, so any colour in it would light up a road at night.
  spot('foot', 4, 30, [[0, 'rgba(0, 0, 0, 0.48)'], [1, 'rgba(0, 0, 0, 0)']]);
  return new THREE.CanvasTexture(canvas);
}

/** Lays a shape whose picture runs from 0 to 1 on a cell. */
export function onShade<T extends THREE.BufferGeometry>(geo: T, cell: ShadeCell): T {
  const [x, y, side] = CELLS[cell];
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * side) / W, 1 - (y + (1 - uv.getY(i)) * side) / H);
  return geo;
}
