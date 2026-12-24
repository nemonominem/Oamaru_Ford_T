// U-051: the car stops at every building's walls. The Steam Flour Mill's collider was a metre short of its north and south
// walls, so the car drove along inside them. Walls come from the building list in oamaruWorld.ts (read as text: building
// it needs a browser), solids from terrain.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FLOUR_MILL, getActiveWorldColliders } from '../src/sim/terrain.ts';

test('U-051: no building wall stands outside the solids that stop the car', () => {
  const source = readFileSync(new URL('../src/sim/oamaruWorld.ts', import.meta.url), 'utf8');
  const start = source.indexOf('const buildings: BuildingSpec[] = [');
  const list = source.slice(start, source.indexOf('\n  ];', start)).replace(/FLOUR_MILL\.(\w+)/g, (_, k) => FLOUR_MILL[k]);
  const specs = [...list.matchAll(/x: (-?[\d.]+),\s*z: (-?[\d.]+),\s*w: ([\d.]+),\s*d: ([\d.]+),[^{}]*?facing: '(\w+)'[^{}]*?title: (.+),/g)];
  assert.equal(specs.length, (list.match(/facing: '/g) ?? []).length, 'every building in the list was read');
  assert.ok(specs.length >= 30, `${specs.length} buildings`);
  for (const mode of ['pre-race', 'race']) {
    const solids = getActiveWorldColliders(mode);
    for (const [, x, z, w, d, facing, title] of specs) {
      const [halfX, halfZ] = facing === 'east' || facing === 'west' ? [d / 2, w / 2] : [w / 2, d / 2];
      for (let i = 0; i <= 40; i++) {
        const t = -1 + i / 20;
        for (const [px, pz] of [[t * halfX, halfZ], [t * halfX, -halfZ], [halfX, t * halfZ], [-halfX, t * halfZ]]) {
          const [wx, wz] = [Number(x) + px, Number(z) + pz];
          assert.ok(
            solids.some((c) => wx >= c.minX && wx <= c.maxX && wz >= c.minZ && wz <= c.maxZ),
            `${mode}: the wall of ${title} at ${wx.toFixed(1)}, ${wz.toFixed(1)} is not solid`
          );
        }
      }
    }
  }
});
