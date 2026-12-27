/**
 * A street that does not follow the world's axes (C-231). Plain numbers, imports only types.
 *
 * Roads, footpaths and crash boxes are rectangles with sides along x and z. One in a slanting street stays such a rectangle, written as if the
 * street ran due north, and says so by its `frame`: a corner and an angle. Whoever asks about a point of the world turns the point into
 * the frame, never the rectangle into the world. The functions here are the only place that knows about the angle; a rectangle without
 * a frame lies in the world as it is written.
 */
export interface StreetFrame {
  /** The corner about which the street is turned: the same point in the world and in the frame. */
  readonly x: number;
  readonly z: number;
  readonly cos: number;
  readonly sin: number;
  /** For three.js, Rapier and the car's footprint: the turn about the vertical of something square to the street. */
  readonly yaw: number;
}

export interface FramedRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  frame?: StreetFrame;
}

/** The other spelling, of roads and footpaths. */
export interface FramedGround {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  frame?: StreetFrame;
}

/** `leanDeg`: how far the street's north end leans to the sea (+x), as in TOWN_PLACE (townPlan.ts). */
export function streetFrame(corner: { x: number; z: number }, leanDeg: number): StreetFrame {
  const lean = (leanDeg * Math.PI) / 180;
  return { x: corner.x, z: corner.z, cos: Math.cos(lean), sin: Math.sin(lean), yaw: -lean };
}

export const localX = (f: StreetFrame | undefined, x: number, z: number): number => (f ? f.x + (x - f.x) * f.cos + (z - f.z) * f.sin : x);
export const localZ = (f: StreetFrame | undefined, x: number, z: number): number => (f ? f.z - (x - f.x) * f.sin + (z - f.z) * f.cos : z);
export const worldX = (f: StreetFrame | undefined, x: number, z: number): number => (f ? f.x + (x - f.x) * f.cos - (z - f.z) * f.sin : x);
export const worldZ = (f: StreetFrame | undefined, x: number, z: number): number => (f ? f.z + (x - f.x) * f.sin + (z - f.z) * f.cos : z);

/** Is the point of the world in the rectangle, or within `pad` of its sides? */
export function rectHas(r: FramedRect, x: number, z: number, pad = 0): boolean {
  const lx = localX(r.frame, x, z);
  const lz = localZ(r.frame, x, z);
  return lx >= r.minX - pad && lx <= r.maxX + pad && lz >= r.minZ - pad && lz <= r.maxZ + pad;
}

export function groundHas(g: FramedGround, x: number, z: number, pad = 0): boolean {
  const lx = localX(g.frame, x, z);
  const lz = localZ(g.frame, x, z);
  return lx >= g.xMin - pad && lx <= g.xMax + pad && lz >= g.zMin - pad && lz <= g.zMax + pad;
}

/** Its four corners in the world, in order round it. */
export const cornersOf = ({ frame: f, xMin, xMax, zMin, zMax }: FramedGround): [x: number, z: number][] =>
  [[xMin, zMin], [xMax, zMin], [xMax, zMax], [xMin, zMax]].map(([x, z]) => [worldX(f, x, z), worldZ(f, x, z)]);

/** Squared, so that the nearest of many is found without a root for each; 0 inside. */
export function rectDistSq(r: FramedRect, x: number, z: number, pad = 0): number {
  return outsideSq(localX(r.frame, x, z), localZ(r.frame, x, z), r.minX - pad, r.maxX + pad, r.minZ - pad, r.maxZ + pad);
}

export function groundDistSq(g: FramedGround, x: number, z: number): number {
  return outsideSq(localX(g.frame, x, z), localZ(g.frame, x, z), g.xMin, g.xMax, g.zMin, g.zMax);
}

function outsideSq(x: number, z: number, xMin: number, xMax: number, zMin: number, zMax: number): number {
  const dx = x < xMin ? xMin - x : x > xMax ? x - xMax : 0;
  const dz = z < zMin ? zMin - z : z > zMax ? z - zMax : 0;
  return dx * dx + dz * dz;
}

/** The middle of a rectangle in the world, and its turn. */
export function rectPlace(r: FramedRect): { x: number; z: number; yaw: number } {
  const x = (r.minX + r.maxX) * 0.5;
  const z = (r.minZ + r.maxZ) * 0.5;
  return { x: worldX(r.frame, x, z), z: worldZ(r.frame, x, z), yaw: r.frame?.yaw ?? 0 };
}

/**
 * Where somebody inside the rectangle (or within `pad` of it) comes out: the nearest side. `along` is the way along that side, away from
 * its middle as seen from `from`. Null for a point that is outside, or on the edge: whoever has been put there stays.
 */
export function pushOut(r: FramedRect, x: number, z: number, pad: number, from = { x, z }): { x: number; z: number; along: { x: number; z: number } } | null {
  if (!rectHas(r, x, z, pad)) return null;
  const f = r.frame;
  let lx = localX(f, x, z);
  let lz = localZ(f, x, z);
  const [west, east, north, south] = [Math.abs(lx - (r.minX - pad)), Math.abs(r.maxX + pad - lx), Math.abs(lz - (r.minZ - pad)), Math.abs(r.maxZ + pad - lz)];
  const nearest = Math.min(west, east, north, south);
  if (nearest === 0) return null;
  const sideways = nearest === west || nearest === east;
  if (nearest === west) lx = r.minX - pad;
  else if (nearest === east) lx = r.maxX + pad;
  else if (nearest === north) lz = r.minZ - pad;
  else lz = r.maxZ + pad;
  const ax = sideways ? 0 : localX(f, from.x, from.z) >= (r.minX + r.maxX) * 0.5 ? 1 : -1;
  const az = !sideways ? 0 : localZ(f, from.x, from.z) >= (r.minZ + r.maxZ) * 0.5 ? 1 : -1;
  return {
    x: worldX(f, lx, lz),
    z: worldZ(f, lx, lz),
    along: f ? { x: ax * f.cos - az * f.sin, z: ax * f.sin + az * f.cos } : { x: ax, z: az },
  };
}
