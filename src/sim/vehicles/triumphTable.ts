/** The main measures of the Triumph (triumph.ts), plain numbers, for whoever needs its size without drawing it. Metres, +z ahead from the rear hub, the road at 0. */
export const TRIUMPH = {
  /** 26 in tyres; the hubs' distance measured at 1.32 m. */
  wheel: { radius: 0.33, tyre: 0.029, rim: 0.288, spokes: 18 },
  wheelbase: 1.32,
  /** The rear wheel is off the road by this much on its stand. */
  raised: 0.03,
  seat: { y: 0.8, z: 0.24 },
  /** Height measured on the catalogue's side view. */
  grip: { x: 0.31, y: 0.937, z: 0.6 },
  tank: { from: 0.375, to: 1.0, top: 0.705, low: 0.6, taper: 0.03, half: 0.062 },
  /** Machine and rider, kg: the maker's figure for the machine was about 85 with its fittings (a guess to 10), the man 75. */
  massKg: 165,
} as const;
