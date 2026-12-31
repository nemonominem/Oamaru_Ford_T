// C-116 part 2b (plans/visuals/OVERHAUL.md §2.3): the lighting table and the celestial sun.
//
// The sun's place in the sky comes from astronomy (Oamaru 45.1°S 170.97°E, clock on 1914 NZ Mean Time,
// GMT+11:30 on the 172.5°E meridian, as climate.ts already uses for sunrise and sunset), not from a
// hand-made arc. Its colour and strength come from rows keyed by solar elevation: golden hour is
// the 4° and 10° rows, not a special case. C-119 adds the sky, hemisphere, fog and exposure columns;
// until then the viewport keeps those on its old day/dusk/night factors.
//
// Pure data and maths, no three.js and no DOM, so Node tests can import it.

/** The light that the ground throws up under cornices and eaves: the hue of the pale limestone streets. Brown earth made soffits look gilded (C-224). */
export const GROUND_BOUNCE = 0x6b655b;

export const OAMARU_LAT_DEG = -45.1;
export const OAMARU_LON_DEG = 170.97;
/** 1914 NZ Mean Time meridian (GMT+11:30). */
export const NZMT_MERIDIAN_DEG = 172.5;

const DEG = Math.PI / 180;

export interface SolarPosition {
  /** Degrees above the horizon (negative below). */
  elevationDeg: number;
  /** Degrees from true north, clockwise (90 = east, 180 = south). */
  azimuthDeg: number;
}

/**
 * Sun position for a day of the year (1..365) and a clock hour on NZ Mean Time.
 * NOAA low-precision formulas (declination and equation of time within about 0.5° and 1 min).
 */
export function solarPosition(dayOfYear: number, clockHour: number, latDeg = OAMARU_LAT_DEG, lonDeg = OAMARU_LON_DEG): SolarPosition {
  const g = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (clockHour - 12) / 24);
  const eqTimeMin =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  // True solar time in minutes: clock time, plus 4 min per degree west of the zone meridian is negative.
  const trueSolarMin = clockHour * 60 + eqTimeMin + 4 * (lonDeg - NZMT_MERIDIAN_DEG);
  const hourAngle = (trueSolarMin / 4 - 180) * DEG;
  const lat = latDeg * DEG;
  const cosZen = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZen)));
  const elevationDeg = 90 - zen / DEG;
  // Azimuth from north, clockwise.
  const az = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat));
  const azimuthDeg = ((az / DEG + 180) % 360 + 360) % 360;
  return { elevationDeg, azimuthDeg };
}

/**
 * Unit vector toward the sun in world axes (north is -z, east is +x, up is +y).
 * `minElevationDeg` keeps the shadow light above the roofs at low sun and at night (moonlight
 * comes from the sun's mirrored height on the same bearing, as before).
 */
export function sunWorldDirection(pos: SolarPosition, minElevationDeg = 8): { x: number; y: number; z: number } {
  const el = Math.max(minElevationDeg, Math.abs(pos.elevationDeg)) * DEG;
  const az = pos.azimuthDeg * DEG;
  return { x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: -Math.cos(az) * Math.cos(el) };
}

export interface LightingRow {
  elevationDeg: number;
  /** Direct light colour (sRGB hex): sun by day, moon below the horizon. */
  sunColor: number;
  /** Multiplier on the quality mode's full sun intensity (weather dim applied after). */
  sunScale: number;
  source: 'design';
  note: string;
}

// Starting values: the current rig (day 0xfff1d6, dusk 0xff8e47, night moon 0x7f9bc4 at 0.42 / 2.1),
// spread over elevation so the low sun warms smoothly. C-119 retunes them from the 16 Dec spike rig.
export const LIGHTING_ROWS: readonly LightingRow[] = [
  { elevationDeg: -12, sunColor: 0x7f9bc4, sunScale: 0.2, source: 'design', note: 'Night: moonlight' },
  { elevationDeg: -6, sunColor: 0x9a96b0, sunScale: 0.22, source: 'design', note: 'Civil twilight: cool, faint' },
  { elevationDeg: 0, sunColor: 0xff8e47, sunScale: 0.4, source: 'design', note: 'Sun on the horizon' },
  { elevationDeg: 4, sunColor: 0xffa762, sunScale: 0.6, source: 'design', note: 'Golden hour, low' },
  { elevationDeg: 10, sunColor: 0xffcf98, sunScale: 0.84, source: 'design', note: 'Golden hour, high' },
  { elevationDeg: 20, sunColor: 0xffe6c2, sunScale: 0.96, source: 'design', note: 'Morning and evening' },
  { elevationDeg: 35, sunColor: 0xfff1d6, sunScale: 1, source: 'design', note: 'Day' },
  { elevationDeg: 60, sunColor: 0xfff1d6, sunScale: 1, source: 'design', note: 'Summer midday' },
];

/** C-121 part 1: the water's own look tokens. The reflection cap is a named guess, not a measured 1914 colour. */
export const WATER_LOOK = {
  deep: { value: 0x264859, source: 'design', note: 'Existing plans/visuals/PLAN.md pass 2 facing colour, kept for C-121 part 1' },
  skyMixMax: { value: 0.15, source: 'guess', note: 'C-121 part 1 named guess: cap the horizon reflection so the sea does not wash out to white; the resulting hue remains open, with no 1914 colour source' },
  fogScale: { value: 1, source: 'design', note: 'C-121 part 1: street-level density and the shared weather lift, with no extra below-quay multiplier on water' },
} as const;

/** The weather response shared by heightFog.ts and waterSurface.ts; the generated GLSL stays identical on land. */
export const HEIGHT_FOG_WEATHER = { clearMaxDensity: 0.007, thickMaxDensity: 0.015, liftMax: 1.95 } as const;

/** GLSL floats keep their current non-integer spelling; integers get a float type and extreme magnitudes are rejected. */
export function glslFloat(value: number): string {
  if (!Number.isFinite(value)) throw new Error(`not a GLSL float: ${value}`);
  const magnitude = Math.abs(value);
  if (magnitude !== 0 && (magnitude < 0.0001 || magnitude >= 1000000)) {
    throw new Error(`GLSL float magnitude outside 0.0001..999999: ${value}`);
  }
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

export interface LightingSample {
  sunColor: { r: number; g: number; b: number };
  sunScale: number;
}

const unpack = (hex: number) => ({ r: ((hex >> 16) & 255) / 255, g: ((hex >> 8) & 255) / 255, b: (hex & 255) / 255 });

/** Linear interpolation between the two rows around `elevationDeg` (clamped at the ends). Colours in sRGB 0-1. */
export function sampleLighting(elevationDeg: number, rows: readonly LightingRow[] = LIGHTING_ROWS): LightingSample {
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (elevationDeg <= first.elevationDeg) return { sunColor: unpack(first.sunColor), sunScale: first.sunScale };
  if (elevationDeg >= last.elevationDeg) return { sunColor: unpack(last.sunColor), sunScale: last.sunScale };
  let i = 0;
  while (i < rows.length - 2 && elevationDeg > rows[i + 1].elevationDeg) i++;
  const a = rows[i];
  const b = rows[i + 1];
  const t = (elevationDeg - a.elevationDeg) / (b.elevationDeg - a.elevationDeg);
  const ca = unpack(a.sunColor);
  const cb = unpack(b.sunColor);
  return {
    sunColor: { r: ca.r + (cb.r - ca.r) * t, g: ca.g + (cb.g - ca.g) * t, b: ca.b + (cb.b - ca.b) * t },
    sunScale: a.sunScale + (b.sunScale - a.sunScale) * t,
  };
}
