// C-194: the thread of smoke off a tobacco pipe, in the pool of the road dust (one draw call, and never in the driver's view: keepViewClear).
import type { PuffPool, Vec3 } from './puffPool';

/** One puff every `everySec`, at most `share` at once, not beyond `rangeM`, and none in a car faster than `stillMps`: the wind of the ride has it. */
export const PIPE_SMOKE = { everySec: 0.12, share: 18, rangeM: 35, stillMps: 7, color: 0xcfd3d8, strength: 1 } as const;
/** Its number among the owners of puffs; those of the dust are not negative. */
const OWNER = -2;

export function createPipeSmoke(pool: PuffPool) {
  let wait = 0;
  return {
    update: (pipe: Vec3 | null, speedMps: number, eye: Vec3, dt: number) => {
      wait -= dt;
      if (!pipe || wait > 0 || dt <= 0) return;
      wait = PIPE_SMOKE.everySec;
      if (speedMps > PIPE_SMOKE.stillMps || Math.hypot(pipe.x - eye.x, pipe.z - eye.z) > PIPE_SMOKE.rangeM) return;
      pool.add({ look: 'pipe', x: pipe.x, y: pipe.y, z: pipe.z, color: PIPE_SMOKE.color, strength: PIPE_SMOKE.strength }, OWNER, PIPE_SMOKE.share);
    },
  };
}
