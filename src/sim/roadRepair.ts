/**
 * C-177: a road repair as the borough left it for the night: a heap of road metal with the shovel standing in it, a plain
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
/** The globe by day, the flame seen through it, and the tint of the light it throws. */
const LAMP_GLASS = {
  clear: { day: 0xa9aca0, flame: 0xffb04a, cast: 0xffffff },
  red: { day: 0x6e1a16, flame: 0xff2a14, cast: 0xff4a30 },
} as const;
/** The one place that says which glass the lamps have (H-110: neither is proven for Oamaru; clear is the reading of A-052). */
const GLASS_COLOUR: keyof typeof LAMP_GLASS = 'clear';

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
    /** Loose stone takes a car's way instead of sliding along before it (looseProps.ts). */
    drag: 9,
    at: [0, -0.32] as const,
    /** Half length, height (18 inches), half width. */
    halfLength: 0.74,
    height: 0.457,
    halfWidth: 0.52,
    /** Its top lies a little to one side, where the last barrow was tipped. */
    peak: [-0.1, 0.03] as const,
    stones: 110,
    /** Metres of heap to one print of the macadam picture (textures.ts). */
    printM: 2.4,
  },
  shovel: { x: 0.2, z: -0.34, lean: 0.24, length: 1.0 },
  colours: {
    timber: 0x8a765a,
    lampIron: 0x35342f,
    /** Tint over the gravel picture, and the bare colour of the single stones. */
    gravel: 0xd8d0c0,
    metal: 0x9c917c,
    shaft: 0x9a7b52,
    blade: 0x4a4641,
  },
  /** The globe by day (dull glass over a cold burner) and the paraffin flame behind it by night. */
  glass: { ...LAMP_GLASS[GLASS_COLOUR], lit: 1.35 },
  /** What the flame does around it, as at the street lamps: a halo, and a faint pool of light on the road and the heap. */
  light: { haloM: 1.1, poolM: 2.6, pool: 0.85 },
  /** A lantern of 1914 went out when knocked over (H-111): this far from its place it is out. */
  outAfterM: 0.08,
} as const;

/** Height of the heap over the road at a place in the group's frame: a slumped mound with a soft foot, 0 outside it. */
export function heapHeight(x: number, z: number): number {
  const H = ROAD_REPAIR.heap;
  const u = (x - H.at[0]) / H.halfLength;
  const v = (z - H.at[1]) / H.halfWidth;
  const turn = Math.atan2(v, u);
  const edge = 1 - 0.07 * (1 + Math.sin(turn * 3 + 0.7)) * 0.5 - 0.05 * (1 + Math.sin(turn * 5 + 2.1)) * 0.5;
  const d = Math.hypot(u, v) / edge;
  if (d >= 1) return 0;
  // The top is pulled aside, the foot stays where it is.
  const pull = 1 - d * d;
  const e = Math.min(1, Math.hypot(u - (H.peak[0] / H.halfLength) * pull, v - (H.peak[1] / H.halfWidth) * pull) / edge);
  const lumps = 0.018 * Math.sin(x * 11 + 1.3) * Math.sin(z * 13 + 0.4) * pull;
  return Math.max(0, H.height * Math.pow(1 - e * e, 1.35) + lumps * (1 - e));
}

/** The law asked for the light from sunset to sunrise, so by day the lamp is out. `night` runs 0 to 1, and so does the glow. */
export function roadLampGlow(night: number, flicker = 1): number {
  return night <= 0.08 ? 0 : Math.min(1, night) * flicker;
}
