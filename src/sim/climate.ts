import { WeatherType } from './types';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export interface SeasonClimateInfo {
  seasonName: 'Summer' | 'Autumn' | 'Winter' | 'Spring';
  dateLabel: string;
  sunriseHour: number;
  sunsetHour: number;
  baseDayTempC: number;
  baseNightTempC: number;
}

export const OAMARU_SOLAR_NOON_NZMT = 12.1;

/**
 * Computes Southern Hemisphere (Oamaru, 45.1°S) astronomical daylight and seasonal temperature for dayOfYear (1..365).
 */
export function getSeasonClimateInfo(dayOfYear: number): SeasonClimateInfo {
  const day = Math.max(1, Math.min(365, Math.round(dayOfYear)));

  // Convert dayOfYear to Month & Day
  let rem = day;
  let monthIdx = 0;
  while (monthIdx < 11 && rem > MONTH_DAYS[monthIdx]) {
    rem -= MONTH_DAYS[monthIdx];
    monthIdx++;
  }
  const dateLabel = `${rem} ${MONTH_NAMES[monthIdx]}`;

  // Southern Hemisphere seasons: Dec-Feb Summer, Mar-May Autumn, Jun-Aug Winter, Sep-Nov Spring
  let seasonName: SeasonClimateInfo['seasonName'] = 'Spring';
  if (monthIdx === 11 || monthIdx <= 1) seasonName = 'Summer';
  else if (monthIdx >= 2 && monthIdx <= 4) seasonName = 'Autumn';
  else if (monthIdx >= 5 && monthIdx <= 7) seasonName = 'Winter';

  // Southern Hemisphere solstice: longest day ~Dec 21 (day 355), shortest day ~Jun 21 (day 172)
  const seasonalCos = Math.cos(((day - 355) / 365) * Math.PI * 2); // +1 in Summer, -1 in Winter

  // 1914 NZ Mean Time (GMT+11:30, 172.5°E): Oamaru (170.97°E) mean solar noon ~12.1 h (12:06 NZMT)
  // Oamaru daylight spans ~8.8 hrs in mid-winter (~07:42–16:30) to ~15.4 hrs in mid-summer (~04:24–19:48)
  const halfDaylight = 6.05 + seasonalCos * 1.65;
  const solarNoon = OAMARU_SOLAR_NOON_NZMT;
  const sunriseHour = solarNoon - halfDaylight;
  const sunsetHour = solarNoon + halfDaylight;

  const baseDayTempC = 14.2 + seasonalCos * 6.4; // ~20.6°C Summer, ~7.8°C Winter
  const baseNightTempC = 6.8 + seasonalCos * 5.2; // ~12.0°C Summer, ~1.6°C Winter

  return {
    seasonName,
    dateLabel,
    sunriseHour,
    sunsetHour,
    baseDayTempC,
    baseNightTempC,
  };
}

export function computeAmbientTempC(dayOfYear: number, timeHour: number, weather: WeatherType): number {
  const info = getSeasonClimateInfo(dayOfYear);
  // Peak warmth around 14:30, coldest around 05:30
  const diurnal = Math.sin(((timeHour - 8.5) / 24) * Math.PI * 2);
  let temp = (info.baseDayTempC + info.baseNightTempC) * 0.5 + diurnal * (info.baseDayTempC - info.baseNightTempC) * 0.5;

  if (weather === 'cloudy') temp -= 1.6;
  else if (weather === 'rainy') temp -= 2.8;
  else if (weather === 'windy') temp -= 2.1;
  else if (weather === 'snowy') temp = Math.min(temp - 4.5, 1.5);

  return Math.round(temp * 10) / 10;
}

/**
 * Returns normalized seasonal probabilities for [sunny, cloudy, rainy, snowy, windy] in Oamaru, NZ.
 */
export function getWeatherWeights(dayOfYear: number, timeHour: number): Record<WeatherType, number> {
  const info = getSeasonClimateInfo(dayOfYear);
  const isAfternoon = timeHour >= 11 && timeHour <= 18;
  const isColdHour = timeHour <= 8 || timeHour >= 19.5;

  if (info.seasonName === 'Summer') {
    return {
      sunny: isAfternoon ? 0.54 : 0.48,
      cloudy: 0.24,
      rainy: 0.10,
      snowy: 0.0,
      windy: isAfternoon ? 0.12 : 0.08,
    };
  }
  if (info.seasonName === 'Autumn') {
    return {
      sunny: 0.30,
      cloudy: 0.35,
      rainy: 0.21,
      snowy: dayOfYear > 135 && isColdHour ? 0.03 : 0.0,
      windy: isAfternoon ? 0.14 : 0.10,
    };
  }
  if (info.seasonName === 'Winter') {
    return {
      sunny: 0.20,
      cloudy: 0.34,
      rainy: 0.22,
      snowy: isColdHour ? 0.20 : 0.10,
      windy: 0.14,
    };
  }
  // Spring (equinoctial winds common in Otago)
  return {
    sunny: 0.26,
    cloudy: 0.30,
    rainy: 0.17,
    snowy: dayOfYear < 262 && isColdHour ? 0.04 : 0.0,
    windy: isAfternoon ? 0.27 : 0.18,
  };
}

/**
 * Deterministically picks likely weather for a given day of year & hour (or advances with seed).
 */
export function pickLikelyWeather(dayOfYear: number, timeHour: number, rollSeed = 0): WeatherType {
  const weights = getWeatherWeights(dayOfYear, timeHour);
  const entries: [WeatherType, number][] = [
    ['sunny', weights.sunny],
    ['cloudy', weights.cloudy],
    ['rainy', weights.rainy],
    ['snowy', weights.snowy],
    ['windy', weights.windy],
  ];
  const total = entries.reduce((sum, [, w]) => sum + w, 0);

  // Pseudo-random deterministic hash from day + hour + rollSeed so scrubbing dates yields realistic variety
  const raw = Math.sin(dayOfYear * 12.9898 + Math.floor(timeHour) * 78.233 + rollSeed * 43.123) * 43758.5453;
  const u = (raw - Math.floor(raw)) * total;

  let acc = 0;
  for (const [wType, w] of entries) {
    acc += w;
    if (u <= acc && w > 0) return wType;
  }
  return 'cloudy';
}

const WEEKDAYS_1914 = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export type Weekday1914 = (typeof WEEKDAYS_1914)[number];

export interface Calendar1914Info {
  year: 1914;
  dayOfYear: number;
  monthIndex: number;
  monthName: string;
  dayOfMonth: number;
  dateLabel: string;
  weekday: Weekday1914;
  isoDate: string;
}

/**
 * 1914 was a non-leap year beginning on Thursday, 1 January 1914.
 */
export function get1914CalendarInfo(dayOfYear: number): Calendar1914Info {
  const day = Math.max(1, Math.min(365, Math.round(dayOfYear)));
  let rem = day;
  let monthIdx = 0;
  while (monthIdx < 11 && rem > MONTH_DAYS[monthIdx]) {
    rem -= MONTH_DAYS[monthIdx];
    monthIdx++;
  }
  // 1 Jan 1914 = Thursday (index 4)
  const weekday = WEEKDAYS_1914[(4 + (day - 1)) % 7];
  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(rem).padStart(2, '0');
  return {
    year: 1914,
    dayOfYear: day,
    monthIndex: monthIdx,
    monthName: MONTH_NAMES[monthIdx],
    dayOfMonth: rem,
    dateLabel: `${rem} ${MONTH_NAMES[monthIdx]}`,
    weekday,
    isoDate: `1914-${mm}-${dd}`,
  };
}

export interface CelestialLightInfo {
  sunriseHour: number;
  sunsetHour: number;
  sunAngle: number;
  sunSin: number;
  dayFactor: number;
  duskFactor: number;
  nightFactor: number;
  sunDirX: number;
  sunHeight: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  moonElevationDeg: number;
  moonAzimuthDeg: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Derives Oamaru (45.1°S) solar & lunar geometry deterministically from dayOfYear and timeHour.
 */
export function computeCelestialLight(dayOfYear: number, timeHour: number): CelestialLightInfo {
  const day = Math.max(1, Math.min(365, Math.round(dayOfYear)));
  const info = getSeasonClimateInfo(day);
  const daySpan = Math.max(6, info.sunsetHour - info.sunriseHour);
  const sunAngle = ((timeHour - info.sunriseHour) / daySpan) * Math.PI;
  const sunSin = Math.sin(sunAngle);

  const dayFactor = clamp01((sunSin + 0.1) / 0.65);
  const duskFactor = clamp01(1 - Math.abs(sunSin) * 2.8);
  const nightFactor = clamp01((-sunSin + 0.12) * 1.9);

  const seasonalCos = Math.cos(((day - 355) / 365) * Math.PI * 2);
  const maxSolarElevHeight = 62 + seasonalCos * 26;
  const sunHeight = Math.max(14, Math.abs(sunSin) * maxSolarElevHeight);
  const sunDirX = Math.cos(sunAngle) * 65;

  const maxSolarElevDeg = 68 + seasonalCos * 23.4; // ~91.4 deg max in Dec vs ~44.6 deg in Jun (Oamaru 45.1°S)
  const sunElevationDeg = Number((sunSin * Math.min(82, maxSolarElevDeg)).toFixed(2));
  const sunAzimuthDeg = Number((((Math.atan2(sunDirX, -32) * 180) / Math.PI + 360) % 360).toFixed(2));

  // Synodic lunar offset (~29.53-day cycle relative to Jan 1, 1914)
  const lunarPhaseOffsetHours = (((day % 29.53) / 29.53) * 24 - 12);
  const moonHourAngle = ((timeHour - OAMARU_SOLAR_NOON_NZMT + lunarPhaseOffsetHours) / 24) * Math.PI * 2;
  const moonElevationDeg = Number((-Math.cos(moonHourAngle) * 48).toFixed(2));
  const moonAzimuthDeg = Number((((moonHourAngle * 180) / Math.PI + 180) % 360).toFixed(2));

  return {
    sunriseHour: info.sunriseHour,
    sunsetHour: info.sunsetHour,
    sunAngle,
    sunSin,
    dayFactor,
    duskFactor,
    nightFactor,
    sunDirX,
    sunHeight,
    sunElevationDeg,
    sunAzimuthDeg,
    moonElevationDeg,
    moonAzimuthDeg,
  };
}

