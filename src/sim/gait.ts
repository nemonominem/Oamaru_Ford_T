/**
 * Gait timing (P-14): a walk is driven by distance travelled, never by the clock. A walk clip built from planted
 * feet (tools/assets/builders/organic_quadruped.py) moves its planted foot back by exactly `strideM` per cycle,
 * so advancing the clip by distance / strideM cycles keeps that foot still on the ground at any speed. Driving it
 * from time at a fixed rate is what makes feet skate when the walker speeds up, slows down or stops.
 *
 * The stride comes from the model itself: the builder writes `gait` into the rig node's glTF extras, which
 * three.js loads as userData.
 */
export interface Gait {
  walk: { strideM: number; duty: number };
}

/** The gait the builder stored on the model (first node carrying `userData.gait`), or null. */
export function readGait(root: { traverse(fn: (o: { userData: Record<string, unknown> }) => void): void }): Gait | null {
  let found: Gait | null = null;
  root.traverse((o) => {
    const g = o.userData?.gait as Gait | undefined;
    if (!found && g && typeof g.walk?.strideM === 'number' && g.walk.strideM > 0) found = g;
  });
  return found;
}

/**
 * Clip seconds to advance for `distanceM` travelled, for a clip of `clipSec` seconds per cycle whose stride is
 * `strideM` at model scale 1, shown at `scale`. Negative distance (backing up) plays the clip backwards.
 */
export function walkClipAdvance(distanceM: number, strideM: number, clipSec: number, scale = 1): number {
  const stride = strideM * scale;
  if (!(stride > 0) || !(clipSec > 0)) return 0;
  return (distanceM / stride) * clipSec;
}
