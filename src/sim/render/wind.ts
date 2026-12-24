// The one wind that everything light drifts with: dust, chimney smoke (C-120, C-113). MOOD.md 4.4: "The sea wind is the
// constant: flags, dust and smoke all lean the same way." East is +x and the harbour lies east, so it blows toward -x,
// as the rain, the snow and the steamer's smoke already do. Pure numbers, no three.js.

/** Where the wind blows to (unit vector, world axes). Design value: a sea wind with a touch of south in it. */
export const WIND_TOWARD = { x: -0.98, z: -0.199 } as const;

/** Wind velocity (m/s) for the weather's wind speed; `share` is how much of it is felt (less at road level than over roofs). */
export function windVelocity(windMps: number, share = 1): { x: number; z: number } {
  const v = Math.max(0, windMps) * share;
  return { x: WIND_TOWARD.x * v, z: WIND_TOWARD.z * v };
}
