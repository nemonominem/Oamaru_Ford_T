// C-120 (plans/visuals/OVERHAUL.md §2.2-2.3): what each road surface throws up, and when. A new surface, season or
// vehicle is a new row; dustSystem.ts holds no surface, weather or vehicle names of its own.
// H-036: summer dust was a severe nuisance and largely dried manure; H-029: dust in summer, mud in winter; H-039: Thames
// Street an unsealed pale shingle road with dust. Amounts and colours are design values.
// Pure data and maths, no three.js and no DOM.
import type { SurfaceType } from '../types';

export interface SurfaceRow {
  /** Dust off a bone-dry summer road, 0 (none) to 1 (loose shingle). */
  dust: number;
  dustColor: number;
  /** Water thrown up on a wet road, 0 to 1. */
  spray: number;
  /** Stones, clods or turf thrown by a sliding wheel, 0 to 1; `flingsRolling`: by a rolling wheel too. */
  grit: number;
  gritColor: number;
  flingsRolling?: boolean;
}

export const SURFACE_ROWS: Record<SurfaceType, SurfaceRow> = {
  gravel: { dust: 1, dustColor: 0xe6dabf, spray: 0.7, grit: 1, gritColor: 0xa89d86 },
  macadam: { dust: 0.8, dustColor: 0xe3d8c0, spray: 0.8, grit: 0.7, gritColor: 0xb3a68c },
  cobbles: { dust: 0.22, dustColor: 0xd2c8b2, spray: 0.8, grit: 0.35, gritColor: 0x9c9483 },
  grass: { dust: 0.14, dustColor: 0xcbbd98, spray: 0.4, grit: 0.8, gritColor: 0x6b5c3c },
  mud: { dust: 0, dustColor: 0x7d6a4e, spray: 0.6, grit: 1, gritColor: 0x4f3d2a, flingsRolling: true },
  wharf: { dust: 0, dustColor: 0xd2c8b2, spray: 0.5, grit: 0, gritColor: 0x6a5a45 },
  water: { dust: 0, dustColor: 0xffffff, spray: 0, grit: 0, gritColor: 0xffffff },
};

/** How dusty a dry road is by month, January first: the summer road is powder, the winter road is mud (H-029, H-036). */
export const DUST_BY_MONTH: readonly number[] = [1, 1, 0.85, 0.5, 0.15, 0, 0, 0, 0.2, 0.45, 0.7, 0.9];

/** Roads at least this wet lie still: no dust, and wheels throw water. */
export const WET_ROAD = 0.35;
/** Roads with at least this much snow on them throw snow. */
export const SNOWY_ROAD = 0.3;

const MONTH_ENDS = [31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
export function monthIndex(dayOfYear: number): number {
  const i = MONTH_ENDS.findIndex((end) => dayOfYear <= end);
  return i < 0 ? 11 : i;
}

export interface RoadWeather {
  dayOfYear: number;
  wetness: number;
  snowCover: number;
}

/** 0 (nothing rises) to 1 (dry midsummer): the season's row times how dry the road is. */
export function roadDustiness(w: RoadWeather): number {
  if (w.wetness >= WET_ROAD || w.snowCover > 0.05) return 0;
  return DUST_BY_MONTH[monthIndex(w.dayOfYear)] * (1 - Math.max(0, w.wetness) / WET_ROAD);
}

/** What stirs the road: where it touches the ground (metres left of and ahead of its origin) and how hard. */
export interface RoadUserRow {
  contacts: readonly (readonly [left: number, ahead: number])[];
  /** Share of a Model T's plume. */
  strength: number;
  /** Nothing rises below `fromMps`; the full plume from `fullMps`. */
  fromMps: number;
  fullMps: number;
}

export const ROAD_USERS = {
  modelT: { contacts: [[0.71, -1.35], [-0.71, -1.35]], strength: 1, fromMps: 2.2, fullMps: 9 },
  motorCar: { contacts: [[0.71, -1.33], [-0.71, -1.33]], strength: 0.9, fromMps: 2.2, fullMps: 9 },
  motorCycle: { contacts: [[0, -0.7]], strength: 0.55, fromMps: 2.2, fullMps: 9 },
  // A horse and cart walks: two iron-tyred wheels and the horse's hooves in front of them.
  dray: { contacts: [[0.8, -0.9], [-0.8, -0.9], [0, 1.9]], strength: 0.6, fromMps: 0.8, fullMps: 4 },
} as const satisfies Record<string, RoadUserRow>;
export type RoadUser = keyof typeof ROAD_USERS;

export type RoadLook = 'dust' | 'spray' | 'snow' | 'grit';
export interface RoadThrow {
  look: RoadLook;
  color: number;
  /** 0 to 1: how thick the puffs are. */
  strength: number;
}

const SPRAY_COLOR = 0xcbd5df;
const SNOW_COLOR = 0xedf2f7;

/** What this road user throws up here, now. Empty: nothing. */
export function roadThrows(
  user: RoadUser,
  surface: SurfaceType,
  weather: RoadWeather,
  speedMps: number,
  sliding = false
): RoadThrow[] {
  const u: RoadUserRow = ROAD_USERS[user];
  const row = SURFACE_ROWS[surface];
  const pace = Math.min(1, Math.max(0, (speedMps - u.fromMps) / (u.fullMps - u.fromMps)));
  if (pace <= 0) return [];
  const out: RoadThrow[] = [];
  const add = (look: RoadLook, color: number, strength: number) => {
    if (strength > 0.02) out.push({ look, color, strength: Math.min(1, strength) });
  };
  const rolling = u.strength * (0.35 + 0.65 * pace);
  if (weather.snowCover >= SNOWY_ROAD) {
    if (surface !== 'water' && surface !== 'wharf') add('snow', SNOW_COLOR, rolling);
  } else if (weather.wetness >= WET_ROAD) {
    add('spray', SPRAY_COLOR, row.spray * rolling * weather.wetness);
  } else {
    add('dust', row.dustColor, row.dust * rolling * roadDustiness(weather) * (sliding ? 1.4 : 1));
  }
  if (sliding || row.flingsRolling) add('grit', row.gritColor, row.grit * u.strength * (sliding ? 1 : 0.6));
  return out;
}
