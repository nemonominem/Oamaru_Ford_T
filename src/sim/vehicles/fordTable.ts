// Every size of the player's Ford Model T Touring (C-207; HISTORY.md H-136, REF-019, REF-020). Bonnet, body, seats, lamps, mudguards,
// the driver's place, the footprint and the places of everybody aboard are built from this table: change a size here and nowhere else.
//
// Metres. +z is ahead, +x the car's left, y up from the road; z 0 is midway between the axles. Read off two photographs whose cameras
// were solved apart (tools/measure/solid/model-t.json, model-t-falconer.json), within 1 to 4 cm; margins in tools/measure/register.json.
// What neither photograph shows is marked "guess". The first car has the wooden dash and gas lamps of the 1914 Touring sold in Oamaru; from
// the second, a later one with a metal cowl, come the steering on the right and a second reading of whatever the two share.
type ZY = readonly [z: number, y: number];
type Plan = readonly (readonly [z: number, half: number])[];

export const FORD = {
  /** The driver's place moved in one piece from where its parts are given (steeringWheel.ts, driverRig.ts): eye 1.70 and wheel 1.40 high in both pictures. */
  cab: [-0.05, 0.27, 0.08],
  /**
   * How much higher everybody sits over wheel and pedals than in the driver's place as given: the driver in the first photograph has
   * his eyes 1.71 high, 62 % up the upper pane, his knees just over the rail and the seat hidden below it.
   */
  sitUp: 0.08,
  wheel: { base: 2.54, radius: 0.38, trackHalf: 0.71 },
  radiator: { front: 1.315, back: 1.2, half: 0.235, foot: 0.555, shoulder: 0.945, crown: 1.067, /** Half the level top; from there it slopes straight to the shoulders. */ top: 0.115, frame: 0.028, tank: 0.115 },
  /** From the shell's back to the dash. */
  bonnet: { foot: 0.6, back: 0.66, half: 0.235, shoulder: 0.987, crown: 1.107, top: 0.12, /** Its corners, sharp at the radiator, are this round at the dash. */ round: 0.1 },
  /** The upright wooden board between bonnet and body. */
  dash: { front: 0.66, back: 0.62, half: 0.475, foot: 0.66, top: 1.165 },
  /** The body's outline seen from above, at the rail, from the dash to the middle of the back. */
  plan: [[0.62, 0.482], [0.5, 0.53], [0.34, 0.56], [0, 0.57], [-0.6, 0.57], [-1.15, 0.565], [-1.4, 0.56], [-1.55, 0.54], [-1.62, 0.49], [-1.645, 0.38], [-1.655, 0]] as Plan,
  rail: 1.165,
  /** The body's lower edge: it lifts over the rear wheel. */
  sill: [[0.62, 0.66], [-0.7, 0.66], [-0.82, 0.71], [-0.95, 0.8], [-1.1, 0.88], [-1.27, 0.915], [-1.655, 0.925]] as readonly ZY[],
  doors: [
    { front: 0.445, rear: 0, bottom: 0.735, corner: 0.07, cut: 0.07 },
    { front: -0.5, rear: -0.97, bottom: 0.735, corner: 0.07, /** Its rear corner is cut to the mudguard. */ cut: 0.2 },
  ],
  /** guess: the photographs do not show the floor; the driver's place has it here. */
  floor: 0.77,
  /** `back`: [z, half width, height of its top], from the front of the arm to the middle. The pads are hidden: guess, under the people. */
  seats: {
    front: { top: 1.05, front: 0.02, rear: -0.42, half: 0.5, back: [[-0.12, 0.535, 1.19], [-0.28, 0.55, 1.225], [-0.42, 0.545, 1.3], [-0.52, 0.49, 1.35], [-0.555, 0.34, 1.36], [-0.56, 0, 1.36]] },
    rear: { top: 1.06, front: -1.01, rear: -1.45, half: 0.5, back: [[-1.08, 0.535, 1.19], [-1.25, 0.548, 1.225], [-1.42, 0.54, 1.31], [-1.54, 0.485, 1.36], [-1.585, 0.33, 1.37], [-1.595, 0, 1.37]] },
  },
  /** The lower pane leans back from its foot on the dash to the bar, the upper one stands. */
  screen: { half: 0.5, foot: [0.629, 1.173] as ZY, bar: [0.488, 1.514] as ZY, top: 1.827, tube: 0.013, post: 0.43 },
  mudguard: {
    inner: 0.585, outer: 0.845,
    front: [[0.42, 0.418], [0.52, 0.49], [0.71, 0.622], [0.89, 0.735], [1.02, 0.835], [1.19, 0.885], [1.39, 0.9], [1.605, 0.905]] as readonly ZY[],
    rear: [[-0.74, 0.42], [-0.755, 0.585], [-0.81, 0.72], [-0.92, 0.849], [-1.07, 0.905], [-1.27, 0.912], [-1.47, 0.907], [-1.625, 0.9]] as readonly ZY[],
  },
  runningBoard: { front: 0.425, rear: -0.76, inner: 0.585, outer: 0.835, top: 0.418 },
  headLamp: { x: 0.36, y: 0.834, z: 1.385, radius: 0.115 },
  sideLamp: { x: 0.466, y: 1.088, z: 0.71, width: 0.1, height: 0.12, depth: 0.1 },
  /** guess: neither picture shows the back. */
  tailLamp: { x: -0.4, y: 1.02, z: -1.7 },
  generator: { x: 0.72, z: -0.23, lowerRadius: 0.058, lowerHeight: 0.19, upperRadius: 0.048, upperHeight: 0.155 },
  /** A coiled tube beside the dash on the driver's side, its bell ahead. guess: `bulb` and the tube to it from `bend`, [x, y, z]; no picture shows them. */
  horn: { bend: [0.45, 0.98, 0.56], bulb: [0.482, 1.135, 0.4], bulbRadius: 0.042, tube: 0.0095, x: 0.45, bell: [0.95, 0.87] as ZY, bellX: 0.5, radius: 0.052, coil: [[0.66, 0.9], [0.74, 0.87], [0.79, 0.93], [0.8, 0.99], [0.85, 1.02], [0.9, 0.985], [0.9, 0.92], [0.885, 0.88], [0.9, 0.87]] as readonly ZY[] },
  /**
   * The hood folded down behind the back seat, seen from the side at its near end, `half` from the middle. The width settles how far
   * back it reaches in a picture taken from ahead: the bows are 53 in inside (a 1913 top measured by its owner, H-141), and both ends
   * of the front bow in the photograph give 0.71 by themselves. The sockets' lengths, eye to bow, agree: rear 28 1/2 + 7 in, front 36 in.
   */
  hoodDown: {
    half: 0.69,
    /** The canvas rolled over the two middle bows. */
    roll: [[-1.61, 1.2], [-1.615, 1.35], [-1.68, 1.375], [-1.79, 1.34], [-1.822, 1.305], [-1.812, 1.274], [-1.83, 1.24], [-1.812, 1.19], [-1.73, 1.09], [-1.69, 1.1]] as readonly ZY[],
    /** The front bow lies on top in its canvas and reaches furthest back; the rear bow hangs below. */
    frontBow: [[-1.6, 1.385], [-2.04, 1.388], [-2.05, 1.36], [-1.81, 1.307], [-1.6, 1.33]] as readonly ZY[],
    rearBow: [[-1.7, 1.235], [-1.957, 1.232], [-1.963, 1.183], [-1.73, 1.09]] as readonly ZY[],
    /** The sockets of the four bows, from the eye on the body's side to the strap that ties them. */
    pivot: [-0.985, 1.19] as ZY,
    sockets: [
      [[-0.985, 1.19], [-1.62, 1.18]],
      [[-1.02, 1.2], [-1.62, 1.243]],
      [[-0.985, 1.19], [-1.12, 1.256], [-1.62, 1.307]],
      [[-1.12, 1.256], [-1.29, 1.295], [-1.62, 1.352]],
    ] as readonly (readonly ZY[])[],
  },
  /**
   * No picture with the hood up. Width and front edge (1 in ahead of the screen's frame) from the bows of a 1914 top, whose uprights
   * stand 30 3/4 and 32 1/4 in over the eye (H-141): 2.00 and 2.04. The line between is a guess.
   */
  hoodUp: { half: 0.69, drop: 0.13, line: [[0.515, 1.93], [0.05, 2.01], [-0.5, 2.05], [-1.1, 2.05], [-1.68, 1.98]] as readonly ZY[], foot: [-1.69, 1.17] as ZY },
  frame: { x: 0.3, y: 0.535, height: 0.08, front: 1.33, rear: -1.52 },
  crank: { y: 0.47, z: 1.4 },
} as const;

/**
 * What the car takes up, a centimetre round it: tyres and mudguards, and behind them the folded hood, which reaches a person's chest.
 */
export const FORD_FOOTPRINT = {
  halfWidth: FORD.mudguard.outer + 0.014,
  front: FORD.wheel.base / 2 + FORD.wheel.radius + 0.014,
  rear: 0.01 - Math.min(...FORD.hoodDown.frontBow.map(([z]) => z)),
} as const;

const along = (table: readonly (readonly [number, number])[], z: number): number => {
  const i = Math.max(1, table.findIndex(([at]) => at <= z));
  const [[z0, a], [z1, b]] = table[i] ? [table[i - 1], table[i]] : [table[table.length - 2], table[table.length - 1]];
  return a + (b - a) * Math.min(1, Math.max(0, (z0 - z) / (z0 - z1)));
};
/** Half the body's width at the rail, z metres ahead of the middle. */
export const halfAt = (z: number): number => (z <= FORD.plan.at(-1)![0] ? 0 : along(FORD.plan, z));
/** Height of the body's lower edge there. */
export const sillAt = (z: number): number => along(FORD.sill, z);
/** Height of the raised hood over the middle there. */
export const hoodAt = (z: number): number => along(FORD.hoodUp.line, z);
