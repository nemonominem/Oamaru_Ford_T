// U-051: the car stops at every building's walls. The Steam Flour Mill's collider was a metre short of its north and south
// walls, so the car drove along inside them. Walls come from the building table (townBuildings.ts), solids from
// terrain.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOWN_BUILDINGS } from '../src/sim/townBuildings.ts';
import { getActiveWorldColliders } from '../src/sim/terrain.ts';

test('U-051: no building wall stands outside the solids that stop the car', () => {
  assert.ok(TOWN_BUILDINGS.length >= 30, `${TOWN_BUILDINGS.length} buildings`);
  for (const mode of ['pre-race', 'race']) {
    const solids = getActiveWorldColliders(mode);
    for (const { x, z, w, d, facing, title } of TOWN_BUILDINGS) {
      const [halfX, halfZ] = facing === 'east' || facing === 'west' ? [d / 2, w / 2] : [w / 2, d / 2];
      for (let i = 0; i <= 40; i++) {
        const t = -1 + i / 20;
        for (const [px, pz] of [[t * halfX, halfZ], [t * halfX, -halfZ], [halfX, t * halfZ], [-halfX, t * halfZ]]) {
          const [wx, wz] = [x + px, z + pz];
          assert.ok(
            solids.some((c) => wx >= c.minX && wx <= c.maxX && wz >= c.minZ && wz <= c.maxZ),
            `${mode}: the wall of ${title} at ${wx.toFixed(1)}, ${wz.toFixed(1)} is not solid`
          );
        }
      }
    }
  }
});
