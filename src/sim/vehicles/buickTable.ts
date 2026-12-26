// Every size and colour of the Buick Model 25 of 1914 (C-195; HISTORY.md H-130, REF pictures there), the other motorists' car.
//
// Metres. +z is ahead, +x the car's left, y up from the road; z 0 is midway between the axles. Along the car and up it is measured
// from the maker's side view of 1914 (McLaughlin-Buick catalogue, scale from the 105 in wheelbase it prints). The side view has no
// widths: those are solved, with the camera, from a photograph of a right-hand-drive car of 1913 with the same body, within about
// 5 cm. What neither shows is marked "guess".
type ZY = readonly [z: number, y: number];

export const BUICK = {
  wheelbase: 2.667,
  /** Half of the 56 in track. */
  trackHalf: 0.711,
  /** Tyres 32 x 3 1/2 in, twelve wooden spokes. `tyre` is half its section. */
  wheel: { radius: 0.406, tyre: 0.0445, felloe: 0.276, hub: 0.076, spokes: 12 },
  /** Frame and underside: guess, but for the spring horns. */
  frame: { halfWidth: 0.36, y: 0.6, height: 0.1, front: 1.42, rear: -1.6 },
  horn: { x: 0.345, tip: [1.7, 0.527] as ZY },
  radiator: { front: 1.32, depth: 0.07, foot: 0.566, footHalf: 0.215, sideFrom: 0.63, half: 0.279, shoulder: 0.979, crown: 1.134, crownHalf: 0.122, frame: 0.03, capTop: 1.193 },
  /** Six-sided bonnet, its flat top between two creases. Front and back: [z, half width at the hinge, hinge, half width of the top, top]. */
  bonnet: { foot: 0.68, front: [1.25, 0.275, 0.972, 0.12, 1.13], back: [0.612, 0.35, 0.972, 0.123, 1.157], louvres: { front: 0.95, rear: 0.7, bottom: 0.76, top: 0.9 } },
  dash: { front: 0.612, back: 0.572, half: 0.45, shoulder: 1.13, top: 1.215 },
  /** The short shroud from the dash to the windscreen. */
  shroud: { z: 0.383, half: 0.56, shoulder: 1.168, crown: 1.25 },
  /** The body's outline seen from above, from the screen to the middle of the back. The tail's rounding is a guess. */
  plan: [[0.383, 0.56], [0.1, 0.572], [-0.35, 0.575], [-0.95, 0.572], [-1.3, 0.562], [-1.52, 0.52], [-1.63, 0.43], [-1.675, 0.28], [-1.683, 0]] as readonly (readonly [z: number, half: number])[],
  sill: 0.685,
  rail: 1.168,
  /** Behind the rear door the rail climbs and the sill lifts over the axle. */
  tail: { from: -0.95, rail: 1.219, sill: 0.93 },
  doors: {
    front: { front: 0.36, rear: -0.07, bottom: 0.733, top: 1.125, cutRear: 0 },
    middle: { front: -0.107, rear: -0.48, bottom: 0.733, top: 1.125, cutRear: 0 },
    rear: { front: -0.494, rear: -0.943, bottom: 0.733, top: 1.125, cutRear: 0.15 },
  },
  floor: 0.7,
  /**
   * Seats: a pad, and a back that runs round from one arm to the other. `back`: [z, half width, height of its top] from the front of
   * the arm to the middle. The front one is measured; the rear one lies behind the folded hood and is a guess after photographs.
   */
  seats: {
    front: { top: 1.0, front: 0.02, rear: -0.5, half: 0.5, back: [[-0.05, 0.545, 1.2], [-0.25, 0.555, 1.225], [-0.45, 0.55, 1.31], [-0.57, 0.5, 1.385], [-0.63, 0.36, 1.405], [-0.65, 0, 1.407]] },
    rear: { top: 0.98, front: -0.98, rear: -1.5, half: 0.49, back: [[-0.98, 0.545, 1.205], [-1.2, 0.545, 1.245], [-1.4, 0.525, 1.33], [-1.53, 0.46, 1.385], [-1.59, 0.32, 1.4], [-1.61, 0, 1.402]] },
  },
  screen: { z: 0.383, half: 0.482, foot: 1.255, bar: 1.6, top: 1.885, tube: 0.013, stay: [0.45, 1.12, 0.59] },
  /** Seen from the side, from the running board to the free end. */
  mudguard: {
    inner: 0.6, outer: 0.865, lip: 0.045,
    front: [[0.4, 0.415], [0.56, 0.53], [0.75, 0.685], [0.924, 0.825], [1.07, 0.935], [1.2, 0.975], [1.348, 0.983], [1.5, 0.945], [1.661, 0.84]] as readonly ZY[],
    rear: [[-0.843, 0.4], [-0.88, 0.62], [-0.99, 0.843], [-1.138, 0.954], [-1.322, 1.009], [-1.506, 0.983], [-1.727, 0.862], [-1.919, 0.733]] as readonly ZY[],
  },
  runningBoard: { front: 0.409, rear: -0.845, inner: 0.59, outer: 0.845, top: 0.4 },
  /** On the left board, by the catalogue. The gas tank it lists ("Prest-O-Lite tank") stands on the right one: guess. */
  toolbox: { front: 0, rear: -0.53, inner: 0.605, outer: 0.79, top: 0.65 },
  gasTank: { front: -0.05, rear: -0.55, radius: 0.076, x: 0.7 },
  headLamp: { x: 0.325, y: 0.945, back: 1.34, rim: 1.53, radius: 0.13 },
  sideLamp: { x: 0.5, z: 0.51, bottom: 1.035, top: 1.3, size: 0.115 },
  /** Black oil lamp with a red glass; its place on the back is a guess. */
  tailLamp: { x: -0.4, y: 0.88, z: -1.72 },
  /** The hood folded down into its bag, by the side view; its irons turn on the rail at `pivot`. */
  hoodDown: { front: -1.58, rear: -2.217, bottom: 1.223, top: 1.514, half: 0.6, pivot: [-1.23, 1.25] as ZY },
  /** The hood up: its shape after the photograph of a car of 1913 (REF), its height a guess (a man stands bent under it). */
  hoodUp: { half: 0.64, drop: 0.17, line: [[0.78, 1.98], [0.3, 2.05], [-0.45, 2.08], [-1.15, 2.07], [-1.62, 2.0]] as readonly ZY[], foot: [-1.72, 1.24] as ZY },
} as const;

/**
 * The colours the makers offered the Model 25 in: "Combination blue and black, or gray and black", bright parts nickel. How blue and
 * how grey is a guess, as is the varnished wood of the wheels (as on the right-hand-drive car in the photograph).
 */
export const BUICK_COATS = { blue: 0x24406e, grey: 0x787d7f } as const;
export type BuickCoat = keyof typeof BUICK_COATS;
export const BUICK_PAINT = {
  black: 0x15171a, iron: 0x26282a, leather: 0x1d1c1b, tyre: 0x57534c, wood: 0x9a6a38, dash: 0x7a4526, floor: 0x3a342c,
  /** "Brown twill hoods" (Cooke, Howlison and Co., Otago Daily Times, January 1914). */
  hood: 0x75634a, nickel: 0xd6d3cb, tail: 0x8c1712, dust: 0x9a8a6e,
} as const;

/** 17 in across, on a column at 45 degrees (catalogue). */
export const BUICK_STEERING = { at: [-0.26, 1.433, 0.063], tilt: 0.785, radius: 0.216 } as const;
