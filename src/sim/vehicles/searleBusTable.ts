// Searle's town bus (U-077): its sizes and colours. HISTORY.md H-092, APPLICATIONS.md A-039.
//
// BUS holds what was read off the glass negative by solving its camera (scale from 34 in tyres on a 56 in track, both
// assumed); entries marked `guess` are not in the picture: the rear axle and the near rear corner stand behind the man on the
// motorcycle, and the benches are in shadow. To change a shape, change BUS. Colours are guesses too, in BUS_PAINT.
// Frame as everywhere: metres from the middle between the axles, +X the vehicle's left, +Y up, +Z forward.
import * as THREE from 'three';

export const BUS = {
  /** Lower body beside the driver, to the kick-up in front of the rear wheel. */
  tub: { halfWidth: 0.6, sill: 0.54, top: 1.09, front: 0.49, rear: -0.86, /** Its rear edge slants: further forward at the sill. */ rearAtSill: -0.76, sheet: 0.035, bulge: 0.012 },
  /** Behind it the body widens over the wheels: a beaded panel with the canvas sides standing on it, turned under to the frame. */
  back: { halfWidth: 0.7, bottom: 0.94, top: 1.09, front: -0.8, rear: -2.6, innerHalfWidth: 0.46, floor: 0.53, /** Bend of the corners seen from above. */ bend: 0.09, turnUnder: 0.1 },
  /** guess: the way in at the back, between two posts. */
  doorway: { halfWidth: 0.28 },
  /** The rail along the top of the body, all the way round to the doorway. */
  rail: { radius: 0.014, y: 1.1 },
  door: { front: 0.27, rear: -0.26, bottom: 0.65, corner: 0.09 },
  /** Canvas roof on wooden hoops: [z, height of the edge]; it is highest at the back. */
  roof: { halfWidth: 0.72, crown: 0.085, hem: 0.05, sag: 0.008, hoops: [0.455, -0.12, -0.74, -1.36, -1.98, -2.6], line: [[0.55, 1.93], [-0.3, 1.985], [-1.4, 2.02], [-2.66, 2.02]] },
  /** Rolled side curtains under the roof's edge, tied up at these places. */
  curtain: { radius: 0.036, ties: [0.02, -0.98, -1.98], /** Cloth hangs loose out of the roll here. */ loose: -0.98, from: 0.46, to: -2.36 },
  posts: [-1.13],
  /** Hanging canvas: the bunched curtain behind the driver and the closed rear corner. */
  drape: { front: -0.72, rear: -0.98, corner: -2.34, foot: 1.045 },
  /** Fare boards along both edges of the roof. */
  board: { front: 0.31, rear: -2.51, bottom: 2.03, top: 2.225, thickness: 0.022 },
  rack: { halfWidth: 0.6, height: 0.2, radius: 0.0095, bend: 0.12, loops: [[0.5, -0.12], [-1.0, -2.52]] },
  roll: { z: -0.17, radius: 0.075, halfLength: 0.5 },
  /** Over the windscreen: a storm flap, folded up, with a straight hem. */
  valance: { drop: 0.15, folds: 5, halfWidth: 0.65 },
  /** Both ends of its bars are read on the archive's larger copy, so width and place no longer lean on an assumed width: within 1 cm. */
  /** The braces run past the bonnet; where they end is hidden: carried on along their line they meet the frame at the lamps' brackets. */
  screen: { z: 0.435, halfWidth: 0.496, foot: 1.152, bar: 1.47, top: 1.768, tube: 0.013, stayFoot: [0.4, 0.545, 1.485] },
  /** The front of the roof stands on two posts just outside the windscreen, one with the first of the roof's hoops, which rests on them; they draw in to the cowl. [half width, y, z], within 3 cm. Painted: guess. */
  roofPosts: { tube: 0.0135, line: [[0.645, 1.908, 0.455], [0.633, 1.81, 0.449], [0.592, 1.51, 0.434], [0.561, 1.22, 0.426], [0.53, 1.135, 0.445], [0.47, 1.1, 0.485]] },
  /** Bonnet sections [z, half width, shoulder, crown]: a cowl as wide as the body draws in to a straight bonnet at `waist`. */
  bonnet: {
    foot: 0.6,
    waist: 4,
    sections: [[0.47, 0.6, 1.0, 1.15], [0.52, 0.53, 0.995, 1.145], [0.58, 0.465, 0.985, 1.135], [0.67, 0.41, 0.975, 1.125], [0.8, 0.375, 0.965, 1.113], [1.3, 0.31, 0.93, 1.07]],
  },
  /** A painted shell round a core of upright tubes; the badge is a plain oval, its lettering can't be read. */
  radiator: { z: 1.3, depth: 0.08, halfWidth: 0.33, foot: 0.52, shoulder: 0.97, crown: 1.1, frame: 0.03, tubes: 19, bars: 3, badge: { halfWidth: 0.07, halfHeight: 0.028, y: 1.015 } },
  /** Measured against the front wheel in the picture: 0.33 m over the rim. */
  headLamp: { x: 0.41, y: 0.85, z: 1.5, radius: 0.15, rim: 0.017, length: 0.2 },
  sideLamp: { x: 0.66, y: 0.98, z: 0.6, size: 0.13 },
  generator: { x: 0.7, z: 0.42, foot: 0.44, height: 0.36, radius: 0.055 },
  /**
   * Bulb horn outside the driver's side, read off the photograph 12 times enlarged (H-159), +- 1 cm: bulb, collar, stem and drum lie on
   * one line that leans back 23 degrees going up; from the drum hang three trumpets. [z, y] of each. guess: how far each stands out (`x`),
   * the drum's bracket, brass (it shows bright), black rubber.
   */
  horn: {
    x: 0.63, bulb: [-0.637, 1.294], foot: [-0.542, 1.066], bulbRadius: 0.0495, stem: 0.006, drum: 0.0225,
    /** Side by side under the drum (`from`), each slim at first and opening out towards the mouth: 4.0, 4.9 and 5.4 cm at the mouth. [z, y, x]. */
    trumpets: [
      { from: [-0.542, 1.067, 0.638], mouth: [-0.466, 0.914, 0.675], radius: 0.02 },
      { from: [-0.524, 1.067, 0.632], mouth: [-0.38, 0.869, 0.66], radius: 0.0245 },
      { from: [-0.534, 1.067, 0.624], mouth: [-0.474, 0.786, 0.642], radius: 0.027 },
    ],
    /** Radius along a trumpet, as shares of its length and of its mouth's radius; the throat is `throat` whatever the mouth. */
    throat: 0.006, flare: [[0.35, 0.36], [0.6, 0.47], [0.78, 0.62], [0.93, 0.86], [1, 1]],
  },
  runningBoard: { inner: 0.58, outer: 0.82, top: 0.39, front: 0.3, rear: -0.86, apron: 0.13 },
  mudguard: {
    inner: 0.57,
    outer: 0.83,
    lip: 0.03,
    front: [[0.27, 0.385], [0.6, 0.55], [0.93, 0.83], [1.22, 0.965], [1.5, 0.925], [1.78, 0.765]],
    /** guess: only its front half shows. */
    rear: [[-0.78, 0.385], [-0.88, 0.64], [-1.1, 0.86], [-1.37, 0.925], [-1.64, 0.85], [-1.88, 0.6]],
  },
  frame: { halfWidth: 0.36, y: 0.5, front: 1.84, rear: -2.55, height: 0.09 },
  /** The chase camera, higher and further back than behind the Ford: the roof would hide the road. */
  chase: { up: 1.15, back: 1.3 },
  crank: { y: 0.46, z: 1.5 },
  wheel: { radius: 0.432, tyre: 0.05, felloe: 0.3, spokes: 12, hub: 0.105 },
  /** guess: a bench for the driver and one friend, and two along the sides, as in other small buses of the time (H-096). */
  benches: { driver: { z: -0.42, y: 0.9, depth: 0.44, floor: 0.7 }, side: { front: -0.98, rear: -2.55, y: 1.0, depth: 0.4 } },
} as const;

/** All guesses: the plate is black and white. A light body and pale wheels, as in the picture. */
export const BUS_PAINT = {
  body: 0x65777f,
  wheels: 0x666b69,
  canvas: 0xb9b09a,
  leather: 0x3d2e25,
  wood: 0x7c5836,
  steel: 0x25272b,
  tyre: 0x7a756b, // pale rubber without carbon black, with the road on it
  brass: 0xd0aa62,
  silver: 0xe4e2da,
  dark: 0x0d0e0f, // gaps, rubber, blacking
  dust: 0xa89a80, // the road's own
} as const;

/** Height of the roof's edge at z. */
export function roofEdgeAt(z: number): number {
  const l = BUS.roof.line;
  for (let i = 1; i < l.length; i++)
    if (z >= l[i][0]) return THREE.MathUtils.mapLinear(z, l[i - 1][0], l[i][0], l[i - 1][1], l[i][1]);
  return l[l.length - 1][1];
}
