/**
 * What a ridden horse wears (C-172, H-108), and where his rider sits, stands and holds on. One table of measures, laid on the horse by
 * horseHarness.ts and read by the man on him (people/riding.ts). Up from the ground, ahead of the horse's middle, out to his left.
 *
 * Bridle without blinkers, plain hunting saddle, irons on leathers, and under the saddle a black cloth with a white figure, as the
 * Gisborne club first used in 1911. That Oamaru had such cloths is not known; which number he runs under is invented.
 */
import type { Build } from './people/builds';
import type { V3 } from './people/limbs';
import type { RiderControls } from './people/riding';
import { BRIDLE, STIRRUP_EYE, type P2, type Part } from './horseHarness';

const SADDLE = 0x5b3620;
const FLAP = 0x4a2b1a;
const GIRTH = 0x6f6350;
const CLOTH = 0x17171a;
const FIGURE = 0xe9e4d6;
const IRON = 0x8b8780;
const REIN = 0x3a2416;

/** The rider's places, for a man of 1.73 m. */
export const HORSEBACK = {
  /** Lowest point of the saddle. */
  seat: [0, 1.585, 0.1] as V3,
  /** Sole on the tread of the iron, the ball of the foot a little through it. */
  tread: [STIRRUP_EYE[0], 1.045, STIRRUP_EYE[2]] as V3,
  through: 0.03,
  /** Fists over the withers, a rein in each. */
  fist: [0.075, 1.8, 0.5] as V3,
} as const;

/** The number on both sides of the cloth, as strokes of a brush. */
const SEVEN: readonly (readonly P2[])[] = [[[0, 1], [1, 1], [0.35, 0]]];

const [ironX, treadY, ironZ] = HORSEBACK.tread;
const barY = treadY + 0.004;
export const RIDING_TACK: readonly Part[] = [
  { kind: 'ring', frame: 'body', centre: [1.2, -0.02], zero: [1, 0], arc: [-88, 88], width: 0.68, thick: 0.007, lift: 0.009, mesh: [0.057, 8], outline: [0.95, 1, 1, 1, 0.95], colour: CLOTH },
  { kind: 'figure', at: [1.345, -0.215], size: [0.15, 0.085], strokes: SEVEN, brush: 0.028, colour: FIGURE },
  // Girth, from flap to flap under the belly, and moving with the belly's own skin, or it sinks in as the trunk bends.
  { kind: 'ring', frame: 'body', centre: [1.2, 0.14], zero: [1, 0], arc: [84, 276], width: 0.085, thick: 0.01, lift: 0.014, mesh: [0.05, 7], colour: GIRTH },
  // Flaps, then the seat over them: cantle, dip, pommel.
  { kind: 'ring', frame: 'body', centre: [1.2, 0.17], zero: [1, 0], arc: [24, 97], width: 0.34, thick: 0.012, lift: 0.019, mesh: [0.057, 9], outline: [0.86, 0.97, 1, 1, 1, 0.95, 0.8], colour: FLAP, on: 'chest' },
  { kind: 'ring', frame: 'body', centre: [1.2, 0.17], zero: [1, 0], arc: [-97, -24], width: 0.34, thick: 0.012, lift: 0.019, mesh: [0.057, 9], outline: [0.86, 0.97, 1, 1, 1, 0.95, 0.8], colour: FLAP, on: 'chest' },
  { kind: 'ring', frame: 'body', centre: [1.2, 0.09], zero: [1, 0], arc: [-42, 42], width: 0.47, thick: 0.01, lift: 0.024, mesh: [0.12, 7], outline: [0.42, 0.86, 1, 0.92, 0.74, 0.62, 0.45], stuffed: [0.012, 0.05, 0.036, 0.026, 0.03, 0.05, 0.02], colour: SADDLE, on: 'chest' },
  // Leathers and irons.
  { kind: 'line', through: [{ side: [1.42, 0.19], lift: 0.03, on: 'chest' }, { joint: 'stirrup' }], radius: 0.011, sag: [0], colour: FLAP },
  {
    kind: 'wire', closed: true, radius: 0.007, colour: IRON, on: 'chest',
    through: [[ironX - 0.062, barY, ironZ], [ironX - 0.058, barY + 0.07, ironZ], [ironX - 0.03, barY + 0.13, ironZ], [ironX, STIRRUP_EYE[1], ironZ], [ironX + 0.03, barY + 0.13, ironZ], [ironX + 0.058, barY + 0.07, ironZ], [ironX + 0.062, barY, ironZ]],
  },
  ...BRIDLE,
  // One rein a side, from the bit past the neck to the fist.
  { kind: 'line', through: [{ head: [-0.095, 0.57], lift: 0.02 }, { side: [1.66, 0.82], lift: 0.03 }, { joint: 'reins' }], radius: 0.009, sag: [0.03, 0.03], colour: REIN },
];

export const HORSEBACK_CONTROLS: RiderControls = {
  seat: (_b: Build) => HORSEBACK.seat,
  hand: (side) => [(side === 0 ? -1 : 1) * HORSEBACK.fist[0], HORSEBACK.fist[1], HORSEBACK.fist[2]],
  // Heels a little down.
  foot: (side) => ({ ball: [(side === 0 ? -1 : 1) * HORSEBACK.tread[0], HORSEBACK.tread[1], HORSEBACK.tread[2] + HORSEBACK.through], slope: 0.14 }),
  elbow: [0.5, -1, -0.5],
  knee: [0.75, 0.25, 1],
  toesOutDeg: 16,
};
