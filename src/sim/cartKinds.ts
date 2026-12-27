/**
 * The horse-drawn carts of the town (C-140): one row per kind. HISTORY.md H-084 says what is documented and what is
 * inferred for each of them.
 *
 *   CART_KINDS (this file)  ->  cartGeometry.ts (rows to triangles)  ->  cartBodies.ts (three.js meshes)
 *
 * A new cart is a new row: nothing else knows about milk or bread. The row also carries what the simulation needs: the
 * crash box, the wheels' radius and stand, and the driver's place.
 *
 * Frame: metres, origin on the ground, +Z towards the horse, +Y up. The joint with the horse (harnessedHorse.ts) is the
 * same for every kind, see CART_JOINT. Pure data: no DOM, no three.js.
 */
import type { BoxShape } from './carFootprint';

/** Where horse and cart meet. Both sides are built to it, so neither may move it alone. */
export const CART_JOINT = {
  /** The horse's origin, on the ground between its feet. */
  horseZ: 1.72,
  /** The shafts beside the horse, straight to the tips at its shoulder: 0.70 of its height at the withers, H-142. */
  shaftX: 0.39,
  shaftY: 1.16,
  shaftTipZ: 2.7,
  /** Nothing of the cart reaches further forward than this at the height of the horse's rump. */
  bodyFrontZ: 0.5,
} as const;

/** Paints and stuffs, as the eye sees them (sRGB). */
export const CART_PAINTS = {
  iron: 0x2a2a2b,
  timber: 0x7b5b3c,
  deck: 0x8a7151,
  cream: 0xc9ab66,
  black: 0x23211f,
  maroon: 0x5d1f22,
  drayBlue: 0x3d566c,
  redOxide: 0x8c3a2a,
  breweryGreen: 0x2c4632,
  stone: 0xb09f7c,
  bakerBrown: 0x4b2b1f,
  bakerTrim: 0xa98a52,
  canvas: 0xa39a82,
  oak: 0x7c5432,
  oakEnd: 0x8d6540,
  sack: 0xa99166,
  wicker: 0xa5814c,
  loaf: 0xb9803f,
  tin: 0xb4b8b6,
  brass: 0xb98e3e,
} as const;
export type CartPaint = keyof typeof CART_PAINTS;

export type V3 = readonly [number, number, number];
type Outline = readonly (readonly [number, number])[];

/** Painted words. All of them share one texture; no trader's name that HISTORY.md does not vouch for. */
export const CART_SIGNS = {
  pureNewMilk: { text: 'PURE NEW MILK', ground: '#5d1f22', letters: '#dcb866', size: [0.82, 0.15] },
  milkSide: { text: 'NEW MILK', ground: '#5d1f22', letters: '#dcb866', size: [0.52, 0.12] },
  baker: { text: 'BAKER', ground: '#4b2b1f', letters: '#dfc27c', size: [1.0, 0.25] },
  bread: { text: 'BREAD', ground: '#4b2b1f', letters: '#dfc27c', size: [0.92, 0.23] },
  carrier: { text: 'CARRIER', ground: '#d8d2c0', letters: '#39414a', size: [0.36, 0.13] },
  brewery: { text: 'NORTH OTAGO BREWERY', ground: '#243b2a', letters: '#f3e7cb', size: [2.1, 0.2] },
} as const satisfies Record<string, { text: string; ground: string; letters: string; size: readonly [number, number] }>;
export type CartSign = keyof typeof CART_SIGNS;

/** One piece of a body or its load. `both` adds the mirror image on the cart's other side. */
export type CartPiece =
  /** A board or block: centre, size and an optional turn about X and Y. */
  | { k: 'box'; at: V3; size: V3; paint: CartPaint; both?: true; turnX?: number; turnY?: number }
  /** A side board seen from the side: its upper edge as [z, y] from back to front, over a straight or shaped foot. */
  | { k: 'side'; x: number; thick: number; top: Outline; foot: number | Outline; paint: CartPaint; lean?: number }
  /** A cross board seen from the front: its upper edge as [x, y] from right to left, over a straight foot. */
  | { k: 'cross'; z: number; thick: number; top: Outline; foot: number; paint: CartPaint }
  /** A round or square bar from one point to another. */
  | { k: 'bar'; from: V3; to: V3; r: number; rEnd?: number; paint: CartPaint; both?: true; sides?: 4 }
  /** A turned thing standing at `at`: [radius, height, paint of the band below this point]. */
  | { k: 'turned'; at: V3; profile: readonly (readonly [number, number, CartPaint])[]; both?: true; metal?: true }
  /** A stuffed sack lying along Z. */
  | { k: 'sack'; at: V3; size: V3; turnY?: number; paint: CartPaint }
  /** Lettering on a face of the cart. */
  | { k: 'sign'; sign: CartSign; face: 'sides' | 'front' | 'back'; at: V3 };

/** Middle of a footboard's top. It slopes up to the front by FOOTBOARD_SLOPE. */
export type Footboard = readonly [y: number, z: number];

export interface CartWheel {
  /** To the outside of the iron tyre: the wheel stands on the ground and turns at speed / radius. */
  radius: number;
  width: number;
  spokes: number;
  /** From the cart's middle to the middle of the tyre. */
  x: number;
  /** The rim stands this far outside the nave (a cart wheel is dished). */
  dish: number;
  paint: CartPaint;
}

export interface CartKind {
  /** For people reading the code or a QA report. */
  label: string;
  wheel: CartWheel;
  /** The axle, and how far its middle hangs below the hubs (a float's cranked axle). */
  axle: { z: number; drop: number };
  /** Where the shafts leave the body, before they reach the joint's line. */
  shaft: { from: V3; paint: CartPaint };
  pieces: readonly CartPiece[];
  /** Where the driver's soles stand, or the top of the seat he sits on and the footboard under his soles. */
  driver: { pose: 'stands'; at: V3 } | { pose: 'sits'; at: V3; soles: Footboard };
  /** Plan box for crashes: horse, cart and wheels (DynamicObstacle.box). */
  box: BoxShape;
}

// ---------------------------------------------------------------------------
// Things the rows share
// ---------------------------------------------------------------------------

/** A churn for the milk round, wide at the foot, with a tap low at the back. */
const roundChurn = (x: number, y: number, z: number): CartPiece[] => [
  {
    k: 'turned', at: [x, y, z], metal: true,
    profile: [
      [0.215, 0, 'tin'], [0.215, 0.045, 'brass'], [0.19, 0.33, 'tin'], [0.196, 0.335, 'brass'], [0.194, 0.365, 'brass'], [0.182, 0.37, 'tin'],
      [0.138, 0.66, 'tin'], [0.152, 0.7, 'brass'], [0.152, 0.74, 'brass'], [0.166, 0.745, 'tin'], [0.11, 0.79, 'tin'], [0.034, 0.805, 'tin'],
      [0.034, 0.86, 'brass'], [0, 0.872, 'brass'],
    ],
  },
  { k: 'bar', from: [x, y + 0.075, z - 0.2], to: [x, y + 0.065, z - 0.285], r: 0.014, paint: 'brass' },
  { k: 'bar', from: [x, y + 0.1, z - 0.262], to: [x, y + 0.03, z - 0.268], r: 0.011, paint: 'brass' },
];

/** The hand can the milkman carries to the doors. */
const handCan = (x: number, y: number, z: number): CartPiece[] => [
  {
    k: 'turned', at: [x, y, z], metal: true,
    profile: [[0.13, 0, 'tin'], [0.13, 0.3, 'tin'], [0.137, 0.305, 'brass'], [0.137, 0.33, 'brass'], [0.05, 0.36, 'tin'], [0, 0.365, 'tin']],
  },
];

/** A measure hanging by its hook. */
const measure = (x: number, y: number, z: number, r: number, h: number): CartPiece => ({
  k: 'turned', at: [x, y, z], metal: true, profile: [[0, 0, 'tin'], [r, 0.001, 'tin'], [r, h, 'tin'], [r * 0.9, h, 'brass']],
});

/** A beer cask on end: bulging staves, four iron hoops, the head sunk below the staves' ends. */
export function caskProfile(bilge: number, head: number, height: number): readonly (readonly [number, number, CartPaint])[] {
  const at = (t: number, paint: CartPaint) => [head + (bilge - head) * (1 - (2 * t - 1) ** 2), t * height, paint] as const;
  return [
    at(0, 'oak'), at(0.08, 'iron'), at(0.24, 'oak'), at(0.31, 'iron'), at(0.5, 'oak'), at(0.69, 'oak'), at(0.76, 'iron'), at(0.92, 'oak'), at(1, 'iron'),
    [head - 0.025, height, 'oak'], [head - 0.03, height - 0.03, 'oak'], [0, height - 0.03, 'oakEnd'],
  ];
}

const row = (n: number, from: number, to: number): number[] => Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));

/**
 * The carrier's cart, measured on J. Searle's (H-142, REF-048; camera and marks in tools/measure/solid/carrier-cart.json): planked sides
 * between the wheels, two rails above them on three posts, the body balanced on its axle and tipped up with the shafts. The picture gives
 * shares of the wheel; the man on it and the usual cart wheel make that 1.42 m. Heights are at the tail and at the nose, metres from the
 * ground; places along the cart are from the axle. Guesses: `half` (the body's width, between the naves) and the depth of the springs.
 */
export const CARRIER_CART = {
  wheel: 0.71, track: 1.53, tail: -1.01, nose: 0.945, half: 0.6,
  floor: [0.953, 1.073], plank: [1.318, 1.462], lowRail: [1.444, 1.554], topRail: [1.599, 1.727],
} as const;
const CARRIER_AXLE_Z = -0.46;
/** A height of the carrier's cart at a place along it, in the joint's frame. */
const carrierAt = ([tail, nose]: readonly [number, number], z: number): number =>
  tail + ((nose - tail) * (z - CARRIER_AXLE_Z - CARRIER_CART.tail)) / (CARRIER_CART.nose - CARRIER_CART.tail);
const CARRIER_TILT = Math.atan((CARRIER_CART.floor[1] - CARRIER_CART.floor[0]) / (CARRIER_CART.nose - CARRIER_CART.tail));
const carrierBody = (paint: CartPaint): CartPiece[] => {
  const { half, tail, nose, floor, plank, lowRail, topRail } = CARRIER_CART;
  const [z0, z1] = [CARRIER_AXLE_Z + tail, CARRIER_AXLE_Z + nose];
  const mid = (z0 + z1) / 2;
  const long = (z1 - z0) / Math.cos(CARRIER_TILT);
  const line = (h: readonly [number, number], up = 0, over = 0): Outline => [z0 - over, z1 + over].map((z) => [z, carrierAt(h, z) + up] as const);
  const lying = (x: number, up: number, size: V3, colour: CartPaint, both?: true): CartPiece => (
    { k: 'box', at: [x, carrierAt(floor, mid) + up, mid], size, paint: colour, turnX: -CARRIER_TILT, both });
  const rail = (h: readonly [number, number], over: number, r: number): CartPiece => (
    { k: 'bar', from: [half + 0.03, carrierAt(h, z0 - over), z0 - over], to: [half + 0.03, carrierAt(h, z1 + over), z1 + over], r, paint, both: true, sides: 4 });
  return [
    // Sills, cross bearers and the floor.
    lying(0.44, -0.045, [0.08, 0.1, long], paint, true),
    ...row(4, z0 + 0.1, z1 - 0.1).map((z): CartPiece => ({ k: 'box', at: [0, carrierAt(floor, z) - 0.015, z], size: [half * 2 - 0.04, 0.05, 0.07], paint })),
    lying(0, 0.03, [half * 2 - 0.02, 0.035, long], 'deck'),
    // Planked sides on a ledge, front board and tailboard.
    { k: 'side', x: half, thick: 0.03, top: line(plank), foot: line(floor), paint },
    lying(half + 0.022, 0.025, [0.03, 0.05, long], 'timber', true),
    { k: 'cross', z: z1 - 0.02, thick: 0.03, top: [[-half, plank[1]], [-0.42, plank[1] + 0.02], [-0.2, plank[1] + 0.07], [0.2, plank[1] + 0.07], [0.42, plank[1] + 0.02], [half, plank[1]]], foot: floor[1], paint },
    { k: 'cross', z: z0 + 0.02, thick: 0.03, top: [[-half, plank[0]], [half, plank[0]]], foot: floor[0], paint },
    // Two rails on three posts.
    rail(lowRail, 0.02, 0.022),
    rail(topRail, 0.05, 0.02),
    ...[z0 + 0.02, mid + 0.29, z1 - 0.02].map((z): CartPiece => (
      { k: 'bar', from: [half + 0.03, carrierAt(floor, z), z], to: [half + 0.03, carrierAt(topRail, z) + 0.02, z], r: 0.016, paint: 'iron', both: true, sides: 4 })),
    { k: 'sign', sign: 'carrier', face: 'sides', at: [half + 0.017, carrierAt(floor, z1 - 0.26) + 0.24, z1 - 0.26] },
    // Springs on the axle.
    { k: 'box', at: [0.53, 0.83, CARRIER_AXLE_Z], size: [0.055, 0.03, 0.55], paint: 'iron', both: true },
    { k: 'box', at: [0.53, 0.865, CARRIER_AXLE_Z], size: [0.055, 0.03, 0.95], paint: 'iron', both: true },
    { k: 'box', at: [0.53, 0.77, CARRIER_AXLE_Z], size: [0.07, 0.1, 0.09], paint: 'iron', both: true },
    ...[-0.46, 0.46].map((z): CartPiece => ({ k: 'bar', from: [0.53, 0.86, CARRIER_AXLE_Z + z], to: [0.5, carrierAt(floor, CARRIER_AXLE_Z + z), CARRIER_AXLE_Z + z], r: 0.014, paint: 'iron', both: true })),
  ];
};
/** Sacks laid across the cart: [place along it, height of the middle above the floor, turn]. */
const carrierSacks = (lots: readonly (readonly [number, number, number])[]): CartPiece[] =>
  lots.map(([z, up, turn]) => ({ k: 'sack', at: [0, carrierAt(CARRIER_CART.floor, z) + up, z], size: [0.58, 0.29, 1.02], turnY: Math.PI / 2 + turn, paint: 'sack' }));

/** The brewery's two-wheeled dray: open deck on two long sills between the wheels. */
const DRAY = { deckTop: 1.02, front: 0.2, tail: -2.08, half: 0.66 } as const;
const drayDeck = (paint: CartPaint): CartPiece[] => {
  const { deckTop, front, tail, half } = DRAY;
  const mid = (front + tail) / 2;
  const long = front - tail;
  return [
    { k: 'box', at: [0.46, deckTop - 0.115, mid + 0.02], size: [0.09, 0.13, long + 0.04], paint, both: true },
    ...row(4, tail + 0.12, front - 0.12).map((z): CartPiece => ({ k: 'box', at: [0, deckTop - 0.07, z], size: [half * 2 - 0.02, 0.05, 0.08], paint })),
    ...row(5, -0.528, 0.528).map((x): CartPiece => ({ k: 'box', at: [x, deckTop - 0.02, mid], size: [0.256, 0.04, long], paint: 'deck' })),
    { k: 'box', at: [0.57, 0.76, -0.88], size: [0.1, 0.16, 0.2], paint: 'iron', both: true },
    { k: 'box', at: [0, deckTop - 0.03, front + 0.03], size: [half * 2 + 0.02, 0.09, 0.06], paint },
    { k: 'box', at: [0, deckTop - 0.03, tail - 0.02], size: [half * 2 + 0.02, 0.09, 0.05], paint: 'iron' },
    // Prop sticks that hold a two-wheeled cart level when the horse is out, hung up under the sills.
    { k: 'bar', from: [0.46, 0.8, 0.1], to: [0.46, 0.72, -0.62], r: 0.02, paint: 'timber', both: true, sides: 4 },
  ];
};
export const FOOTBOARD_SLOPE = 0.12;
/**
 * Seats and footboards are placed for a grown man (people/driving.ts): the board lies 40 to 46 cm under the seat and 35 to 45 cm
 * ahead of its middle, so that his thighs lie on the seat and his soles on the board.
 */
const footboard = ([y, z]: Footboard, width: number, from: Footboard): CartPiece[] => {
  const x = width / 2 - 0.06;
  return [
    { k: 'box', at: [0, y - 0.019, z - 0.03], size: [width, 0.03, 0.22], paint: 'deck', turnX: -FOOTBOARD_SLOPE },
    { k: 'bar', from: [x, y - 0.03, z + 0.04], to: [x, ...from], r: 0.012, paint: 'iron', both: true },
  ];
};
/** The carter's bench across the front of a dray. */
const drayBench = (paint: CartPaint, { at: [, y, z], soles }: { at: V3; soles: Footboard }): CartPiece[] => [
  { k: 'box', at: [0, y - 0.025, z], size: [1.24, 0.05, 0.32], paint },
  { k: 'box', at: [0.56, (y - 0.05 + DRAY.deckTop) / 2, z], size: [0.05, y - 0.05 - DRAY.deckTop, 0.26], paint, both: true },
  ...footboard(soles, 0.66, [DRAY.deckTop - 0.05, 0.2]),
];

/** The drivers' seats: the load behind them says how far back a man can sit, the horse's rump how far his feet may reach. */
const SEATS = {
  bread: { at: [0, 1.75, -0.1], soles: [1.34, 0.31] },
  grain: { at: [0, 1.57, -0.1], soles: [1.16, 0.29] },
  brewery: { at: [0, 1.45, 0.08], soles: [1.03, 0.44] },
} as const satisfies Record<string, { at: V3; soles: Footboard }>;

// The float's body from the side: the rail rises to a hump over the axle, and a shaped board stands on it.
const FLOAT_RAIL: Outline = [[-1.12, 1.12], [-0.98, 1.15], [-0.76, 1.23], [-0.5, 1.26], [-0.22, 1.23], [0.06, 1.15], [0.24, 1.12]];
const FLOAT_BOARD_FOOT: Outline = [[-0.94, 1.16], [-0.86, 1.2], [-0.76, 1.24], [-0.5, 1.27], [-0.22, 1.24], [-0.08, 1.19], [0.02, 1.16]];
const FLOAT_BOARD: Outline = [[-0.94, 1.25], [-0.86, 1.42], [-0.76, 1.53], [-0.5, 1.58], [-0.22, 1.53], [-0.08, 1.4], [0.02, 1.22]];

export const CART_KINDS = {
  /** Milk float: low floor on a cranked axle between tall wheels, open at the back, two churns with taps, driver standing. */
  milk: {
    label: 'milk float',
    wheel: { radius: 0.65, width: 0.05, spokes: 14, x: 0.76, dish: 0.03, paint: 'cream' },
    axle: { z: -0.5, drop: 0.19 },
    shaft: { from: [0.55, 0.9, 0.16], paint: 'cream' },
    pieces: [
      { k: 'box', at: [0, 0.545, -0.44], size: [1.2, 0.05, 1.4], paint: 'deck' },
      { k: 'box', at: [0, 0.52, -1.14], size: [1.26, 0.08, 0.05], paint: 'cream' },
      { k: 'side', x: 0.61, thick: 0.03, top: [[-1.12, 1.0], [0.24, 1.0]], foot: 0.5, paint: 'cream' },
      { k: 'side', x: 0.612, thick: 0.034, top: FLOAT_RAIL, foot: 1.0, paint: 'black' },
      { k: 'side', x: 0.612, thick: 0.05, top: FLOAT_RAIL.map(([z, y]) => [z, y + 0.03] as const), foot: FLOAT_RAIL, paint: 'cream' },
      { k: 'side', x: 0.612, thick: 0.028, top: FLOAT_BOARD, foot: FLOAT_BOARD_FOOT, paint: 'maroon' },
      ...[-1.12, -0.62, -0.12, 0.24].map((z): CartPiece => ({ k: 'box', at: [0.632, 0.77, z], size: [0.03, 0.5, 0.05], paint: 'cream', both: true })),
      { k: 'box', at: [0.63, 0.99, -0.44], size: [0.04, 0.035, 1.4], paint: 'cream', both: true },
      { k: 'cross', z: 0.24, thick: 0.03, top: [[-0.6, 1.0], [0.6, 1.0]], foot: 0.5, paint: 'cream' },
      { k: 'cross', z: 0.244, thick: 0.034, top: [[-0.6, 1.12], [-0.3, 1.18], [0, 1.23], [0.3, 1.18], [0.6, 1.12]], foot: 1.0, paint: 'black' },
      { k: 'cross', z: 0.24, thick: 0.028, top: [[-0.5, 1.2], [-0.42, 1.36], [-0.3, 1.41], [0, 1.45], [0.3, 1.41], [0.42, 1.36], [0.5, 1.2]], foot: 1.12, paint: 'maroon' },
      { k: 'sign', sign: 'pureNewMilk', face: 'front', at: [0, 1.31, 0.262] },
      { k: 'sign', sign: 'milkSide', face: 'sides', at: [0.633, 1.46, -0.5] },
      // Reins rail over the front board, with a scroll at each end.
      { k: 'bar', from: [-0.3, 1.52, 0.24], to: [0.3, 1.52, 0.24], r: 0.009, paint: 'iron' },
      { k: 'bar', from: [0.26, 1.4, 0.24], to: [0.3, 1.53, 0.24], r: 0.009, paint: 'iron', both: true },
      // Splash boards over the wheels.
      { k: 'box', at: [0.76, 1.34, -0.5], size: [0.17, 0.018, 0.56], paint: 'cream', both: true },
      { k: 'box', at: [0.76, 1.305, -0.1], size: [0.17, 0.018, 0.27], paint: 'cream', both: true, turnX: 0.27 },
      { k: 'box', at: [0.76, 1.305, -0.9], size: [0.17, 0.018, 0.27], paint: 'cream', both: true, turnX: -0.27 },
      { k: 'bar', from: [0.63, 1.31, -0.5], to: [0.82, 1.325, -0.5], r: 0.009, paint: 'iron', both: true },
      // Springs outside the body, and the step hung behind.
      { k: 'box', at: [0.665, 0.735, -0.5], size: [0.045, 0.03, 0.9], paint: 'iron', both: true },
      { k: 'box', at: [0.665, 0.705, -0.5], size: [0.045, 0.03, 0.5], paint: 'iron', both: true },
      { k: 'bar', from: [0.2, 0.5, -1.13], to: [0.2, 0.34, -1.24], r: 0.012, paint: 'iron', both: true },
      { k: 'box', at: [0, 0.33, -1.25], size: [0.52, 0.03, 0.15], paint: 'timber' },
      ...roundChurn(0.27, 0.57, -0.86),
      ...roundChurn(-0.27, 0.57, -0.86),
      ...handCan(0.38, 0.57, -0.36),
      measure(0.5, 0.9, -1.13, 0.05, 0.12),
      measure(0.38, 0.93, -1.13, 0.038, 0.09),
      { k: 'bar', from: [0.6, 1.02, -1.12], to: [0.33, 1.02, -1.12], r: 0.008, paint: 'iron' },
    ],
    driver: { pose: 'stands', at: [-0.04, 0.575, -0.16] },
    box: { halfWidth: 0.95, front: 3.05, rear: 1.4 },
  },

  /** Baker's cart: a shut box high over the axle, doors behind, basket on the railed roof, driver on top in front. */
  bread: {
    label: "baker's cart",
    wheel: { radius: 0.74, width: 0.055, spokes: 14, x: 0.79, dish: 0.03, paint: 'bakerTrim' },
    axle: { z: -0.62, drop: 0 },
    shaft: { from: [0.46, 0.93, 0.0], paint: 'bakerTrim' },
    pieces: [
      { k: 'box', at: [0.46, 0.89, -0.66], size: [0.07, 0.08, 1.6], paint: 'bakerTrim', both: true },
      { k: 'box', at: [0, 0.945, -0.68], size: [1.12, 0.04, 1.5], paint: 'bakerBrown' },
      { k: 'side', x: 0.57, thick: 0.03, top: [[-1.42, 1.62], [0.04, 1.62]], foot: 0.94, paint: 'bakerBrown', lean: 0.09 },
      // The cheek that runs forward and down to the driver's toe board.
      { k: 'side', x: 0.57, thick: 0.03, top: [[0.04, 1.5], [0.14, 1.3], [0.28, 1.2], [0.4, 1.18]], foot: [[0.04, 0.94], [0.14, 0.96], [0.28, 1.04], [0.4, 1.12]], paint: 'bakerBrown', lean: 0.09 },
      { k: 'box', at: [0, 1.13, 0.3], size: [1.1, 0.03, 0.26], paint: 'deck', turnX: -0.25 },
      { k: 'cross', z: 0.04, thick: 0.03, top: [[-0.6, 1.62], [0.6, 1.62]], foot: 0.94, paint: 'bakerBrown' },
      { k: 'cross', z: -1.42, thick: 0.03, top: [[-0.6, 1.62], [0.6, 1.62]], foot: 0.94, paint: 'bakerBrown' },
      // Mouldings along the sides, and the corner posts.
      { k: 'box', at: [0.606, 1.075, -0.69], size: [0.025, 0.03, 1.46], paint: 'bakerTrim', both: true },
      { k: 'box', at: [0.64, 1.4, -0.69], size: [0.025, 0.03, 1.46], paint: 'bakerTrim', both: true },
      { k: 'sign', sign: 'baker', face: 'sides', at: [0.632, 1.235, -0.69] },
      // Doors behind: two leaves, the trade painted across them, a slatted vent above, strap hinges.
      { k: 'box', at: [0.26, 1.21, -1.44], size: [0.46, 0.44, 0.02], paint: 'bakerBrown', both: true },
      { k: 'box', at: [0, 1.21, -1.452], size: [0.03, 0.44, 0.02], paint: 'bakerTrim' },
      ...[1.0, 1.42].map((y): CartPiece => ({ k: 'box', at: [0, y, -1.45], size: [1.02, 0.025, 0.02], paint: 'bakerTrim' })),
      ...[1.48, 1.52, 1.56].map((y): CartPiece => ({ k: 'box', at: [0, y, -1.447], size: [0.7, 0.018, 0.03], paint: 'bakerTrim', turnX: 0.6 })),
      { k: 'box', at: [0.42, 1.1, -1.456], size: [0.16, 0.022, 0.012], paint: 'iron', both: true },
      { k: 'sign', sign: 'bread', face: 'back', at: [0, 1.28, -1.468] },
      // Roof: three slopes for the camber, a moulding under it, rails all round.
      { k: 'box', at: [0, 1.625, -0.69], size: [1.36, 0.035, 1.56], paint: 'bakerTrim' },
      { k: 'box', at: [0, 1.66, -0.69], size: [1.24, 0.045, 1.52], paint: 'canvas' },
      { k: 'box', at: [0, 1.69, -0.69], size: [0.8, 0.03, 1.5], paint: 'canvas' },
      { k: 'bar', from: [0.6, 1.83, -1.4], to: [0.6, 1.83, -0.18], r: 0.009, paint: 'iron', both: true },
      { k: 'bar', from: [-0.6, 1.83, -1.4], to: [0.6, 1.83, -1.4], r: 0.009, paint: 'iron' },
      ...[-1.4, -0.8, -0.18].map((z): CartPiece => ({ k: 'bar', from: [0.6, 1.66, z], to: [0.6, 1.83, z], r: 0.009, paint: 'iron', both: true })),
      // Seat pad for the driver, and the delivery basket behind.
      { k: 'box', at: [0, 1.725, -0.1], size: [0.7, 0.05, 0.36], paint: 'black' },
      ...footboard(SEATS.bread.soles, 0.9, [1.3, 0.055]),
      {
        k: 'turned', at: [0, 1.7, -0.82],
        profile: [
          [0.23, 0, 'wicker'], [0.25, 0.07, 'wicker'], [0.262, 0.08, 'timber'], [0.27, 0.12, 'timber'], [0.262, 0.13, 'wicker'],
          [0.285, 0.21, 'wicker'], [0.305, 0.215, 'timber'], [0.305, 0.25, 'timber'], [0.275, 0.25, 'timber'], [0.25, 0.13, 'timber'], [0, 0.13, 'timber'],
        ],
      },
      { k: 'bar', from: [0.29, 1.93, -0.82], to: [0.17, 2.18, -0.82], r: 0.014, paint: 'wicker', both: true },
      { k: 'bar', from: [-0.17, 2.18, -0.82], to: [0.17, 2.18, -0.82], r: 0.014, paint: 'wicker' },
      { k: 'sack', at: [-0.14, 1.96, -0.8], size: [0.16, 0.16, 0.36], paint: 'loaf' },
      { k: 'sack', at: [0.02, 1.99, -0.84], size: [0.16, 0.17, 0.38], paint: 'loaf', turnY: 0.2 },
      { k: 'sack', at: [0.17, 1.96, -0.82], size: [0.15, 0.16, 0.32], paint: 'loaf', turnY: -0.15 },
      // Long springs under the sills.
      { k: 'box', at: [0.6, 0.83, -0.62], size: [0.05, 0.03, 1.05], paint: 'iron', both: true },
      { k: 'box', at: [0.6, 0.8, -0.62], size: [0.05, 0.03, 0.6], paint: 'iron', both: true },
      { k: 'bar', from: [0.3, 0.86, -1.44], to: [0.3, 0.56, -1.47], r: 0.012, paint: 'iron', both: true },
      { k: 'box', at: [0, 0.55, -1.47], size: [0.7, 0.03, 0.14], paint: 'timber' },
    ],
    driver: { pose: 'sits', ...SEATS.bread },
    box: { halfWidth: 0.95, front: 3.05, rear: 1.6 },
  },

  /** Carrier's cart with sacks of grain: planked sides and rails (H-142), blue body and red wheels. He sits on a board across the sides. */
  grain: {
    label: 'grain dray',
    wheel: { radius: CARRIER_CART.wheel, width: 0.075, spokes: 14, x: CARRIER_CART.track / 2, dish: 0.02, paint: 'redOxide' },
    axle: { z: CARRIER_AXLE_Z, drop: 0 },
    shaft: { from: [0.44, carrierAt(CARRIER_CART.floor, 0.3) + 0.01, 0.3], paint: 'timber' },
    pieces: [
      ...carrierBody('drayBlue'),
      { k: 'box', at: [0, SEATS.grain.at[1] - 0.02, SEATS.grain.at[2]], size: [1.32, 0.04, 0.28], paint: 'timber' },
      ...footboard(SEATS.grain.soles, 0.66, [1.09, 0.3]),
      ...carrierSacks([[-0.55, 0.2, 0.03], [-1.1, 0.2, -0.03], [-0.56, 0.46, -0.05], [-1.11, 0.46, 0.04], [-0.58, 0.71, 0.03], [-1.13, 0.71, -0.04], [-0.86, 0.95, 0.09]]),
    ],
    driver: { pose: 'sits', ...SEATS.grain },
    box: { halfWidth: 0.92, front: 3.05, rear: 1.6 },
  },

  /** North Otago Brewery's export dray: the same deck without sides, six casks on end behind iron rails. */
  brewery: {
    label: 'brewery dray',
    wheel: { radius: 0.7, width: 0.085, spokes: 12, x: 0.8, dish: 0.02, paint: 'breweryGreen' },
    axle: { z: -0.88, drop: 0 },
    shaft: { from: [0.46, 0.9, 0.1], paint: 'stone' },
    pieces: [
      ...drayDeck('breweryGreen'),
      { k: 'box', at: [0.665, 0.96, -0.94], size: [0.03, 0.24, 2.26], paint: 'breweryGreen', both: true },
      { k: 'sign', sign: 'brewery', face: 'sides', at: [0.69, 0.96, -0.94] },
      { k: 'bar', from: [0.68, 1.42, 0.02], to: [0.68, 1.42, -2.08], r: 0.013, paint: 'iron', both: true },
      ...row(4, -2.08, 0.02).map((z): CartPiece => ({ k: 'bar', from: [0.68, 1.0, z], to: [0.68, 1.42, z], r: 0.012, paint: 'iron', both: true })),
      { k: 'bar', from: [-0.68, 1.42, -2.08], to: [0.68, 1.42, -2.08], r: 0.013, paint: 'iron' },
      ...drayBench('breweryGreen', SEATS.brewery),
      ...[-0.4, -1.06, -1.73].flatMap((z, i): CartPiece[] => [
        { k: 'turned', at: [0.332, 1.02, z], profile: caskProfile(0.325, 0.275, 0.8) },
        { k: 'turned', at: [-0.332, 1.02, z + (i === 1 ? 0.01 : 0)], profile: caskProfile(0.325, 0.275, 0.8) },
      ]),
    ],
    driver: { pose: 'sits', ...SEATS.brewery },
    box: { halfWidth: 0.95, front: 3.05, rear: 2.15 },
  },
} as const satisfies Record<string, CartKind>;

export type CartKindId = keyof typeof CART_KINDS;
