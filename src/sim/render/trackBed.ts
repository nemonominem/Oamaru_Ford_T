import * as THREE from 'three';
import type { RailPath } from '../harbourRail';
import { patches } from './grass';
import { GRASS_PALETTE } from './palette';

/**
 * U-088: the prepared ground under a railway track. No track lies on grass: it has a low bank of gravel, level with the top of
 * the sleepers, that runs out raggedly into trodden earth (the ground mesh wears its grass off there: `trackWear()` in railway.ts).
 * That a line was ballasted is common practice; how the ballast of these lines looked in 1914 is not on record.
 */
export const TRACK_BED = {
  /** Across the track, from the middle: metres out, and height over the ground. The last one is the foot, in the ground. */
  section: [[0, 0.034], [0.8, 0.034], [1.35, 0.028], [2.05, -0.03]],
  /** The foot wanders this far in and out. */
  ragM: 0.45,
  stepM: 3,
  /** Metres to one repeat of the stone picture. */
  stonesM: 0.9,
  paint: { gravel: 0x857f73, soiled: 0x625a4e, foot: GRASS_PALETTE.verge.color },
} as const;

/** The bed of one stretch of a path, from `from` to `to` metres along it, or null where it needs none. */
export function trackBedGeometry(
  path: RailPath,
  from: number,
  to: number,
  groundY: (x: number, z: number) => number,
  /** True where the rails lie flush in a road, a quay or a wharf. */
  paved: (x: number, z: number) => boolean,
  pictureMean: number,
): THREE.BufferGeometry | null {
  const { section, ragM, stepM, stonesM, paint } = TRACK_BED;
  const across = [...section.slice(1).reverse().map(([out, up]) => [-out, up] as const), ...section];
  const colours = { gravel: new THREE.Color(paint.gravel), soiled: new THREE.Color(paint.soiled), foot: new THREE.Color(paint.foot) };
  const position: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const steps = Math.max(1, Math.round((to - from) / stepM));
  const c = new THREE.Color();
  let before = false;
  for (let i = 0; i <= steps; i++) {
    const p = path.at(from + ((to - from) * i) / steps);
    const bare = !paved(p.x, p.z);
    across.forEach(([out, up], k) => {
      const foot = k === 0 || k === across.length - 1;
      const wide = foot ? out + Math.sign(out) * ragM * (2 * patches(p.x, p.z, 2.3, 71 + k) - 1) : out;
      const [x, z] = [p.x - p.tz * wide, p.z + p.tx * wide];
      position.push(x, groundY(x, z) + up, z);
      uv.push(x / stonesM, z / stonesM);
      // Soot and oil between the rails, earth trodden in at the foot.
      if (foot) c.copy(colours.foot);
      else c.copy(colours.gravel).lerp(colours.soiled, out === 0 ? 0.9 : 0.6 * patches(x, z, 3.7, 73));
      color.push(c.r / pictureMean, c.g / pictureMean, c.b / pictureMean);
    });
    if (i > 0 && bare && before) {
      const n = across.length;
      for (let k = 0; k < n - 1; k++) {
        const [a, b] = [(i - 1) * n + k, i * n + k];
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    before = bare;
  }
  if (index.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
