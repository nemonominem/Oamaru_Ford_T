/**
 * Prints the C-014/C-015 table: one second of coasting at a steady wheel, on each surface and in each weather.
 *   npx tsx tools/tyreGrip/run.mjs
 * Columns: grip; speed at the end; fastest yaw; how far the nose and the path turned; most sideways speed; hardest corner in g
 * (never above grip); energy at the start and end; most energy any one tick added (0 = none).
 */
import { slide, flatSpots, WEATHER } from './slides.mjs';

const physics = await import('../../src/sim/physics.ts');
const spots = flatSpots(await import('../../src/sim/terrain.ts'), await import('../../src/sim/propColliders.ts'));
const f = (v, d = 2, w = 7) => v.toFixed(d).padStart(w);

console.log('surface  weather mph steer |  grip endMph yawRate  nose   path   side  corner startJ  endJ  addedJ');
for (const [surface, spot] of Object.entries(spots))
  for (const weather of Object.keys(WEATHER))
    for (const mph of [10, 15, 20, 25, 34])
      for (const steer of [0, 0.3, 1]) {
        const r = slide(physics, { spot, mph, weather, controls: { steer } });
        console.log(
          surface.padEnd(8), weather.padEnd(6), f(mph, 0, 4), f(steer, 1, 4), '|', f(r.grip, 2, 5), f(r.endMph, 1, 6), f(r.maxYawRate),
          f(Math.abs(r.headingDeg), 1, 6), f(Math.abs(r.travelDeg), 1, 6), f(r.maxSideMps, 2, 6), f(r.maxCornerG), f(r.startJ, 0, 6), f(r.endJ, 0, 6), f(r.maxGainJ, 1, 5)
        );
      }
