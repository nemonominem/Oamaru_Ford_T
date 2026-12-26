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
  /** Birds and the piper bring a run of their own (tools/assets/builders/organic_bird.py, piper.py); `maxHz` is as many strides a second as it can manage. */
  run?: { strideM: number; duty: number; maxHz?: number };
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

/**
 * Code-built walkers (pivot rigs in characterModels.ts / oamaruTraffic.ts): each leg is a rigid stick of
 * `legM` swinging +-`amp` radians about its hip in a sine. A foot on the ground sweeps 2 legM sin(amp) back per
 * half cycle, so with alternate legs down the body covers 4 legM sin(amp) per cycle: that is the stride at
 * which the planted foot does not skate. `maxHz` caps the cadence for runs and gallops faster than the
 * stick legs can carry (a real gallop has a flight phase these rigs do not show).
 */
export interface PivotGait {
  legM: number;
  amp: number;
  maxHz: number;
}

export const PIVOT_GAITS = {
  /** characterModels.ts human: thigh 0.42 + shin 0.43 (pedestrian walk, amplitude 0.48). */
  human: { legM: 0.86, amp: 0.48, maxHz: 1.1 },
  humanUnsteady: { legM: 0.86, amp: 0.26, maxHz: 0.9 },
  humanRun: { legM: 0.86, amp: 0.62, maxHz: 1.7 },
  /** characterModels.ts draught horse: hip 0.96 above the hoof, two 0.46 segments. */
  draughtHorse: { legM: 0.92, amp: 0.42, maxHz: 1.3 },
  sheep: { legM: 0.36, amp: 0.62, maxHz: 3.0 },
  dog: { legM: 0.31, amp: 0.68, maxHz: 3.2 },
  cat: { legM: 0.145, amp: 0.45, maxHz: 4.0 },
} as const satisfies Record<string, PivotGait>;

/** Body travel per gait cycle for a pivot rig shown at `scale`. */
export function pivotStrideM(g: PivotGait, scale = 1): number {
  return 4 * g.legM * scale * Math.sin(g.amp);
}

const pivotPhases = new WeakMap<object, number>();

/**
 * The gait phase (radians) of `owner` after it moved `distanceM` this frame: advanced by distance / stride,
 * never by the clock, so a walker that stops stops its legs and one that speeds up does not skate. `seed` is
 * the starting phase (keeps a crowd out of step).
 */
export function pivotGaitPhase(owner: object, distanceM: number, dt: number, g: PivotGait, scale = 1, seed = 0): number {
  const stride = pivotStrideM(g, scale);
  let cycles = stride > 0 ? Math.abs(distanceM) / stride : 0;
  cycles = Math.min(cycles, g.maxHz * Math.max(0, dt));
  const phase = (pivotPhases.get(owner) ?? seed) + 2 * Math.PI * cycles;
  pivotPhases.set(owner, phase % (2 * Math.PI * 1024));
  return phase;
}

/** The phase `pivotGaitPhase` last gave `owner`: the street sound puts the footfalls where the legs are (C-097). */
export function pivotPhaseOf(owner: object): number | undefined {
  return pivotPhases.get(owner);
}
