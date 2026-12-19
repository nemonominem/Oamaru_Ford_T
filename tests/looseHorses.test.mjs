// P-12: the grazing loose horses stand on open grass (rule in src/sim/looseHorses.ts). Found 19 Dec 2026: one
// stood on a Thames St footpath, the other inside the Harbour St North Arcade where nobody could see it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOSE_HORSE_SPOTS, LOOSE_HORSE_BOX, LOOSE_HORSE_CLEARANCE_M } from '../src/sim/looseHorses.ts';
import { checkTussockPlacement } from '../src/sim/terrain.ts';

test('every loose horse box, plus clearance, lies on open grass', () => {
  const { halfWidth, front, rear } = LOOSE_HORSE_BOX;
  for (const h of LOOSE_HORSE_SPOTS) {
    const f = [Math.sin(h.yaw), Math.cos(h.yaw)];
    const r = [Math.cos(h.yaw), -Math.sin(h.yaw)];
    // Sample the box on a 0.25 m grid; checkTussockPlacement checks a ring of the clearance radius round each point.
    for (let a = -rear; a <= front + 1e-6; a += 0.25) {
      for (let b = -halfWidth; b <= halfWidth + 1e-6; b += 0.24) {
        const x = h.x + f[0] * a + r[0] * b;
        const z = h.z + f[1] * a + r[1] * b;
        const c = checkTussockPlacement(x, z, LOOSE_HORSE_CLEARANCE_M);
        assert.ok(c.valid, `${h.coat} horse at (${h.x}, ${h.z}): (${x.toFixed(2)}, ${z.toFixed(2)}) is ${c.reason}`);
      }
    }
  }
});
