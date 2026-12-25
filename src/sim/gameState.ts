import type { ArthurTourSerializedState } from './arthurTour';
import {
  Weekday1914,
  computeAmbientTempC,
  computeCelestialLight,
  get1914CalendarInfo,
  getSeasonClimateInfo,
} from './climate';
import type { ActiveErrandState } from './errands';
import type { TrafficSerializedState } from './oamaruTraffic';
import { ARTHUR_LESSON_STEPS, PASSENGERS, PassengerId } from './passengers';
import { isCompany, type CompanyId } from './roster';
import { DEFAULT_SIM_SEED, normalizeSeed } from './seededRng';
import { getTerrainHeightAndSurface } from './terrain';
import type {
  CameraMode,
  ControlMode,
  GearSelection,
  RacePhase,
  TimeOfDayPreset,
  TrialMode,
  VehicleControls,
  WeatherType,
} from './types';

export const GAME_STATE_SCHEMA_VERSION = 1 as const;
export const GAME_STATE_APP_VERSION = 'v1.9.5';

export interface GameStateMode {
  trialMode: TrialMode;
  startShieldOpen: boolean;
  hasStartedOnce: boolean;
  racePhase: RacePhase;
  countdownSec: number;
  goBannerSec: number;
}

export interface GameStateCar {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  yawRate: number;
  speedMps: number;
  speedMph: number;
  forwardSpeedMps: number;
  ignitionOn: boolean;
  engineRunning: boolean;
  crankingProgress: number;
  crankKickbackWarning: boolean;
  rpm: number;
  engineTempC: number;
  isOverheating: boolean;
  backfireTrigger: number;
  stallWarning: boolean;
  knocking: boolean;
  impactStrength: number;
  mudAccumulation: number;
  gear: GearSelection;
  clutchEngagement: number;
  handThrottle: number;
  sparkAdvance: number;
  handbrakePos: number;
  steerAngle: number;
  lapCount: number;
  nextSector: number;
  currentLapSec: number;
  lastLapSec: number | null;
  bestLapSec: number | null;
  courtesyScore: number;
  distanceDrivenMiles: number;
  controls: VehicleControls;
  // Reserved / future modelled fields documented in GAME_DESIGN.md §6.1
  fuel: number;
  water: number;
  tyres: [number, number, number, number];
  damage: number;
  dust: number;
  faults: string[];
  hoodUp: boolean;
}

export interface GameStatePeople {
  passengers: {
    onboardId: PassengerId | null;
    cooldowns: Partial<Record<PassengerId, number>>;
  };
  /** Friends and dogs in the car, by boarding. Who drives is the player's choice (App.tsx), not part of a scene. */
  company: CompanyId[];
  arthur: {
    hasMetArthur: boolean;
    lessonActive: boolean;
    lessonStep: number;
    guidedTour: ArthurTourSerializedState;
  };
  errands: ActiveErrandState;
}

export interface GameStateDate {
  dayOfYear: number;
  year: 1914;
  month: number;
  day: number;
  dateLabel: string;
  weekday: Weekday1914;
  isoDate: string;
  isMarketDay: boolean;
  isSunday: boolean;
  datedEvent: string | null;
}

export interface GameStateLight {
  timePreset: TimeOfDayPreset;
  timeHour: number;
  sunriseHour: number;
  sunsetHour: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  moonPhase: number;
  moonElevationDeg: number;
  moonAzimuthDeg: number;
  cloudCover: number;
  gasStreetLampsLit: boolean | null;
  windowLightsLit: boolean | null;
  carLampsLit: boolean | null;
  fogDensity: number | null;
  visibilityMeters: number;
}

export interface GameStateWeather {
  weather: WeatherType;
  autoWeather: boolean;
  autoWeatherTimer: number;
  autoRollSeed: number;
  temperatureC: number;
  rainIntensity: number;
  snowIntensity: number;
  frost: number;
  windMps: number;
  windDirectionDeg: number;
  wetness: number;
  mud: number;
  snowCover: number;
}

export interface GameStateWorld {
  seasonName: 'Summer' | 'Autumn' | 'Winter' | 'Spring';
  kiwiGrudgeActive: boolean;
  arthurTourSuppressGrudge: boolean;
  actors: 'by-seed' | 'explicit';
  traffic: Partial<TrafficSerializedState> | null;
  /** C-098: what the contact world must remember (knocked props, shoved vehicles); absent with today's crash rules. */
  contacts?: unknown;
}

export interface GameStateView {
  cameraMode: CameraMode;
  recordCameraMode: CameraMode;
  headLook: {
    yaw: number;
    pitch: number;
    targetYaw: number;
    targetPitch: number;
    gyroEnabled: boolean;
  };
  controlMode: ControlMode;
  qualityMode: 'fun' | 'realistic';
  showHUD: boolean;
  photoMode: boolean;
  wiperOn: boolean;
  steerSensitivity: number;
}

export interface GameState {
  schemaVersion: 1;
  appVersion: string;
  seed: number;
  rngState: number;
  elapsed: number;
  mode: GameStateMode;
  car: GameStateCar;
  people: GameStatePeople;
  date: GameStateDate;
  light: GameStateLight;
  weather: GameStateWeather;
  world: GameStateWorld;
  view: GameStateView;
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (infer U)[]
    ? U[]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

export type GameStateInput = DeepPartial<GameState>;

export interface ApplyStateResult {
  ok: boolean;
  error?: string;
  schemaVersion?: number;
  applied: string[];
  defaulted: string[];
}

const VALID_TRIAL_MODES = new Set<TrialMode>(['pre-race', 'race']);
const VALID_RACE_PHASES = new Set<RacePhase>(['idle', 'countdown', 'racing', 'finished']);
const VALID_WEATHERS = new Set<WeatherType>(['sunny', 'cloudy', 'rainy', 'snowy', 'windy']);
const VALID_TIME_PRESETS = new Set<TimeOfDayPreset>(['day', 'dusk', 'night', 'auto']);
const VALID_CAMERA_MODES = new Set<CameraMode>(['chase', 'cockpit', 'bonnet', 'orbit']);
const VALID_CONTROL_MODES = new Set<ControlMode>(['standard', 'authentic']);
const VALID_QUALITY_MODES = new Set<'fun' | 'realistic'>(['fun', 'realistic']);
const VALID_GEARS = new Set<GearSelection>(['N', 'LOW', 'HIGH', 'REV']);
const VALID_ERRAND_PHASES = new Set<ActiveErrandState['phase']>(['idle', 'to-pickup', 'to-dropoff', 'completed']);
const VALID_TOUR_PHASES = new Set(['idle', 'intro', 'driving', 'handover', 'complete']);
const VALID_PASSENGER_IDS = new Set<PassengerId>(PASSENGERS.map((p) => p.id));

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function createDefaultGuidedTourState(): ArthurTourSerializedState {
  return {
    phase: 'idle',
    introClock: 0,
    handoverClock: 0,
    crankTriggered: false,
    traveledMeters: 0,
    lastCircuitDist: 46,
    activeBeatId: null,
    activeChapterTitle: '',
    activeLine: '',
    activeControlHint: null,
    activeHighlight: null,
    spokenBeatIds: [],
    brakingForFinish: false,
  };
}

export function createDefaultGameState(): GameState {
  const dayOfYear = 45; // 1914-02-14 (Saturday market day, Oamaru late summer)
  const timeHour = 14.0;
  const weather: WeatherType = 'sunny';
  const cal = get1914CalendarInfo(dayOfYear);
  const season = getSeasonClimateInfo(dayOfYear);
  const cel = computeCelestialLight(dayOfYear, timeHour);
  const startX = -56;
  const startZ = 0;
  const ground = getTerrainHeightAndSurface(startX, startZ);

  return {
    schemaVersion: GAME_STATE_SCHEMA_VERSION,
    appVersion: GAME_STATE_APP_VERSION,
    seed: DEFAULT_SIM_SEED,
    rngState: DEFAULT_SIM_SEED,
    elapsed: 0,
    mode: {
      trialMode: 'pre-race',
      startShieldOpen: false,
      hasStartedOnce: true,
      racePhase: 'idle',
      countdownSec: 0,
      goBannerSec: 0,
    },
    car: {
      x: startX,
      y: Number((ground.height + 0.036).toFixed(4)),
      z: startZ,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Number((Math.PI / 2).toFixed(5)),
      pitch: 0,
      roll: 0,
      yawRate: 0,
      speedMps: 0,
      speedMph: 0,
      forwardSpeedMps: 0,
      ignitionOn: true,
      engineRunning: true,
      crankingProgress: 0,
      crankKickbackWarning: false,
      rpm: 520,
      engineTempC: 76,
      isOverheating: false,
      backfireTrigger: 0,
      stallWarning: false,
      knocking: false,
      impactStrength: 0,
      mudAccumulation: 0,
      gear: 'N',
      clutchEngagement: 0,
      handThrottle: 0.14,
      sparkAdvance: 0.38,
      handbrakePos: 0.5,
      steerAngle: 0,
      lapCount: 1,
      nextSector: 1,
      currentLapSec: 0,
      lastLapSec: null,
      bestLapSec: null,
      courtesyScore: 100,
      distanceDrivenMiles: 0,
      controls: {
        steer: 0,
        horn: false,
        throttleInput: 0,
        brakeInput: 0,
        reverseInput: false,
        handThrottle: 0.14,
        sparkAdvance: 0.38,
        lowPedal: false,
        reversePedal: false,
        brakePedal: false,
        handbrakePos: 0.5,
      },
      fuel: 1,
      water: 1,
      tyres: [1, 1, 1, 1],
      damage: 0,
      dust: 0,
      faults: [],
      hoodUp: false,
    },
    people: {
      passengers: {
        onboardId: null,
        cooldowns: {},
      },
      company: [],
      arthur: {
        hasMetArthur: false,
        lessonActive: false,
        lessonStep: 1,
        guidedTour: createDefaultGuidedTourState(),
      },
      errands: {
        errandIndex: 0,
        phase: 'idle',
        completedCount: 0,
        cleanStreak: 0,
        statusMessage: null,
      },
    },
    date: {
      dayOfYear,
      year: 1914,
      month: cal.monthIndex + 1,
      day: cal.dayOfMonth,
      dateLabel: cal.dateLabel,
      weekday: cal.weekday,
      isoDate: cal.isoDate,
      isMarketDay: cal.weekday === 'Saturday',
      isSunday: cal.weekday === 'Sunday',
      datedEvent: null,
    },
    light: {
      timePreset: 'day',
      timeHour,
      sunriseHour: Number(cel.sunriseHour.toFixed(3)),
      sunsetHour: Number(cel.sunsetHour.toFixed(3)),
      sunElevationDeg: cel.sunElevationDeg,
      sunAzimuthDeg: cel.sunAzimuthDeg,
      moonPhase: Number(((dayOfYear % 29.53) / 29.53).toFixed(3)),
      moonElevationDeg: cel.moonElevationDeg,
      moonAzimuthDeg: cel.moonAzimuthDeg,
      cloudCover: 0.12,
      gasStreetLampsLit: null,
      windowLightsLit: null,
      carLampsLit: null,
      fogDensity: null,
      visibilityMeters: 300,
    },
    weather: {
      weather,
      autoWeather: false,
      autoWeatherTimer: 0,
      autoRollSeed: 0,
      temperatureC: computeAmbientTempC(dayOfYear, timeHour, weather),
      rainIntensity: 0,
      snowIntensity: 0,
      frost: 0,
      windMps: 1.8,
      windDirectionDeg: 315,
      wetness: 0,
      mud: 0,
      snowCover: 0,
    },
    world: {
      seasonName: season.seasonName,
      kiwiGrudgeActive: false,
      arthurTourSuppressGrudge: false,
      actors: 'by-seed',
      traffic: null,
    },
    view: {
      cameraMode: 'chase',
      recordCameraMode: 'chase',
      headLook: {
        yaw: 0,
        pitch: 0,
        targetYaw: 0,
        targetPitch: 0,
        gyroEnabled: false,
      },
      controlMode: 'standard',
      qualityMode: 'fun',
      showHUD: true,
      photoMode: false,
      wiperOn: false,
      steerSensitivity: 1.0,
    },
  };
}

export function defaultVisibilityForWeather(weather: WeatherType): number {
  if (weather === 'snowy') return 85;
  if (weather === 'rainy') return 110;
  if (weather === 'cloudy') return 195;
  if (weather === 'windy') return 220;
  return 300;
}

export function defaultWindForWeather(weather: WeatherType): number {
  if (weather === 'windy') return 14.8;
  if (weather === 'rainy') return 7.8;
  if (weather === 'snowy') return 4.8;
  if (weather === 'cloudy') return 3.2;
  return 1.8;
}

export type ValidationOutcome =
  | {
      ok: true;
      state: GameState;
      applied: string[];
      defaulted: string[];
      explicitFields: {
        carY: boolean;
        carVel: boolean;
        lightFogDensity: boolean;
        lightVisibility: boolean;
        weatherTempC: boolean;
        weatherWetness: boolean;
        weatherSnowCover: boolean;
        weatherWindMps: boolean;
      };
    }
  | {
      ok: false;
      error: string;
      schemaVersion?: number;
      applied: string[];
      defaulted: string[];
    };

/**
 * Validates and normalizes an untrusted GameState JSON input without mutating live sim state.
 * Refuses any unknown or newer schemaVersion cleanly.
 */
export function validateAndNormalizeGameState(raw: unknown): ValidationOutcome {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'GameState must be a plain JSON object.', applied: [], defaulted: [] };
  }

  if ('schemaVersion' in raw && raw.schemaVersion !== undefined) {
    if (
      typeof raw.schemaVersion !== 'number' ||
      !Number.isInteger(raw.schemaVersion) ||
      raw.schemaVersion !== GAME_STATE_SCHEMA_VERSION
    ) {
      return {
        ok: false,
        error: `Unsupported GameState schemaVersion: ${String(raw.schemaVersion)} (expected ${GAME_STATE_SCHEMA_VERSION}).`,
        schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : undefined,
        applied: [],
        defaulted: [],
      };
    }
  }

  const out = createDefaultGameState();
  const applied: string[] = [];
  const defaulted: string[] = [];

  const fail = (error: string): ValidationOutcome => ({
    ok: false,
    error,
    schemaVersion: out.schemaVersion,
    applied: [],
    defaulted: [],
  });

  const mark = (path: string, wasProvided: boolean) => {
    if (wasProvided) applied.push(path);
    else defaulted.push(path);
  };

  if (raw.seed !== undefined) {
    if (!isFiniteNum(raw.seed)) return fail('Invalid seed: expected finite number.');
    out.seed = normalizeSeed(raw.seed);
    mark('seed', true);
  } else {
    mark('seed', false);
  }

  if (raw.rngState !== undefined) {
    if (!isFiniteNum(raw.rngState)) return fail('Invalid rngState: expected finite number.');
    out.rngState = normalizeSeed(raw.rngState);
    mark('rngState', true);
  } else {
    out.rngState = out.seed;
    mark('rngState', false);
  }

  if (raw.elapsed !== undefined) {
    if (!isFiniteNum(raw.elapsed) || raw.elapsed < 0) return fail('Invalid elapsed: expected non-negative number.');
    out.elapsed = raw.elapsed;
    mark('elapsed', true);
  } else {
    mark('elapsed', false);
  }

  // --- mode ---
  if (raw.mode !== undefined) {
    if (!isPlainObject(raw.mode)) return fail('Invalid mode section.');
    if (raw.mode.trialMode !== undefined) {
      if (!VALID_TRIAL_MODES.has(raw.mode.trialMode as TrialMode)) {
        return fail(`Invalid mode.trialMode: ${String(raw.mode.trialMode)}`);
      }
      out.mode.trialMode = raw.mode.trialMode as TrialMode;
      mark('mode.trialMode', true);
    } else mark('mode.trialMode', false);

    if (raw.mode.startShieldOpen !== undefined) {
      if (typeof raw.mode.startShieldOpen !== 'boolean') return fail('Invalid mode.startShieldOpen.');
      out.mode.startShieldOpen = raw.mode.startShieldOpen;
    }
    if (raw.mode.hasStartedOnce !== undefined) {
      if (typeof raw.mode.hasStartedOnce !== 'boolean') return fail('Invalid mode.hasStartedOnce.');
      out.mode.hasStartedOnce = raw.mode.hasStartedOnce;
    }
    if (raw.mode.racePhase !== undefined) {
      if (!VALID_RACE_PHASES.has(raw.mode.racePhase as RacePhase)) {
        return fail(`Invalid mode.racePhase: ${String(raw.mode.racePhase)}`);
      }
      out.mode.racePhase = raw.mode.racePhase as RacePhase;
      mark('mode.racePhase', true);
    } else mark('mode.racePhase', false);

    if (raw.mode.countdownSec !== undefined) {
      if (!isFiniteNum(raw.mode.countdownSec) || raw.mode.countdownSec < 0) {
        return fail('Invalid mode.countdownSec.');
      }
      out.mode.countdownSec = raw.mode.countdownSec;
    }
    if (raw.mode.goBannerSec !== undefined) {
      if (!isFiniteNum(raw.mode.goBannerSec) || raw.mode.goBannerSec < 0) {
        return fail('Invalid mode.goBannerSec.');
      }
      out.mode.goBannerSec = raw.mode.goBannerSec;
    }
  } else {
    mark('mode', false);
  }

  // --- date ---
  if (raw.date !== undefined) {
    if (!isPlainObject(raw.date)) return fail('Invalid date section.');
    if (raw.date.dayOfYear !== undefined) {
      if (!isFiniteNum(raw.date.dayOfYear) || raw.date.dayOfYear < 1 || raw.date.dayOfYear > 365) {
        return fail(`Invalid date.dayOfYear: ${String(raw.date.dayOfYear)}`);
      }
      out.date.dayOfYear = Math.round(raw.date.dayOfYear);
      mark('date.dayOfYear', true);
    } else {
      mark('date.dayOfYear', false);
    }
    if (raw.date.datedEvent !== undefined) {
      if (raw.date.datedEvent !== null && typeof raw.date.datedEvent !== 'string') {
        return fail('Invalid date.datedEvent.');
      }
      out.date.datedEvent = raw.date.datedEvent;
    }
  } else {
    mark('date', false);
  }

  const calInfo = get1914CalendarInfo(out.date.dayOfYear);
  const seasonInfo = getSeasonClimateInfo(out.date.dayOfYear);
  out.date.year = 1914;
  out.date.month = calInfo.monthIndex + 1;
  out.date.day = calInfo.dayOfMonth;
  out.date.dateLabel = calInfo.dateLabel;
  out.date.weekday = calInfo.weekday;
  out.date.isoDate = calInfo.isoDate;
  out.date.isMarketDay = calInfo.weekday === 'Saturday';
  out.date.isSunday = calInfo.weekday === 'Sunday';
  out.world.seasonName = seasonInfo.seasonName;

  // --- weather ---
  let explicitTemp = false;
  let explicitWetness = false;
  let explicitSnowCover = false;
  let explicitWind = false;

  if (raw.weather !== undefined) {
    if (!isPlainObject(raw.weather)) return fail('Invalid weather section.');
    if (raw.weather.weather !== undefined) {
      if (!VALID_WEATHERS.has(raw.weather.weather as WeatherType)) {
        return fail(`Invalid weather.weather: ${String(raw.weather.weather)}`);
      }
      out.weather.weather = raw.weather.weather as WeatherType;
      mark('weather.weather', true);
    } else {
      mark('weather.weather', false);
    }
    if (raw.weather.autoWeather !== undefined) {
      if (typeof raw.weather.autoWeather !== 'boolean') return fail('Invalid weather.autoWeather.');
      out.weather.autoWeather = raw.weather.autoWeather;
    }
    if (raw.weather.autoWeatherTimer !== undefined) {
      if (!isFiniteNum(raw.weather.autoWeatherTimer)) return fail('Invalid weather.autoWeatherTimer.');
      out.weather.autoWeatherTimer = Math.max(0, raw.weather.autoWeatherTimer);
    }
    if (raw.weather.autoRollSeed !== undefined) {
      if (!isFiniteNum(raw.weather.autoRollSeed)) return fail('Invalid weather.autoRollSeed.');
      out.weather.autoRollSeed = Math.max(0, Math.round(raw.weather.autoRollSeed));
    }
    if (raw.weather.rainIntensity !== undefined) {
      if (!isFiniteNum(raw.weather.rainIntensity)) return fail('Invalid weather.rainIntensity.');
      out.weather.rainIntensity = Math.max(0, Math.min(1, raw.weather.rainIntensity));
    } else {
      out.weather.rainIntensity = out.weather.weather === 'rainy' ? 1 : 0;
    }
    if (raw.weather.snowIntensity !== undefined) {
      if (!isFiniteNum(raw.weather.snowIntensity)) return fail('Invalid weather.snowIntensity.');
      out.weather.snowIntensity = Math.max(0, Math.min(1, raw.weather.snowIntensity));
    } else {
      out.weather.snowIntensity = out.weather.weather === 'snowy' ? 1 : 0;
    }
    if (raw.weather.frost !== undefined) {
      if (!isFiniteNum(raw.weather.frost)) return fail('Invalid weather.frost.');
      out.weather.frost = Math.max(0, Math.min(1, raw.weather.frost));
    }
    if (raw.weather.mud !== undefined) {
      if (!isFiniteNum(raw.weather.mud)) return fail('Invalid weather.mud.');
      out.weather.mud = Math.max(0, Math.min(1, raw.weather.mud));
    }
    if (raw.weather.windDirectionDeg !== undefined) {
      if (!isFiniteNum(raw.weather.windDirectionDeg)) return fail('Invalid weather.windDirectionDeg.');
      out.weather.windDirectionDeg = ((raw.weather.windDirectionDeg % 360) + 360) % 360;
    }
    if (raw.weather.wetness !== undefined) {
      if (!isFiniteNum(raw.weather.wetness)) return fail('Invalid weather.wetness.');
      out.weather.wetness = Math.max(0, Math.min(1, raw.weather.wetness));
      explicitWetness = true;
    } else {
      out.weather.wetness =
        out.weather.weather === 'rainy'
          ? 1.0
          : out.weather.weather === 'cloudy'
            ? 0.14
            : out.weather.weather === 'snowy'
              ? 0.16
              : 0;
    }
    if (raw.weather.snowCover !== undefined) {
      if (!isFiniteNum(raw.weather.snowCover)) return fail('Invalid weather.snowCover.');
      out.weather.snowCover = Math.max(0, Math.min(1, raw.weather.snowCover));
      explicitSnowCover = true;
    } else {
      out.weather.snowCover = out.weather.weather === 'snowy' ? 1.0 : 0;
    }
    if (raw.weather.windMps !== undefined) {
      if (!isFiniteNum(raw.weather.windMps) || raw.weather.windMps < 0) return fail('Invalid weather.windMps.');
      out.weather.windMps = raw.weather.windMps;
      explicitWind = true;
    } else {
      out.weather.windMps = defaultWindForWeather(out.weather.weather);
    }
    if (raw.weather.temperatureC !== undefined) {
      if (!isFiniteNum(raw.weather.temperatureC)) return fail('Invalid weather.temperatureC.');
      out.weather.temperatureC = raw.weather.temperatureC;
      explicitTemp = true;
    }
  } else {
    mark('weather', false);
  }

  // --- light ---
  let explicitFog = false;
  let explicitVis = false;
  if (raw.light !== undefined) {
    if (!isPlainObject(raw.light)) return fail('Invalid light section.');
    if (raw.light.timePreset !== undefined) {
      if (!VALID_TIME_PRESETS.has(raw.light.timePreset as TimeOfDayPreset)) {
        return fail(`Invalid light.timePreset: ${String(raw.light.timePreset)}`);
      }
      out.light.timePreset = raw.light.timePreset as TimeOfDayPreset;
      mark('light.timePreset', true);
    } else {
      mark('light.timePreset', false);
    }
    if (raw.light.timeHour !== undefined) {
      if (!isFiniteNum(raw.light.timeHour) || raw.light.timeHour < 0 || raw.light.timeHour > 24) {
        return fail(`Invalid light.timeHour: ${String(raw.light.timeHour)}`);
      }
      out.light.timeHour = raw.light.timeHour % 24;
      mark('light.timeHour', true);
      if (raw.light.timePreset === undefined) {
        if (out.light.timeHour >= seasonInfo.sunsetHour - 0.8 && out.light.timeHour <= seasonInfo.sunsetHour + 0.8) {
          out.light.timePreset = 'dusk';
        } else if (out.light.timeHour > seasonInfo.sunsetHour + 0.8 || out.light.timeHour < seasonInfo.sunriseHour - 0.5) {
          out.light.timePreset = 'night';
        } else {
          out.light.timePreset = 'day';
        }
      }
    } else {
      if (out.light.timePreset === 'dusk') {
        out.light.timeHour = Number((seasonInfo.sunsetHour - 0.15).toFixed(2));
      } else if (out.light.timePreset === 'night') {
        out.light.timeHour = 22.5;
      }
      mark('light.timeHour', false);
    }
    if (raw.light.cloudCover !== undefined) {
      if (!isFiniteNum(raw.light.cloudCover)) return fail('Invalid light.cloudCover.');
      out.light.cloudCover = Math.max(0, Math.min(1, raw.light.cloudCover));
    } else {
      out.light.cloudCover =
        out.weather.weather === 'rainy' || out.weather.weather === 'snowy'
          ? 0.9
          : out.weather.weather === 'cloudy'
            ? 0.72
            : out.weather.weather === 'windy'
              ? 0.35
              : 0.12;
    }
    if (raw.light.gasStreetLampsLit !== undefined) {
      if (raw.light.gasStreetLampsLit !== null && typeof raw.light.gasStreetLampsLit !== 'boolean') {
        return fail('Invalid light.gasStreetLampsLit.');
      }
      out.light.gasStreetLampsLit = raw.light.gasStreetLampsLit;
    }
    if (raw.light.windowLightsLit !== undefined) {
      if (raw.light.windowLightsLit !== null && typeof raw.light.windowLightsLit !== 'boolean') {
        return fail('Invalid light.windowLightsLit.');
      }
      out.light.windowLightsLit = raw.light.windowLightsLit;
    }
    if (raw.light.carLampsLit !== undefined) {
      if (raw.light.carLampsLit !== null && typeof raw.light.carLampsLit !== 'boolean') {
        return fail('Invalid light.carLampsLit.');
      }
      out.light.carLampsLit = raw.light.carLampsLit;
    }
    if (raw.light.fogDensity !== undefined) {
      if (raw.light.fogDensity !== null && (!isFiniteNum(raw.light.fogDensity) || raw.light.fogDensity < 0)) {
        return fail('Invalid light.fogDensity.');
      }
      out.light.fogDensity = raw.light.fogDensity;
      explicitFog = raw.light.fogDensity !== null;
    }
    if (raw.light.visibilityMeters !== undefined) {
      if (!isFiniteNum(raw.light.visibilityMeters) || raw.light.visibilityMeters <= 0) {
        return fail('Invalid light.visibilityMeters.');
      }
      out.light.visibilityMeters = raw.light.visibilityMeters;
      explicitVis = true;
    }
  } else {
    mark('light', false);
  }

  const cel = computeCelestialLight(out.date.dayOfYear, out.light.timeHour);
  out.light.sunriseHour = Number(cel.sunriseHour.toFixed(3));
  out.light.sunsetHour = Number(cel.sunsetHour.toFixed(3));
  out.light.sunElevationDeg = cel.sunElevationDeg;
  out.light.sunAzimuthDeg = cel.sunAzimuthDeg;
  out.light.moonPhase = Number(((out.date.dayOfYear % 29.53) / 29.53).toFixed(3));
  out.light.moonElevationDeg = cel.moonElevationDeg;
  out.light.moonAzimuthDeg = cel.moonAzimuthDeg;
  if (!explicitVis) {
    out.light.visibilityMeters = defaultVisibilityForWeather(out.weather.weather);
  }
  if (!explicitTemp) {
    out.weather.temperatureC = computeAmbientTempC(out.date.dayOfYear, out.light.timeHour, out.weather.weather);
  }
  if (!explicitTemp && out.weather.frost === 0 && out.weather.temperatureC <= 1.5) {
    out.weather.frost = 0.5;
  }

  // --- car ---
  let explicitCarY = false;
  let explicitCarVel = false;
  if (raw.car !== undefined) {
    if (!isPlainObject(raw.car)) return fail('Invalid car section.');
    const c = raw.car;
    if (c.x !== undefined) {
      if (!isFiniteNum(c.x)) return fail('Invalid car.x.');
      out.car.x = c.x;
      mark('car.x', true);
    } else mark('car.x', false);
    if (c.z !== undefined) {
      if (!isFiniteNum(c.z)) return fail('Invalid car.z.');
      out.car.z = c.z;
      mark('car.z', true);
    } else mark('car.z', false);
    if (c.yaw !== undefined) {
      if (!isFiniteNum(c.yaw)) return fail('Invalid car.yaw.');
      out.car.yaw = c.yaw;
      mark('car.yaw', true);
    } else mark('car.yaw', false);

    if (c.y !== undefined) {
      if (!isFiniteNum(c.y)) return fail('Invalid car.y.');
      out.car.y = c.y;
      explicitCarY = true;
    } else {
      out.car.y = Number((getTerrainHeightAndSurface(out.car.x, out.car.z).height + 0.036).toFixed(4));
    }

    if (c.vx !== undefined) {
      if (!isFiniteNum(c.vx)) return fail('Invalid car.vx.');
      out.car.vx = c.vx;
      explicitCarVel = true;
    }
    if (c.vy !== undefined) {
      if (!isFiniteNum(c.vy)) return fail('Invalid car.vy.');
      out.car.vy = c.vy;
    }
    if (c.vz !== undefined) {
      if (!isFiniteNum(c.vz)) return fail('Invalid car.vz.');
      out.car.vz = c.vz;
      explicitCarVel = true;
    }

    if (!explicitCarVel && isFiniteNum(c.speedMps)) {
      out.car.vx = Math.sin(out.car.yaw) * c.speedMps;
      out.car.vz = Math.cos(out.car.yaw) * c.speedMps;
      explicitCarVel = true;
    } else if (!explicitCarVel && isFiniteNum(c.speedMph)) {
      const mps = c.speedMph / 2.23694;
      out.car.vx = Math.sin(out.car.yaw) * mps;
      out.car.vz = Math.cos(out.car.yaw) * mps;
      explicitCarVel = true;
    }

    const fwdX = Math.sin(out.car.yaw);
    const fwdZ = Math.cos(out.car.yaw);
    out.car.speedMps = Math.hypot(out.car.vx, out.car.vz);
    out.car.speedMph = out.car.speedMps * 2.23694;
    out.car.forwardSpeedMps = out.car.vx * fwdX + out.car.vz * fwdZ;

    if (c.pitch !== undefined) {
      if (!isFiniteNum(c.pitch)) return fail('Invalid car.pitch.');
      out.car.pitch = c.pitch;
    }
    if (c.roll !== undefined) {
      if (!isFiniteNum(c.roll)) return fail('Invalid car.roll.');
      out.car.roll = c.roll;
    }
    if (c.yawRate !== undefined) {
      if (!isFiniteNum(c.yawRate)) return fail('Invalid car.yawRate.');
      out.car.yawRate = c.yawRate;
    }
    if (c.ignitionOn !== undefined) {
      if (typeof c.ignitionOn !== 'boolean') return fail('Invalid car.ignitionOn.');
      out.car.ignitionOn = c.ignitionOn;
    }
    if (c.engineRunning !== undefined) {
      if (typeof c.engineRunning !== 'boolean') return fail('Invalid car.engineRunning.');
      out.car.engineRunning = c.engineRunning && out.car.ignitionOn;
    }
    if (c.crankingProgress !== undefined) {
      if (!isFiniteNum(c.crankingProgress)) return fail('Invalid car.crankingProgress.');
      out.car.crankingProgress = Math.max(0, Math.min(1, c.crankingProgress));
    }
    if (c.crankKickbackWarning !== undefined) {
      if (typeof c.crankKickbackWarning !== 'boolean') return fail('Invalid car.crankKickbackWarning.');
      out.car.crankKickbackWarning = c.crankKickbackWarning;
    }
    if (c.rpm !== undefined) {
      if (!isFiniteNum(c.rpm) || c.rpm < 0) return fail('Invalid car.rpm.');
      out.car.rpm = c.rpm;
    } else if (!out.car.engineRunning) {
      out.car.rpm = 0;
    }
    if (c.engineTempC !== undefined) {
      if (!isFiniteNum(c.engineTempC)) return fail('Invalid car.engineTempC.');
      out.car.engineTempC = c.engineTempC;
    }
    if (c.isOverheating !== undefined) {
      if (typeof c.isOverheating !== 'boolean') return fail('Invalid car.isOverheating.');
      out.car.isOverheating = c.isOverheating;
    }
    if (c.backfireTrigger !== undefined) {
      if (!isFiniteNum(c.backfireTrigger)) return fail('Invalid car.backfireTrigger.');
      out.car.backfireTrigger = Math.max(0, Math.round(c.backfireTrigger));
    }
    if (c.stallWarning !== undefined) {
      if (typeof c.stallWarning !== 'boolean') return fail('Invalid car.stallWarning.');
      out.car.stallWarning = c.stallWarning;
    }
    if (c.knocking !== undefined) {
      if (typeof c.knocking !== 'boolean') return fail('Invalid car.knocking.');
      out.car.knocking = c.knocking;
    }
    if (c.impactStrength !== undefined) {
      if (!isFiniteNum(c.impactStrength)) return fail('Invalid car.impactStrength.');
      out.car.impactStrength = Math.max(0, Math.min(1, c.impactStrength));
    }
    if (c.mudAccumulation !== undefined) {
      if (!isFiniteNum(c.mudAccumulation)) return fail('Invalid car.mudAccumulation.');
      out.car.mudAccumulation = Math.max(0, Math.min(1, c.mudAccumulation));
    }
    if (c.gear !== undefined) {
      if (!VALID_GEARS.has(c.gear as GearSelection)) return fail(`Invalid car.gear: ${String(c.gear)}`);
      out.car.gear = c.gear as GearSelection;
    }
    if (c.clutchEngagement !== undefined) {
      if (!isFiniteNum(c.clutchEngagement)) return fail('Invalid car.clutchEngagement.');
      out.car.clutchEngagement = Math.max(0, Math.min(1, c.clutchEngagement));
    }
    if (c.handThrottle !== undefined) {
      if (!isFiniteNum(c.handThrottle)) return fail('Invalid car.handThrottle.');
      out.car.handThrottle = Math.max(0, Math.min(1, c.handThrottle));
    }
    if (c.sparkAdvance !== undefined) {
      if (!isFiniteNum(c.sparkAdvance)) return fail('Invalid car.sparkAdvance.');
      out.car.sparkAdvance = Math.max(0, Math.min(1, c.sparkAdvance));
    }
    if (c.handbrakePos !== undefined) {
      if (!isFiniteNum(c.handbrakePos)) return fail('Invalid car.handbrakePos.');
      out.car.handbrakePos = Math.max(0, Math.min(1, c.handbrakePos));
    }
    if (c.steerAngle !== undefined) {
      if (!isFiniteNum(c.steerAngle)) return fail('Invalid car.steerAngle.');
      out.car.steerAngle = c.steerAngle;
    }
    if (c.lapCount !== undefined) {
      if (!isFiniteNum(c.lapCount) || c.lapCount < 1) return fail('Invalid car.lapCount.');
      out.car.lapCount = Math.round(c.lapCount);
    }
    if (c.nextSector !== undefined) {
      if (!isFiniteNum(c.nextSector)) return fail('Invalid car.nextSector.');
      out.car.nextSector = Math.max(0, Math.min(3, Math.round(c.nextSector)));
    }
    if (c.currentLapSec !== undefined) {
      if (!isFiniteNum(c.currentLapSec) || c.currentLapSec < 0) return fail('Invalid car.currentLapSec.');
      out.car.currentLapSec = c.currentLapSec;
    }
    if (c.lastLapSec !== undefined) {
      if (c.lastLapSec !== null && !isFiniteNum(c.lastLapSec)) return fail('Invalid car.lastLapSec.');
      out.car.lastLapSec = c.lastLapSec;
    }
    if (c.bestLapSec !== undefined) {
      if (c.bestLapSec !== null && !isFiniteNum(c.bestLapSec)) return fail('Invalid car.bestLapSec.');
      out.car.bestLapSec = c.bestLapSec;
    }
    if (c.courtesyScore !== undefined) {
      if (!isFiniteNum(c.courtesyScore)) return fail('Invalid car.courtesyScore.');
      out.car.courtesyScore = Math.max(0, Math.min(100, c.courtesyScore));
    }
    if (c.distanceDrivenMiles !== undefined) {
      if (!isFiniteNum(c.distanceDrivenMiles) || c.distanceDrivenMiles < 0) {
        return fail('Invalid car.distanceDrivenMiles.');
      }
      out.car.distanceDrivenMiles = c.distanceDrivenMiles;
    }

    // Keep controls aligned with levers unless explicitly supplied
    out.car.controls.handThrottle = out.car.handThrottle;
    out.car.controls.sparkAdvance = out.car.sparkAdvance;
    out.car.controls.handbrakePos = out.car.handbrakePos;

    if (c.controls !== undefined) {
      if (!isPlainObject(c.controls)) return fail('Invalid car.controls.');
      const ct = c.controls;
      if (ct.steer !== undefined) {
        if (!isFiniteNum(ct.steer)) return fail('Invalid car.controls.steer.');
        out.car.controls.steer = Math.max(-1, Math.min(1, ct.steer));
      }
      if (ct.horn !== undefined) {
        if (typeof ct.horn !== 'boolean') return fail('Invalid car.controls.horn.');
        out.car.controls.horn = ct.horn;
      }
      if (ct.throttleInput !== undefined) {
        if (!isFiniteNum(ct.throttleInput)) return fail('Invalid car.controls.throttleInput.');
        out.car.controls.throttleInput = Math.max(0, Math.min(1, ct.throttleInput));
      }
      if (ct.brakeInput !== undefined) {
        if (!isFiniteNum(ct.brakeInput)) return fail('Invalid car.controls.brakeInput.');
        out.car.controls.brakeInput = Math.max(0, Math.min(1, ct.brakeInput));
      }
      if (ct.reverseInput !== undefined) {
        if (typeof ct.reverseInput !== 'boolean') return fail('Invalid car.controls.reverseInput.');
        out.car.controls.reverseInput = ct.reverseInput;
      }
      if (ct.handThrottle !== undefined) {
        if (!isFiniteNum(ct.handThrottle)) return fail('Invalid car.controls.handThrottle.');
        out.car.controls.handThrottle = Math.max(0, Math.min(1, ct.handThrottle));
        if (c.handThrottle === undefined) out.car.handThrottle = out.car.controls.handThrottle;
      }
      if (ct.sparkAdvance !== undefined) {
        if (!isFiniteNum(ct.sparkAdvance)) return fail('Invalid car.controls.sparkAdvance.');
        out.car.controls.sparkAdvance = Math.max(0, Math.min(1, ct.sparkAdvance));
        if (c.sparkAdvance === undefined) out.car.sparkAdvance = out.car.controls.sparkAdvance;
      }
      if (ct.lowPedal !== undefined) {
        if (typeof ct.lowPedal !== 'boolean') return fail('Invalid car.controls.lowPedal.');
        out.car.controls.lowPedal = ct.lowPedal;
      }
      if (ct.reversePedal !== undefined) {
        if (typeof ct.reversePedal !== 'boolean') return fail('Invalid car.controls.reversePedal.');
        out.car.controls.reversePedal = ct.reversePedal;
      }
      if (ct.brakePedal !== undefined) {
        if (typeof ct.brakePedal !== 'boolean') return fail('Invalid car.controls.brakePedal.');
        out.car.controls.brakePedal = ct.brakePedal;
      }
      if (ct.handbrakePos !== undefined) {
        if (!isFiniteNum(ct.handbrakePos)) return fail('Invalid car.controls.handbrakePos.');
        out.car.controls.handbrakePos = Math.max(0, Math.min(1, ct.handbrakePos));
        if (c.handbrakePos === undefined) out.car.handbrakePos = out.car.controls.handbrakePos;
      }
    }

    // Reserved unmodeled car status fields
    if (c.fuel !== undefined) {
      if (!isFiniteNum(c.fuel)) return fail('Invalid car.fuel.');
      out.car.fuel = Math.max(0, Math.min(1, c.fuel));
    }
    if (c.water !== undefined) {
      if (!isFiniteNum(c.water)) return fail('Invalid car.water.');
      out.car.water = Math.max(0, Math.min(1, c.water));
    }
    if (c.tyres !== undefined) {
      if (!Array.isArray(c.tyres) || c.tyres.length !== 4 || !c.tyres.every(isFiniteNum)) {
        return fail('Invalid car.tyres: expected [n,n,n,n].');
      }
      out.car.tyres = [
        Math.max(0, Math.min(1, c.tyres[0])),
        Math.max(0, Math.min(1, c.tyres[1])),
        Math.max(0, Math.min(1, c.tyres[2])),
        Math.max(0, Math.min(1, c.tyres[3])),
      ];
    }
    if (c.damage !== undefined) {
      if (!isFiniteNum(c.damage)) return fail('Invalid car.damage.');
      out.car.damage = Math.max(0, Math.min(1, c.damage));
    }
    if (c.dust !== undefined) {
      if (!isFiniteNum(c.dust)) return fail('Invalid car.dust.');
      out.car.dust = Math.max(0, Math.min(1, c.dust));
    }
    if (c.faults !== undefined) {
      if (!Array.isArray(c.faults) || !c.faults.every((f) => typeof f === 'string')) {
        return fail('Invalid car.faults.');
      }
      out.car.faults = [...c.faults];
    }
    if (c.hoodUp !== undefined) {
      if (typeof c.hoodUp !== 'boolean') return fail('Invalid car.hoodUp.');
      out.car.hoodUp = c.hoodUp;
    }
  } else {
    mark('car', false);
  }

  // --- people ---
  if (raw.people !== undefined) {
    if (!isPlainObject(raw.people)) return fail('Invalid people section.');
    if (raw.people.passengers !== undefined) {
      if (!isPlainObject(raw.people.passengers)) return fail('Invalid people.passengers.');
      const ps = raw.people.passengers;
      if (ps.onboardId !== undefined) {
        if (ps.onboardId !== null && !VALID_PASSENGER_IDS.has(ps.onboardId as PassengerId)) {
          return fail(`Invalid people.passengers.onboardId: ${String(ps.onboardId)}`);
        }
        out.people.passengers.onboardId = (ps.onboardId as PassengerId | null) ?? null;
        mark('people.passengers.onboardId', true);
      } else {
        mark('people.passengers.onboardId', false);
      }
      if (ps.cooldowns !== undefined) {
        if (!isPlainObject(ps.cooldowns)) return fail('Invalid people.passengers.cooldowns.');
        for (const [k, v] of Object.entries(ps.cooldowns)) {
          if (!VALID_PASSENGER_IDS.has(k as PassengerId) || !isFiniteNum(v) || v < 0) {
            return fail(`Invalid passenger cooldown entry for ${k}.`);
          }
          out.people.passengers.cooldowns[k as PassengerId] = v;
        }
      }
    } else {
      mark('people.passengers', false);
    }

    if (raw.people.company !== undefined) {
      const riding = raw.people.company;
      if (!Array.isArray(riding) || !riding.every((id) => typeof id === 'string' && isCompany(id))) return fail('Invalid people.company.');
      out.people.company = [...new Set(riding as CompanyId[])];
    }

    if (raw.people.arthur !== undefined) {
      if (!isPlainObject(raw.people.arthur)) return fail('Invalid people.arthur.');
      const ar = raw.people.arthur;
      if (ar.hasMetArthur !== undefined) {
        if (typeof ar.hasMetArthur !== 'boolean') return fail('Invalid people.arthur.hasMetArthur.');
        out.people.arthur.hasMetArthur = ar.hasMetArthur;
      }
      if (ar.lessonActive !== undefined) {
        if (typeof ar.lessonActive !== 'boolean') return fail('Invalid people.arthur.lessonActive.');
        out.people.arthur.lessonActive = ar.lessonActive;
        mark('people.arthur.lessonActive', true);
      }
      if (ar.lessonStep !== undefined) {
        if (!isFiniteNum(ar.lessonStep) || ar.lessonStep < 1 || ar.lessonStep > ARTHUR_LESSON_STEPS.length) {
          return fail(`Invalid people.arthur.lessonStep: ${String(ar.lessonStep)}`);
        }
        out.people.arthur.lessonStep = Math.round(ar.lessonStep);
        mark('people.arthur.lessonStep', true);
      }
      if (ar.guidedTour !== undefined) {
        if (!isPlainObject(ar.guidedTour)) return fail('Invalid people.arthur.guidedTour.');
        const gt = ar.guidedTour;
        const baseGt = out.people.arthur.guidedTour;
        if (gt.phase !== undefined) {
          if (!VALID_TOUR_PHASES.has(gt.phase as string)) {
            return fail(`Invalid arthur.guidedTour.phase: ${String(gt.phase)}`);
          }
          baseGt.phase = gt.phase as ArthurTourSerializedState['phase'];
          mark('people.arthur.guidedTour.phase', true);
        }
        if (gt.introClock !== undefined) {
          if (!isFiniteNum(gt.introClock) || gt.introClock < 0) return fail('Invalid arthur.guidedTour.introClock.');
          baseGt.introClock = gt.introClock;
        }
        if (gt.handoverClock !== undefined) {
          if (!isFiniteNum(gt.handoverClock) || gt.handoverClock < 0) {
            return fail('Invalid arthur.guidedTour.handoverClock.');
          }
          baseGt.handoverClock = gt.handoverClock;
        }
        if (gt.crankTriggered !== undefined) {
          if (typeof gt.crankTriggered !== 'boolean') return fail('Invalid arthur.guidedTour.crankTriggered.');
          baseGt.crankTriggered = gt.crankTriggered;
        }
        if (gt.traveledMeters !== undefined) {
          if (!isFiniteNum(gt.traveledMeters) || gt.traveledMeters < 0) {
            return fail('Invalid arthur.guidedTour.traveledMeters.');
          }
          baseGt.traveledMeters = gt.traveledMeters;
        }
        if (gt.lastCircuitDist !== undefined) {
          if (!isFiniteNum(gt.lastCircuitDist)) return fail('Invalid arthur.guidedTour.lastCircuitDist.');
          baseGt.lastCircuitDist = gt.lastCircuitDist;
        }
        if (gt.activeBeatId !== undefined) {
          if (gt.activeBeatId !== null && typeof gt.activeBeatId !== 'string') {
            return fail('Invalid arthur.guidedTour.activeBeatId.');
          }
          baseGt.activeBeatId = gt.activeBeatId;
        }
        if (gt.activeChapterTitle !== undefined) {
          if (typeof gt.activeChapterTitle !== 'string') return fail('Invalid arthur.guidedTour.activeChapterTitle.');
          baseGt.activeChapterTitle = gt.activeChapterTitle;
        }
        if (gt.activeLine !== undefined) {
          if (typeof gt.activeLine !== 'string') return fail('Invalid arthur.guidedTour.activeLine.');
          baseGt.activeLine = gt.activeLine;
        }
        if (gt.activeControlHint !== undefined) {
          if (gt.activeControlHint !== null && typeof gt.activeControlHint !== 'string') {
            return fail('Invalid arthur.guidedTour.activeControlHint.');
          }
          baseGt.activeControlHint = gt.activeControlHint;
        }
        if (gt.activeHighlight !== undefined) {
          baseGt.activeHighlight = (gt.activeHighlight as ArthurTourSerializedState['activeHighlight']) ?? null;
        }
        if (gt.spokenBeatIds !== undefined) {
          if (!Array.isArray(gt.spokenBeatIds) || !gt.spokenBeatIds.every((s) => typeof s === 'string')) {
            return fail('Invalid arthur.guidedTour.spokenBeatIds.');
          }
          baseGt.spokenBeatIds = [...gt.spokenBeatIds];
        }
        if (gt.brakingForFinish !== undefined) {
          if (typeof gt.brakingForFinish !== 'boolean') return fail('Invalid arthur.guidedTour.brakingForFinish.');
          baseGt.brakingForFinish = gt.brakingForFinish;
        }
      }
    } else {
      mark('people.arthur', false);
    }

    if (raw.people.errands !== undefined) {
      if (!isPlainObject(raw.people.errands)) return fail('Invalid people.errands.');
      const er = raw.people.errands;
      if (er.errandIndex !== undefined) {
        if (!isFiniteNum(er.errandIndex) || er.errandIndex < 0) return fail('Invalid errands.errandIndex.');
        out.people.errands.errandIndex = Math.round(er.errandIndex) % 4;
      }
      if (er.phase !== undefined) {
        if (!VALID_ERRAND_PHASES.has(er.phase as ActiveErrandState['phase'])) {
          return fail(`Invalid errands.phase: ${String(er.phase)}`);
        }
        out.people.errands.phase = er.phase as ActiveErrandState['phase'];
      }
      if (er.completedCount !== undefined) {
        if (!isFiniteNum(er.completedCount) || er.completedCount < 0) return fail('Invalid errands.completedCount.');
        out.people.errands.completedCount = Math.round(er.completedCount);
      }
      if (er.cleanStreak !== undefined) {
        if (!isFiniteNum(er.cleanStreak) || er.cleanStreak < 0) return fail('Invalid errands.cleanStreak.');
        out.people.errands.cleanStreak = Math.round(er.cleanStreak);
      }
      if (er.statusMessage !== undefined) {
        if (er.statusMessage !== null && typeof er.statusMessage !== 'string') {
          return fail('Invalid errands.statusMessage.');
        }
        out.people.errands.statusMessage = er.statusMessage;
      }
      mark('people.errands', true);
    } else {
      mark('people.errands', false);
    }
  } else {
    mark('people', false);
  }

  // --- world ---
  if (raw.world !== undefined) {
    if (!isPlainObject(raw.world)) return fail('Invalid world section.');
    if (raw.world.kiwiGrudgeActive !== undefined) {
      if (typeof raw.world.kiwiGrudgeActive !== 'boolean') return fail('Invalid world.kiwiGrudgeActive.');
      out.world.kiwiGrudgeActive = raw.world.kiwiGrudgeActive;
    }
    // world.stuckLanceCount (pre-C-089 saves) is ignored: the grudge no longer sticks anything in the car.
    if (raw.world.arthurTourSuppressGrudge !== undefined) {
      if (typeof raw.world.arthurTourSuppressGrudge !== 'boolean') {
        return fail('Invalid world.arthurTourSuppressGrudge.');
      }
      out.world.arthurTourSuppressGrudge = raw.world.arthurTourSuppressGrudge;
    }
    if (raw.world.actors !== undefined) {
      if (raw.world.actors !== 'by-seed' && raw.world.actors !== 'explicit') {
        return fail(`Invalid world.actors: ${String(raw.world.actors)}`);
      }
      out.world.actors = raw.world.actors;
    }
    if (raw.world.contacts !== undefined) out.world.contacts = raw.world.contacts;
    if (raw.world.traffic !== undefined) {
      if (raw.world.traffic !== null && !isPlainObject(raw.world.traffic)) {
        return fail('Invalid world.traffic.');
      }
      out.world.traffic = (raw.world.traffic as Partial<TrafficSerializedState> | null) ?? null;
      if (out.world.traffic && raw.world.actors === undefined) {
        out.world.actors = 'explicit';
      }
    }
    mark('world', true);
  } else {
    mark('world', false);
  }

  // --- view ---
  if (raw.view !== undefined) {
    if (!isPlainObject(raw.view)) return fail('Invalid view section.');
    if (raw.view.cameraMode !== undefined) {
      if (!VALID_CAMERA_MODES.has(raw.view.cameraMode as CameraMode)) {
        return fail(`Invalid view.cameraMode: ${String(raw.view.cameraMode)}`);
      }
      out.view.cameraMode = raw.view.cameraMode as CameraMode;
      mark('view.cameraMode', true);
    } else mark('view.cameraMode', false);

    if (raw.view.recordCameraMode !== undefined) {
      if (!VALID_CAMERA_MODES.has(raw.view.recordCameraMode as CameraMode)) {
        return fail(`Invalid view.recordCameraMode: ${String(raw.view.recordCameraMode)}`);
      }
      out.view.recordCameraMode = raw.view.recordCameraMode as CameraMode;
    } else {
      out.view.recordCameraMode = out.view.cameraMode;
    }

    if (raw.view.headLook !== undefined) {
      if (!isPlainObject(raw.view.headLook)) return fail('Invalid view.headLook.');
      const hl = raw.view.headLook;
      if (hl.yaw !== undefined) {
        if (!isFiniteNum(hl.yaw)) return fail('Invalid view.headLook.yaw.');
        out.view.headLook.yaw = Math.max(-1.83, Math.min(1.83, hl.yaw));
      }
      if (hl.pitch !== undefined) {
        if (!isFiniteNum(hl.pitch)) return fail('Invalid view.headLook.pitch.');
        out.view.headLook.pitch = Math.max(-0.61, Math.min(0.61, hl.pitch));
      }
      if (hl.targetYaw !== undefined) {
        if (!isFiniteNum(hl.targetYaw)) return fail('Invalid view.headLook.targetYaw.');
        out.view.headLook.targetYaw = Math.max(-1.83, Math.min(1.83, hl.targetYaw));
      } else {
        out.view.headLook.targetYaw = out.view.headLook.yaw;
      }
      if (hl.targetPitch !== undefined) {
        if (!isFiniteNum(hl.targetPitch)) return fail('Invalid view.headLook.targetPitch.');
        out.view.headLook.targetPitch = Math.max(-0.61, Math.min(0.61, hl.targetPitch));
      } else {
        out.view.headLook.targetPitch = out.view.headLook.pitch;
      }
      if (hl.gyroEnabled !== undefined) {
        if (typeof hl.gyroEnabled !== 'boolean') return fail('Invalid view.headLook.gyroEnabled.');
        out.view.headLook.gyroEnabled = hl.gyroEnabled;
      }
    }

    if (raw.view.controlMode !== undefined) {
      if (!VALID_CONTROL_MODES.has(raw.view.controlMode as ControlMode)) {
        return fail(`Invalid view.controlMode: ${String(raw.view.controlMode)}`);
      }
      out.view.controlMode = raw.view.controlMode as ControlMode;
      mark('view.controlMode', true);
    }
    if (raw.view.qualityMode !== undefined) {
      if (!VALID_QUALITY_MODES.has(raw.view.qualityMode as 'fun' | 'realistic')) {
        return fail(`Invalid view.qualityMode: ${String(raw.view.qualityMode)}`);
      }
      out.view.qualityMode = raw.view.qualityMode as 'fun' | 'realistic';
      mark('view.qualityMode', true);
    }
    if (raw.view.showHUD !== undefined) {
      if (typeof raw.view.showHUD !== 'boolean') return fail('Invalid view.showHUD.');
      out.view.showHUD = raw.view.showHUD;
    }
    if (raw.view.photoMode !== undefined) {
      if (typeof raw.view.photoMode !== 'boolean') return fail('Invalid view.photoMode.');
      out.view.photoMode = raw.view.photoMode;
    }
    if (raw.view.wiperOn !== undefined) {
      if (typeof raw.view.wiperOn !== 'boolean') return fail('Invalid view.wiperOn.');
      out.view.wiperOn = raw.view.wiperOn;
    }
    if (raw.view.steerSensitivity !== undefined) {
      if (!isFiniteNum(raw.view.steerSensitivity)) return fail('Invalid view.steerSensitivity.');
      out.view.steerSensitivity = Math.max(0.7, Math.min(1.35, raw.view.steerSensitivity));
    }
  } else {
    mark('view', false);
  }

  return {
    ok: true,
    state: out,
    applied,
    defaulted,
    explicitFields: {
      carY: explicitCarY,
      carVel: explicitCarVel,
      lightFogDensity: explicitFog,
      lightVisibility: explicitVis,
      weatherTempC: explicitTemp,
      weatherWetness: explicitWetness,
      weatherSnowCover: explicitSnowCover,
      weatherWindMps: explicitWind,
    },
  };
}

export interface GameStateDiffEntry {
  path: string;
  a: unknown;
  b: unknown;
}

export interface GameStateDiffOptions {
  pos?: number;
  angle?: number;
  ignore?: string[];
}

export interface GameStateDiffResult {
  same: boolean;
  diffs: GameStateDiffEntry[];
  summary: string;
}

const POSITION_DIFF_PATHS = new Set<string>([
  'car.x',
  'car.y',
  'car.z',
  'people.arthur.guidedTour.traveledMeters',
  'people.arthur.guidedTour.lastCircuitDist',
]);

const ANGLE_DIFF_PATHS = new Set<string>([
  'car.yaw',
  'car.pitch',
  'car.roll',
  'car.steerAngle',
  'view.headLook.yaw',
  'view.headLook.pitch',
  'view.headLook.targetYaw',
  'view.headLook.targetPitch',
]);

function isPositionDiffPath(path: string): boolean {
  return (
    POSITION_DIFF_PATHS.has(path) ||
    path.endsWith('.x') ||
    path.endsWith('.y') ||
    path.endsWith('.z')
  );
}

function isAngleDiffPath(path: string): boolean {
  return ANGLE_DIFF_PATHS.has(path) || path.endsWith('.yaw');
}

function isPathIgnored(path: string, ignoreList: readonly string[]): boolean {
  if (!path || ignoreList.length === 0) return false;
  for (let i = 0; i < ignoreList.length; i++) {
    const pattern = ignoreList[i];
    if (!pattern) continue;
    if (path === pattern || path.startsWith(`${pattern}.`) || path.startsWith(`${pattern}[`)) {
      return true;
    }
  }
  return false;
}

function formatDiffSummary(diffs: readonly GameStateDiffEntry[]): string {
  if (diffs.length === 0) return '0 diffs';
  const listed = diffs
    .slice(0, 6)
    .map((d) => d.path || 'root')
    .join(', ');
  return `${diffs.length} diff${diffs.length === 1 ? '' : 's'}: ${listed}${diffs.length > 6 ? ', ...' : ''}`;
}

/**
 * Compares two GameState-shaped records and returns every differing leaf path.
 * Refuses/reports schemaVersion mismatches cleanly without throwing.
 */
export function diffGameStates(
  a: unknown,
  b: unknown,
  opts?: GameStateDiffOptions
): GameStateDiffResult {
  const posTol = isFiniteNum(opts?.pos) && opts.pos >= 0 ? opts.pos : 0.01;
  const angleTol = isFiniteNum(opts?.angle) && opts.angle >= 0 ? opts.angle : 0.01;
  const ignoreList = Array.isArray(opts?.ignore)
    ? opts.ignore.filter((v): v is string => typeof v === 'string' && v.length > 0)
    : [];

  if (!isPlainObject(a) || !isPlainObject(b)) {
    const same = Object.is(a, b);
    const diffs = same ? [] : [{ path: 'root', a, b }];
    return { same, diffs, summary: formatDiffSummary(diffs) };
  }

  if (a.schemaVersion !== b.schemaVersion && !isPathIgnored('schemaVersion', ignoreList)) {
    const diffs: GameStateDiffEntry[] = [
      { path: 'schemaVersion', a: a.schemaVersion, b: b.schemaVersion },
    ];
    return { same: false, diffs, summary: formatDiffSummary(diffs) };
  }

  const diffs: GameStateDiffEntry[] = [];
  const visited = new WeakSet<object>();

  const walk = (path: string, va: unknown, vb: unknown) => {
    if (isPathIgnored(path, ignoreList)) return;
    if (Object.is(va, vb)) return;

    if (typeof va === 'number' && typeof vb === 'number') {
      if (!Number.isFinite(va) || !Number.isFinite(vb)) {
        if (!Number.isNaN(va) || !Number.isNaN(vb)) {
          diffs.push({ path, a: va, b: vb });
        }
        return;
      }
      if (isAngleDiffPath(path)) {
        const delta = Math.abs(Math.atan2(Math.sin(va - vb), Math.cos(va - vb)));
        if (delta > angleTol) {
          diffs.push({ path, a: va, b: vb });
        }
        return;
      }
      if (isPositionDiffPath(path)) {
        if (Math.abs(va - vb) > posTol) {
          diffs.push({ path, a: va, b: vb });
        }
        return;
      }
      if (Math.abs(va - vb) > 1e-6) {
        diffs.push({ path, a: va, b: vb });
      }
      return;
    }

    if (Array.isArray(va) && Array.isArray(vb)) {
      if (visited.has(va) || visited.has(vb)) return;
      visited.add(va);
      visited.add(vb);
      const maxLen = Math.max(va.length, vb.length);
      for (let i = 0; i < maxLen; i++) {
        const itemPath = `${path}[${i}]`;
        if (i >= va.length) {
          if (!isPathIgnored(itemPath, ignoreList)) diffs.push({ path: itemPath, a: undefined, b: vb[i] });
        } else if (i >= vb.length) {
          if (!isPathIgnored(itemPath, ignoreList)) diffs.push({ path: itemPath, a: va[i], b: undefined });
        } else {
          walk(itemPath, va[i], vb[i]);
        }
      }
      return;
    }

    if (isPlainObject(va) && isPlainObject(vb)) {
      if (visited.has(va) || visited.has(vb)) return;
      visited.add(va);
      visited.add(vb);
      const seenKeys = new Set<string>();
      const keysA = Object.keys(va);
      const keysB = Object.keys(vb);
      for (const k of keysA) {
        seenKeys.add(k);
        const nextPath = path ? `${path}.${k}` : k;
        if (Object.prototype.hasOwnProperty.call(vb, k)) {
          walk(nextPath, va[k], vb[k]);
        } else if (!isPathIgnored(nextPath, ignoreList)) {
          diffs.push({ path: nextPath, a: va[k], b: undefined });
        }
      }
      for (const k of keysB) {
        if (seenKeys.has(k)) continue;
        const nextPath = path ? `${path}.${k}` : k;
        if (!isPathIgnored(nextPath, ignoreList)) {
          diffs.push({ path: nextPath, a: undefined, b: vb[k] });
        }
      }
      return;
    }

    diffs.push({ path, a: va, b: vb });
  };

  walk('', a, b);
  return {
    same: diffs.length === 0,
    diffs,
    summary: formatDiffSummary(diffs),
  };
}

