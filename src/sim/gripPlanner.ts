// Where each of the driver's hands holds the steering rim, frame by frame (U-057).
//
// A hand holds the rim in the WHEEL's frame: it turns with the wheel. It must also stay
//   - in a gap between spokes (the X spider, src/sim/steeringWheel.ts): never closed round a spoke;
//   - on its own side of the wheel, between BAND_INNER and BAND_OUTER from 12 o'clock in the (non-spinning) wheel
//     plane: the forearms never cross the top of the wheel in front of the driver's eyes, the outer elbow never
//     goes through the body side.
// When turning the wheel carries a hand out of its band, the hand lets go, lifts a few centimetres towards the
// driver and takes a new hold in whichever spoke gap now lies nearest its preferred place (HOME): a driver's
// shuffle. The move takes REGRIP_SECONDS. With the wheel near centre nothing happens: both hands sit at HOME,
// a little above 9 and 3 o'clock, which is the middle of the two side gaps.
//
// Angles are radians from 12 o'clock towards the car's left (+X); the left hand's are positive, the right's
// negative. "local" = in the wheel's own (spinning) frame; "plane" = local + wheel turn.
import { STEERING_WHEEL } from './steeringWheel';

export type Side = 'L' | 'R';

const DEG = Math.PI / 180;
/** Preferred hold, from 12 o'clock on the hand's own side: the middle of the side spoke gap. */
export const HOME = 82 * DEG;
/**
 * Band in the wheel plane the hand may be carried through before it re-grips. The inner edge was 50 degrees
 * until U-057 round 3: at that angle a hand carried up by a big turn sat high on the rim, just under the driver's
 * eyes, and its forearm filled the middle of the cockpit view. At 60 it re-grips before it climbs past 10 or 2
 * o'clock. It cannot go higher than about 61: the nearest free spot to HOME can be 21 degrees from it (HOME on a
 * spoke, HAND_HALF_SPAN), and a fresh hold must land inside the band (61 to 103 degrees, inside 60 to 112).
 */
export const BAND_INNER = 60 * DEG;
export const BAND_OUTER = 112 * DEG;
/** Half a closed hand along the rim plus a little air: how close the hand's centre may come to a spoke. The stoutest hand (Archie) needs 21. */
export const HAND_HALF_SPAN = 21 * DEG;
export const REGRIP_SECONDS = 0.28;
/** How far the hand lifts off the rim, towards the driver, half-way through a re-grip (metres). */
export const REGRIP_LIFT = 0.035;

const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Distance from a local angle to the nearest spoke. */
export function spokeDistance(local: number): number {
  let best = Math.PI;
  for (const s of STEERING_WHEEL.spokeAngles) best = Math.min(best, Math.abs(wrapPi(local - s)));
  return best;
}

/** The nearest local angle at least HAND_HALF_SPAN from every spoke (the angle itself if it already is). */
export function intoGap(local: number): number {
  if (spokeDistance(local) >= HAND_HALF_SPAN - 1e-9) return local;
  // Push away from the nearest spoke to the edge of the free arc.
  let nearest = STEERING_WHEEL.spokeAngles[0];
  for (const s of STEERING_WHEEL.spokeAngles) if (Math.abs(wrapPi(local - s)) < Math.abs(wrapPi(local - nearest))) nearest = s;
  const side = wrapPi(local - nearest) >= 0 ? 1 : -1;
  return nearest + side * HAND_HALF_SPAN;
}

export interface HandHold {
  /** Plane angle of the hold now. */
  plane: number;
  /** 0 on the rim; up to 1 at the top of a re-grip (scale REGRIP_LIFT). */
  lift: number;
  /** True while the hand is between holds. */
  moving: boolean;
}

interface HandState {
  local: number;
  from: number;
  to: number;
  t0: number;
  moving: boolean;
}

export class GripPlanner {
  private hands: Record<Side, HandState>;
  private lastTime = -Infinity;

  constructor() {
    this.hands = {
      L: { local: HOME, from: HOME, to: HOME, t0: 0, moving: false },
      R: { local: -HOME, from: -HOME, to: -HOME, t0: 0, moving: false },
    };
  }

  /** Where to put the hands for wheel turn `rot` at time `t` (seconds, any monotonic clock). */
  update(rot: number, t: number): Record<Side, HandHold> {
    // A jump back in time (scene reload, test reset): settle at once.
    const settle = t < this.lastTime;
    this.lastTime = t;
    const out = {} as Record<Side, HandHold>;
    for (const side of ['L', 'R'] as const) {
      const sgn = side === 'L' ? 1 : -1;
      const h = this.hands[side];
      if (h.moving && (settle || t - h.t0 >= REGRIP_SECONDS)) {
        h.moving = false;
        h.local = h.to;
      }
      if (!h.moving) {
        const fromTop = sgn * wrapPi(h.local + rot);
        if (fromTop < BAND_INNER || fromTop > BAND_OUTER) {
          const to = intoGap(sgn * HOME - rot);
          if (Math.abs(wrapPi(to - h.local)) > 1e-6) {
            h.from = h.local;
            h.to = to;
            h.t0 = t;
            h.moving = !settle;
            if (settle) h.local = to;
          }
        }
      }
      if (h.moving) {
        const u = Math.min(1, (t - h.t0) / REGRIP_SECONDS);
        const e = u * u * (3 - 2 * u);
        h.local = h.from + wrapPi(h.to - h.from) * e;
        out[side] = { plane: wrapPi(h.local + rot), lift: Math.sin(Math.PI * u), moving: true };
      } else {
        out[side] = { plane: wrapPi(h.local + rot), lift: 0, moving: false };
      }
    }
    return out;
  }

  /** Back to the home holds (new scene, driver swap). */
  reset(): void {
    this.hands.L = { local: HOME, from: HOME, to: HOME, t0: 0, moving: false };
    this.hands.R = { local: -HOME, from: -HOME, to: -HOME, t0: 0, moving: false };
    this.lastTime = -Infinity;
  }
}
