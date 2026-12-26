/**
 * C-175: a road repair as the borough left it for the night: a heap of road metal with the shovel standing in it, a plain
 * timber trestle before it, and a hurricane lantern hung under the rail. One table: the drawing (render/roadRepairMesh.ts)
 * and the crash bodies (contacts/looseProps.ts) both read it. Metres, in the prop's own frame; the rail runs along x.
 *
 * Sourced (HISTORY.md H-109, H-110): a hole in a public place had to be fenced and lit from sunset to sunrise; in June
 * 1914 a county gang marked its work with a heap of gravel 18 inches high and a lamp tied to a shovel stuck in it;
 * hurricane lanterns were the common cheap lamp. A height of 37 cm is that of a later one (Museums Victoria 261585).
 * Assumed: the trestle's form and bare timber, the clear glass (red was asked for, not universal), all other sizes.
 *
 * No DOM, no three.js.
 */
export const ROAD_REPAIR = {
  /** Reach of the whole group from its middle: what other road users steer round (ROAD_OBSTRUCTIONS radius). */
  reachM: 1.05,
  trestle: {
    massKg: 22,
    /** Middle of the rail across the group. */
    z: 0.44,
    rail: { length: 1.5, height: 0.15, thick: 0.05, middleY: 0.8 },
    /** Two pairs of legs, spread from the rail to the ground. */
    legs: { x: 0.56, section: 0.065, topSpread: 0.05, footSpread: 0.27, topY: 0.85 },
    /** A tie across each pair of legs. */
    tieY: 0.3,
  },
  lantern: {
    /** Along the rail. */
    x: 0.12,
    /** Underside of the tank above the ground, and top of the wire handle. */
    bottomY: 0.345,
    topY: 0.715,
    tankRadius: 0.075,
    globeRadius: 0.05,
    globeMiddleY: 0.49,
  },
  heap: {
    massKg: 500,
    at: [0, -0.32] as const,
    /** Half length, height (18 inches), half width. */
    halfLength: 0.72,
    height: 0.457,
    halfWidth: 0.5,
    stones: 75,
  },
  shovel: { x: 0.2, z: -0.34, lean: 0.24, length: 1.0 },
  colours: {
    timber: 0x8a765a,
    lampIron: 0x35342f,
    metal: 0xa08f72,
    shaft: 0x9a7b52,
    blade: 0x4a4641,
  },
  /** The globe by day (dull glass over a cold burner) and the paraffin flame behind it by night. */
  glass: { day: 0xa9aca0, flame: 0xffb04a, lit: 1.35 },
} as const;

/** The law asked for the light from sunset to sunrise, so by day the lamp is out. `night` runs 0 to 1. */
export function roadLampGlow(night: number, flicker = 1): number {
  return night <= 0.08 ? 0 : ROAD_REPAIR.glass.lit * Math.min(1, night) * flicker;
}
