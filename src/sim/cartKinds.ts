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
  /**
   * Each shaft is one straight pole (H-150), from the cart's front (`shaft` of a cart) to its tip at the horse's shoulder. All pass
   * through one place, where the chain over the saddle carries them: 0.70 of the horse's height at the withers up (H-142).
   */
  shaftX: 0.39,
  shaftY: 1.16,
  shaftZ: 1.89,
  shaftTipZ: 2.7,
  /** How much they rise, metres a metre, as measured on three carts (H-150). The chains are hung for this; a cart may differ by 0.03. */
  shaftRise: 0.077,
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
  bakerBoard: 0x2a211d,
  bakerGear: 0xcdbd9c,
  bakerBody: 0x9c7a58,
  canvas: 0xa39a82,
  oak: 0x755a40,
  oakEnd: 0x8d7150,
  sack: 0xa99166,
  wicker: 0xa5814c,
  loaf: 0xb9803f,
  tin: 0xb4b8b6,
  brass: 0xb98e3e,
} as const;
export type CartPaint = keyof typeof CART_PAINTS;

export type V3 = readonly [number, number, number];
type Outline = readonly (readonly [number, number])[];

type CartWords = { text: string } | {
  /** Words in several places on one board: middle of each from the middle of the sign, and the size of its letters together. */
  groups: readonly { text: string; at: readonly [number, number]; size: readonly [number, number] }[];
};
export type CartLettering = CartWords & { ground: string; letters: string; size: readonly [number, number] };
/** Painted words. All of them share one texture; no trader's name that HISTORY.md does not vouch for. */
export const CART_SIGNS = {
  pureNewMilk: { text: 'PURE NEW MILK', ground: '#5d1f22', letters: '#dcb866', size: [0.82, 0.15] },
  milkSide: { text: 'NEW MILK', ground: '#5d1f22', letters: '#dcb866', size: [0.52, 0.12] },
  // Three groups under the raised top of the board, measured on REF-051 (H-146); the words are a guess.
  baker: {
    ground: '#2a211d', letters: '#dcb866', size: [0.99, 0.14],
    groups: [
      { text: 'FAMILY', at: [-0.314, -0.035], size: [0.355, 0.07] },
      { text: 'BREAD', at: [0.034, 0.024], size: [0.33, 0.08] },
      { text: 'BAKER', at: [0.351, -0.007], size: [0.285, 0.066] },
    ],
  },
  carrier: { text: 'CARRIER', ground: '#d8d2c0', letters: '#39414a', size: [0.36, 0.13] },
  brewery: { text: 'NORTH OTAGO BREWERY', ground: '#243b2a', letters: '#f3e7cb', size: [1.2, 0.13] },
} as const satisfies Record<string, CartLettering>;
export type CartSign = keyof typeof CART_SIGNS;

/** One piece of a body or its load. `both` adds the mirror image on the cart's other side. */
export type CartPiece =
  /** A board or block: centre, size and an optional turn about X and Y. */
  | { k: 'box'; at: V3; size: V3; paint: CartPaint; both?: true; turnX?: number; turnY?: number }
  /** A side board seen from the side: its upper edge as [z, y] from back to front, over a straight or shaped foot. */
  | { k: 'side'; x: number; thick: number; top: Outline; foot: number | Outline; paint: CartPaint; lean?: number }
  /** A cross board seen from the front: its upper edge as [x, y] from right to left, over a straight or shaped foot; `rake` m ahead for each metre up. */
  | { k: 'cross'; z: number; thick: number; top: Outline; foot: number | Outline; paint: CartPaint; rake?: number }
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
  /** Where the shafts leave the body: height and place along the cart. */
  shaft: { from: { y: number; z: number }; paint: CartPaint };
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

/** A beer cask on end: bulging staves, iron hoops, the upper rim pale as on every cask of REF-055, the head sunk below the staves' ends. */
export function caskProfile(bilge: number, head: number, height: number): readonly (readonly [number, number, CartPaint])[] {
  const at = (t: number, paint: CartPaint) => [head + (bilge - head) * (1 - (2 * t - 1) ** 2), t * height, paint] as const;
  return [
    at(0, 'oak'), at(0.08, 'iron'), at(0.24, 'oak'), at(0.31, 'iron'), at(0.5, 'oak'), at(0.69, 'oak'), at(0.76, 'iron'), at(0.93, 'oak'), at(1, 'stone'),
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

/**
 * The baker's cart, measured on the picture of an Oamaru baker, "Jamieson?, 1920" (H-144, REF-051; camera and marks in
 * tools/measure/solid/bakers-cart.json): an open body, square behind and swept down to a low front, and a lettered board that stands out
 * over the wheels on a ledge. Outlines are [place from the axle, height], metres, from the tail to the nose, for a wheel of 1.42 m (5 %
 * either way, as for the carrier's cart). `half`, how far out floor, body top and board stand, comes from J. Murray's cart of 1913
 * (REF-052), 5 cm either way. Guesses: what is written (the picture shows only the letters' thick strokes), the load under its
 * cover, the seat, everything behind the tailboard's edge, and the hues: the picture gives light wheels, panels a quarter darker and a
 * dark board; pale brown is Gilles's choice (27 Dec 2026), as a baker's cart of 1908 "finished in the natural wood" (H-145).
 */
export const BAKER_CART = {
  wheel: 0.71, track: 1.53,
  half: { floor: 0.55, top: 0.68, board: 0.72 },
  floor: [[-0.676, 1.008], [0.859, 1.043]],
  bodyTop: [[-0.802, 1.504], [0.242, 1.52]],
  /** From the body's top down to the low front. */
  sweep: [[0.283, 1.495], [0.315, 1.465], [0.347, 1.414], [0.379, 1.371], [0.42, 1.32], [0.487, 1.27], [0.561, 1.238], [0.691, 1.217], [0.859, 1.208]],
  ledge: [[-0.826, 1.627], [0.186, 1.645]],
  boardTop: [[-0.853, 1.712], [-0.812, 1.74], [-0.644, 1.742], [-0.526, 1.751], [-0.487, 1.779], [-0.33, 1.791], [-0.167, 1.794], [-0.149, 1.778], [-0.09, 1.766], [0.179, 1.762], [0.204, 1.713]],
  basket: { from: -0.877, to: -0.255, rim: 1.96, handle: 2.14, handleZ: -0.567 },
  seat: 1.77,
} as const;
const BAKER_AXLE_Z = -0.42;
const between = ([[z0, y0], [z1, y1]]: Outline, z: number): number => y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
/** A woven hamper with cut corners: walls of willow, darker rods round them, a stout rim. Middle, size and heights. */
const hamper = (x: number, z: number, wide: number, long: number, y0: number, y1: number): CartPiece[] => {
  const cut = 0.1;
  const [a, b] = [wide / 2 - 0.012, long / 2 - 0.012];
  const walls = [
    ...[1, -1].map((m) => [m * a, 0, 0.018, long - cut * 2, 0] as const), ...[1, -1].map((m) => [0, m * b, wide - cut * 2, 0.018, 0] as const),
    ...[1, -1].flatMap((m) => [1, -1].map((n) => [m * (a - cut / 2), n * (b - cut / 2), 0.018, cut * Math.SQRT2, -m * n * (Math.PI / 4)] as const)),
  ];
  const rods = [0.2, 0.42, 0.64].map((t) => [y0 + (y1 - y0) * t, 0.016, 0.01] as const);
  return walls.flatMap(([dx, dz, w, l, turnY]): CartPiece[] => [
    { k: 'box', at: [x + dx, (y0 + y1) / 2, z + dz], size: [w, y1 - y0, l], paint: 'wicker', turnY },
    ...[...rods, [y1 - 0.014, 0.034, 0.02] as const].map(([y, high, proud]): CartPiece => (
      { k: 'box', at: [x + dx, y, z + dz], size: [w + proud, high, l + proud], paint: 'timber', turnY })),
  ]);
};
const bakerBody = (): CartPiece[] => {
  const { half, floor, bodyTop, sweep, ledge, boardTop, basket, seat } = BAKER_CART;
  const A = BAKER_AXLE_Z;
  const put = (o: Outline, up = 0): Outline => o.map(([z, y]) => [A + z, y + up] as const);
  const [[tail], [nose]] = floor;
  const [[topTail, tailTop], [topNose]] = bodyTop;
  const lean = (half.top - half.floor) / (tailTop - floor[0][1]);
  const rake = (topTail - tail) / (tailTop - floor[0][1]);
  const out = (y: number) => half.floor + (y - floor[0][1]) * lean;
  // The raked tail edge: at its top corner the side has no height yet.
  const top: Outline = [bodyTop[0], [tail, between(bodyTop, tail)], bodyTop[1], ...sweep];
  const foot: Outline = top.map(([z], i) => (i === 0 ? bodyTop[0] : [z, between(floor, z)]));
  const lying = (o: Outline, x: number, up: number, size: readonly [number, number], paint: CartPaint, both?: true): CartPiece => {
    const [[z0, y0], [z1, y1]] = o;
    return { k: 'box', at: [x, (y0 + y1) / 2 + up, A + (z0 + z1) / 2], size: [size[0], size[1], z1 - z0], paint, both, turnX: -Math.atan((y1 - y0) / (z1 - z0)) };
  };
  const [cover, basketMid, basketLong] = [1.72, A + (basket.from + basket.to) / 2, basket.to - basket.from];
  const post = (z: number, up: number, z1 = z): CartPiece => (
    { k: 'bar', from: [out(between(floor, z)) + 0.022, between(floor, z), A + z], to: [out(up) + 0.022, up, A + z1], r: 0.014, paint: 'bakerGear', both: true, sides: 4 });
  return [
    { k: 'side', x: half.top, thick: 0.028, top: put(top), foot: put(foot), paint: 'bakerBody', lean },
    lying(floor, 0, 0.0, [half.floor * 2 - 0.02, 0.035], 'deck'),
    lying(floor, half.floor, -0.015, [0.07, 0.06], 'bakerGear', true),
    ...row(3, tail + 0.12, nose - 0.12).map((z): CartPiece => ({ k: 'box', at: [0, between(floor, z) - 0.045, A + z], size: [half.floor * 2 - 0.08, 0.05, 0.07], paint: 'timber' })),
    // Tailboard and front board.
    { k: 'cross', z: A + tail, thick: 0.03, top: [[-half.top, tailTop], [-half.floor, tailTop], [half.floor, tailTop], [half.top, tailTop]], foot: [[-half.top, tailTop], [-half.floor, floor[0][1]], [half.floor, floor[0][1]], [half.top, tailTop]], paint: 'bakerBody', rake },
    { k: 'cross', z: A + nose - 0.015, thick: 0.03, top: [[-out(1.208), 1.208], [-0.3, 1.225], [0.3, 1.225], [out(1.208), 1.208]], foot: floor[1][1], paint: 'bakerBody' },
    // Posts outside the panels, as they lean in the picture.
    post(-0.36, 1.468, -0.45), post(-0.02, 1.478, -0.131), post(0.28, 1.472, 0.199), post(0.462, 1.24),
    // The plank along the top, the ledge over the wheel on its irons, and the name board on it.
    lying([[-0.813, 1.541], [0.23, 1.556]], half.top + 0.01, 0, [0.04, 0.072], 'bakerBody', true),
    lying(ledge, half.board - 0.005, -0.021, [0.1, 0.042], 'bakerGear', true),
    ...[-0.6, 0.027].flatMap((z): CartPiece[] => [-0.03, 0.03].map((d) => ({ k: 'bar', from: [half.board, 1.59, A + z], to: [out(1.42) + 0.016, 1.42, A + z + d], r: 0.01, paint: 'iron', both: true }))),
    { k: 'side', x: half.board, thick: 0.02, top: put(boardTop), foot: put(boardTop.map(([z]) => [z, between(ledge, z) - 0.005] as const)), paint: 'bakerBoard' },
    { k: 'side', x: half.board, thick: 0.028, top: put(boardTop, 0.004), foot: put(boardTop, -0.009), paint: 'bakerGear' },
    { k: 'sign', sign: 'baker', face: 'sides', at: [half.board + 0.0125, 1.706, A - 0.364] },
    { k: 'cross', z: A + ledge[0][0] + 0.012, thick: 0.02, top: [[-half.board, 1.712], [half.board, 1.712]], foot: 1.585, paint: 'bakerBody' },
    { k: 'cross', z: A + topTail + 0.002, thick: 0.03, top: [[-half.top, 1.6], [half.top, 1.6]], foot: tailTop - 0.004, paint: 'bakerBody' },
    // The load under its cover, the seat board and what carries the feet.
    { k: 'box', at: [0, cover - 0.08, A - 0.43], size: [half.board * 2 - 0.04, 0.16, 0.76], paint: 'canvas' },
    { k: 'box', at: [0, seat - 0.02, A + 0.1], size: [half.board * 2 - 0.03, 0.04, 0.3], paint: 'timber' },
    { k: 'box', at: [0, (1.045 + seat) / 2, A - 0.03], size: [half.floor * 2 + 0.02, seat - 1.09, 0.025], paint: 'deck' },
    ...footboard(SEATS.bread.soles, 0.94, [1.05, A + 0.62]),
    { k: 'bar', from: [-out(1.1) - 0.02, 1.03, A + 0.51], to: [-out(1.1) - 0.02, 1.47, A + 0.48], r: 0.013, paint: 'iron' },
    // The basket, woven, with its hoop, and a bread tin on the far side.
    ...hamper(0, basketMid, 0.44, basketLong, cover, basket.rim),
    { k: 'bar', from: [0.21, basket.rim - 0.02, A + basket.handleZ], to: [0.13, basket.handle, A + basket.handleZ], r: 0.016, paint: 'wicker', both: true },
    { k: 'bar', from: [-0.13, basket.handle, A + basket.handleZ], to: [0.13, basket.handle, A + basket.handleZ], r: 0.016, paint: 'wicker' },
    ...([[-0.08, -0.13, 0.12], [0.08, -0.12, -0.08], [-0.08, 0.13, -0.1], [0.08, 0.12, 0.08]] as const).map(([x, z, turnY]): CartPiece => ({ k: 'sack', at: [x, 1.87, basketMid + z], size: [0.17, 0.15, 0.27], paint: 'loaf', turnY })),
    { k: 'box', at: [0.45, cover + 0.165, A - 0.6], size: [0.34, 0.33, 0.34], paint: 'bakerBody' },
    // Springs on the axle, the step on the off side before the wheel, and the one that hangs behind.
    { k: 'box', at: [0.53, 0.85, A], size: [0.055, 0.03, 0.6], paint: 'iron', both: true },
    { k: 'box', at: [0.53, 0.885, A], size: [0.055, 0.03, 1.0], paint: 'iron', both: true },
    { k: 'box', at: [0.53, 0.78, A], size: [0.07, 0.11, 0.09], paint: 'iron', both: true },
    ...[-0.48, 0.48].map((z): CartPiece => ({ k: 'bar', from: [0.53, 0.88, A + z], to: [0.52, between(floor, z), A + z], r: 0.014, paint: 'iron', both: true })),
    { k: 'bar', from: [-0.56, 1.03, A + nose - 0.02], to: [-0.6, 0.6, A + 0.93], r: 0.012, paint: 'iron' },
    { k: 'box', at: [-0.6, 0.6, A + 0.948], size: [0.16, 0.035, 0.156], paint: 'timber' },
    { k: 'bar', from: [0.17, 0.99, A + tail + 0.02], to: [0.17, 0.77, A - 0.81], r: 0.012, paint: 'iron', both: true },
    ...[-0.79, -0.85].map((z): CartPiece => ({ k: 'box', at: [0, 0.68, A + z], size: [0.42, 0.22, 0.04], paint: 'timber' })),
  ];
};

/**
 * The brewery's dray, measured on Speight's drays drawn up in Dunedin (H-148, REF-055; camera and marks in
 * tools/measure/solid/brewery-dray.json): a flat deck close under six hogsheads on end, three rows of two, an iron rail along each side
 * that passes over the wheel, no sides and no board with a name. The picture gives shares of the wheel. The casks hold 54 gallons and the
 * man beside the dray stands 1.70 m in his hat if the wheel is 1.50 m across, 5 % either way. Places along the dray are from the axle.
 * Wheels are pale and shafts dark. The horses hide what the drivers' boots stand on. Guesses: the front of the deck, the depth of the
 * sills, the drayman's sack and footstool, hues and the brewery's name at the tail.
 */
export const BREWERY_DRAY = {
  wheel: 0.75, track: 1.62,
  deck: { top: 1.06, tail: -1.13, front: 1.54, half: 0.745 },
  cask: { bilge: 0.348, head: 0.309, height: 0.902 },
  /** Middles of the casks: from the dray's middle, and row by row from the front. */
  load: { x: 0.349, rows: [0.97, 0.273, -0.424] },
  rail: [[1.45, 1.06], [1.42, 1.48], [1.1, 1.57], [-0.41, 1.585], [-0.69, 1.59], [-0.76, 1.37], [-0.77, 1.06]],
  tailBar: [[-0.47, 1.42], [-0.76, 1.38], [-1.02, 1.23], [-1.09, 1.06]],
  /** The footstool on the deck before the casks, a guess (the dray without a driver on the photograph has none): top, middle of its top along the dray, length, and how thick its ends are. */
  stool: { top: 1.55, at: 1.43, long: 0.66, end: 0.03 },
} as const;
const DRAY_AXLE_Z = -1.07;
const breweryDrayBody = (): CartPiece[] => {
  const { deck, cask, load, rail, tailBar, stool } = BREWERY_DRAY;
  const A = DRAY_AXLE_Z;
  const [long, mid] = [deck.front - deck.tail, A + (deck.front + deck.tail) / 2];
  const railX = 0.75;
  const bars = (line: Outline, r: number): CartPiece[] => line.slice(1).map(([z, y], i) => (
    { k: 'bar', from: [railX, line[i][1], A + line[i][0]], to: [railX, y, A + z], r, paint: 'iron', both: true }));
  return [
    ...row(4, -deck.half * 0.75, deck.half * 0.75).map((x): CartPiece => ({ k: 'box', at: [x, deck.top - 0.02, mid], size: [deck.half / 2 - 0.006, 0.04, long], paint: 'deck' })),
    ...[deck.tail + 0.12, deck.front - 0.12].map((z): CartPiece => ({ k: 'box', at: [0, deck.top - 0.075, A + z], size: [deck.half * 2, 0.07, 0.09], paint: 'breweryGreen' })),
    { k: 'box', at: [0.43, 0.955, mid], size: [0.09, 0.11, long - 0.06], paint: 'breweryGreen', both: true },
    { k: 'box', at: [0.5, 0.83, A], size: [0.1, 0.16, 0.2], paint: 'iron', both: true },
    // Prop sticks that hold a two-wheeled cart level when the horse is out, hung up under the sills.
    { k: 'bar', from: [0.43, 0.88, A + 1.1], to: [0.43, 0.76, A + 0.3], r: 0.02, paint: 'timber', both: true, sides: 4 },
    ...bars(rail, 0.013), ...bars(tailBar, 0.011),
    ...load.rows.flatMap((z) => [1, -1].map((m): CartPiece => (
      { k: 'turned', at: [m * load.x, deck.top, A + z], profile: caskProfile(cask.bilge, cask.head, cask.height) }))),
    // The drayman sits on the front casks, his feet on a stool of three boards that stands on the deck.
    footplank(SEATS.brewery.soles, stool.long),
    { k: 'box', at: [stool.long / 2 - 0.05, (deck.top + stool.top - 0.03) / 2, A + stool.at - 0.03], size: [stool.end, stool.top - 0.03 - deck.top, 0.17], paint: 'deck', both: true },
    { k: 'sack', at: [0, deck.top + cask.height + 0.005, SEATS.brewery.at[2] - 0.02], size: [0.7, 0.09, 0.42], paint: 'sack' },
    { k: 'box', at: [0, deck.top - 0.08, A + deck.tail - 0.012], size: [deck.half * 2, 0.16, 0.025], paint: 'breweryGreen' },
    { k: 'sign', sign: 'brewery', face: 'back', at: [0, deck.top - 0.08, A + deck.tail - 0.028] },
  ];
};
export const FOOTBOARD_SLOPE = 0.12;
/**
 * Seats and footboards are placed for a grown man (people/driving.ts): the board lies 40 to 46 cm under the seat and 35 to 45 cm
 * ahead of its middle, so that his thighs lie on the seat and his soles on the board.
 */
const footplank = ([y, z]: Footboard, width: number): CartPiece => (
  { k: 'box', at: [0, y - 0.019, z - 0.03], size: [width, 0.03, 0.22], paint: 'deck', turnX: -FOOTBOARD_SLOPE });
/** The same on two irons that run back to the cart's body. */
const footboard = ([y, z]: Footboard, width: number, from: Footboard): CartPiece[] => {
  const x = width / 2 - 0.06;
  return [
    footplank([y, z], width),
    { k: 'bar', from: [x, y - 0.03, z + 0.04], to: [x, ...from], r: 0.012, paint: 'iron', both: true },
  ];
};
/** The drivers' seats: the load behind them says how far back a man can sit, the horse's rump how far his feet may reach. */
const SEATS = {
  bread: { at: [0, BAKER_CART.seat, BAKER_AXLE_Z + 0.1], soles: [1.33, BAKER_AXLE_Z + 0.5] },
  grain: { at: [0, 1.57, -0.1], soles: [1.16, 0.29] },
  brewery: { at: [0, BREWERY_DRAY.deck.top + BREWERY_DRAY.cask.height + 0.035, DRAY_AXLE_Z + 1.03], soles: [BREWERY_DRAY.stool.top, DRAY_AXLE_Z + BREWERY_DRAY.stool.at] },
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
    shaft: { from: { y: 1.035, z: 0.24 }, paint: 'cream' }, // a guess: no photograph of a float with its horse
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

  /** Baker's cart: open, a lettered board out over the wheels, the front swept low, basket on the covered load (H-144). */
  bread: {
    label: "baker's cart",
    wheel: { radius: BAKER_CART.wheel, width: 0.055, spokes: 14, x: BAKER_CART.track / 2, dish: 0.03, paint: 'bakerGear' },
    axle: { z: BAKER_AXLE_Z, drop: 0 },
    shaft: { from: { y: 1.04, z: 0.3 }, paint: 'bakerGear' },
    pieces: bakerBody(),
    driver: { pose: 'sits', ...SEATS.bread },
    box: { halfWidth: 0.95, front: 3.05, rear: 1.32 },
  },

  /** Carrier's cart with sacks of grain: planked sides and rails (H-142), blue body and red wheels. He sits on a board across the sides. */
  grain: {
    label: 'grain dray',
    wheel: { radius: CARRIER_CART.wheel, width: 0.075, spokes: 14, x: CARRIER_CART.track / 2, dish: 0.02, paint: 'redOxide' },
    axle: { z: CARRIER_AXLE_Z, drop: 0 },
    shaft: { from: { y: carrierAt(CARRIER_CART.floor, 0.3) - 0.02, z: 0.3 }, paint: 'timber' },
    pieces: [
      ...carrierBody('drayBlue'),
      { k: 'box', at: [0, SEATS.grain.at[1] - 0.02, SEATS.grain.at[2]], size: [1.32, 0.04, 0.28], paint: 'timber' },
      ...footboard(SEATS.grain.soles, 0.66, [1.09, 0.3]),
      ...carrierSacks([[-0.55, 0.2, 0.03], [-1.1, 0.2, -0.03], [-0.56, 0.46, -0.05], [-1.11, 0.46, 0.04], [-0.58, 0.71, 0.03], [-1.13, 0.71, -0.04], [-0.86, 0.95, 0.09]]),
    ],
    driver: { pose: 'sits', ...SEATS.grain },
    box: { halfWidth: 0.92, front: 3.05, rear: 1.6 },
  },

  /** North Otago Brewery's export dray: a flat deck, six hogsheads on end, an iron rail over each wheel (BREWERY_DRAY). */
  brewery: {
    label: 'brewery dray',
    wheel: { radius: BREWERY_DRAY.wheel, width: 0.075, spokes: 12, x: BREWERY_DRAY.track / 2 + 0.01, dish: 0.02, paint: 'stone' },
    axle: { z: DRAY_AXLE_Z, drop: 0 },
    shaft: { from: { y: 1.03, z: 0.465 }, paint: 'breweryGreen' },
    pieces: breweryDrayBody(),
    driver: { pose: 'sits', ...SEATS.brewery },
    box: { halfWidth: 1.0, front: 3.05, rear: 2.3 },
  },
} as const satisfies Record<string, CartKind>;

export type CartKindId = keyof typeof CART_KINDS;
