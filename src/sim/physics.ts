// C-092: no storage here. The caller passes the saved records in and persists lap results itself (the viewport
// saves when lapCount rises), so physics runs the same in Node, on a server or in a replay.
import type { StoredTrialRecords } from './errands';
import {
  CIRCUIT_CHECKPOINTS,
  OAMARU_LANDMARKS,
  RADIATOR_STANDPIPE,
  WORLD_EDGE,
  getActiveWorldColliders,
  getTerrainSample,
} from './terrain';
import { aabbFootprint, carPenetration } from './carFootprint';
import { reachOf, VEHICLE_SPECS, type VehicleId, type VehicleSpec } from './vehicles/vehicleSpecs';
import type { CarMover, StaticHit } from './contacts/contactWorld';
import { getStaticPropCollidersNear, setPropDay, type PropCollider } from './propColliders';
import { solveTyres } from './tyres';
import { isHarbourWaterAt, startHarbourPlunge, stepHarbourPlunge } from './harbourPlunge';
import {
  ControlMode,
  EnvironmentState,
  GearSelection,
  SurfaceType,
  TrialMode,
  VehicleControls,
  VehicleState,
} from './types';

/**
 * The road under any vehicle: grip and rolling drag by surface and weather, and how a locked or spinning tyre behaves (U-004).
 * What belongs to one vehicle (weight, wheelbase, ratios, brakes) is its row in vehicles/vehicleSpecs.ts.
 */
export const ROAD = {
  gravity: 9.81,
  rearLockThresholdRatio: 0.88,
  lockedSlideMuScale: 0.82,
  lockedLateralBudgetRatio: 0.24,
  slipOnsetDemandRatio: 0.88,
  lowSpeedKinematicBlendMps: 2.0,
  surfaces: {
    macadam: { muDry: 0.84, wetDrop: 0.19, snowDrop: 0.38, rollRes: 0.020, wetRollAdd: 0.14, snowRollAdd: 0.25 },
    cobbles: { muDry: 0.74, wetDrop: 0.37, snowDrop: 0.46, rollRes: 0.025, wetRollAdd: 0.12, snowRollAdd: 0.24 },
    gravel: { muDry: 0.60, wetDrop: 0.20, snowDrop: 0.36, rollRes: 0.036, wetRollAdd: 0.20, snowRollAdd: 0.28 },
    wharf: { muDry: 0.76, wetDrop: 0.26, snowDrop: 0.40, rollRes: 0.018, wetRollAdd: 0.10, snowRollAdd: 0.22 },
    grass: { muDry: 0.50, wetDrop: 0.28, snowDrop: 0.35, rollRes: 0.055, wetRollAdd: 0.25, snowRollAdd: 0.35 },
    mud: { muDry: 0.34, wetDrop: 0.29, snowDrop: 0.36, rollRes: 0.088, wetRollAdd: 0.38, snowRollAdd: 0.36 },
    water: { muDry: 0.15, wetDrop: 0.0, snowDrop: 0.0, rollRes: 0.45, wetRollAdd: 0.0, snowRollAdd: 0.0 },
  } as Record<
    SurfaceType,
    { muDry: number; wetDrop: number; snowDrop: number; rollRes: number; wetRollAdd: number; snowRollAdd: number }
  >,
} as const;

const GRAVITY = ROAD.gravity;

/** Sideways speed of a tyre over the road (m/s) from which a slide is seen and heard, and over what range it grows to full. */
const SLIDE_SHOWN = { fromMps: 0.35, rangeMps: 1.2 };

/** What the driving model works out once from a vehicle's row. */
function rigOf({ chassis: c, footprint }: VehicleSpec) {
  const half = c.wheelbase * 0.5;
  return {
    /** The car as its tyres feel it (tyres.ts). */
    axles: {
      massKg: c.massKg,
      yawInertia: c.massKg * half * half * c.yawInertiaFactor,
      frontArm: c.wheelbase * c.rearWeightShare,
      rearArm: c.wheelbase * c.frontWeightShare,
      maxCurvature: Math.tan(c.maxSteerRad) / c.wheelbase,
      spinDamping: c.skidYawDamping,
    },
    /** Front left, front right, rear left, rear right. */
    wheels: [[c.halfTrack, half], [-c.halfTrack, half], [c.halfTrack, -half], [-c.halfTrack, -half]] as const,
    reach: reachOf(footprint),
  };
}
const RIGS = Object.fromEntries(Object.entries(VEHICLE_SPECS).map(([id, spec]) => [id, rigOf(spec)])) as Record<VehicleId, ReturnType<typeof rigOf>>;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** A solid hit cancels the inward speed, keeps only a slight rebound on hard impacts, and settles cleanly when pressed gently. */
function scrubSolidHit(
  state: VehicleState,
  vn: number,
  nx: number,
  nz: number,
  opts: { threshold: number; divisor: number; floor: number; bounce: number; keep: number; yawDamp: number }
): void {
  if (vn >= 0) return;
  const inbound = -vn;
  if (inbound > opts.threshold) {
    state.impactStrength = Math.max(state.impactStrength, clamp(inbound / opts.divisor, opts.floor, 1));
  }
  // Zero bounce below gentle contact speed so holding throttle into a wall/tree guard never chatters
  const bounceCoeff = inbound < 0.55 ? 1.0 : opts.bounce;
  state.vx -= bounceCoeff * vn * nx;
  state.vz -= bounceCoeff * vn * nz;
  if (inbound > 1.65) {
    state.vx *= opts.keep;
    state.vz *= opts.keep;
    state.yawRate *= opts.yawDamp;
  } else if (inbound < 0.55) {
    state.yawRate *= 0.65;
  }
}

function approach(current: number, target: number, rate: number, dt: number): number {
  const diff = target - current;
  const step = rate * dt;
  if (Math.abs(diff) <= step) return target;
  return current + Math.sign(diff) * step;
}

export function getWeatherGripMultiplier(
  surface: SurfaceType,
  env: EnvironmentState
): { gripMult: number; rollMult: number } {
  const isColdNight =
    env.temperatureC <= 2.5 || env.timeHour >= env.sunsetHour + 1.5 || env.timeHour <= env.sunriseHour;
  const frostDewFactor = env.temperatureC <= 1.5 ? 0.88 : isColdNight ? 0.94 : 1.0;

  let baseMoodMult = 1.0;
  if (env.weather === 'cloudy') baseMoodMult = 0.97;
  else if (env.weather === 'windy') baseMoodMult = 0.99;

  const cfg = ROAD.surfaces[surface] ?? ROAD.surfaces.macadam;
  const wet = clamp(env.wetness, 0, 1);
  const snow = clamp(env.snowCover, 0, 1);

  const wetFactor = 1.0 - cfg.wetDrop * wet;
  const snowFactor = 1.0 - cfg.snowDrop * snow;

  const gripMult = Math.max(0.36, baseMoodMult * wetFactor * snowFactor * frostDewFactor);
  const rollMult = 1.0 + cfg.wetRollAdd * wet + cfg.snowRollAdd * snow;

  return { gripMult, rollMult };
}

function engineTorqueNm(torqueNm: number, rpm: number, throttle: number, sparkAdvance: number): {
  torque: number;
  knocking: boolean;
} {
  if (rpm < 150) return { torque: 0, knocking: false };

  const normRpm = clamp((rpm - 350) / 1450, 0, 1);
  const basePeak = torqueNm * (0.68 + 0.56 * Math.sin(normRpm * Math.PI * 0.88)) * (1 - 0.32 * normRpm * normRpm);

  const optimalSpark = clamp((rpm - 450) / 1100, 0.12, 0.92);
  const sparkDiff = sparkAdvance - optimalSpark;

  let sparkEfficiency = 1.0 - Math.min(0.45, Math.abs(sparkDiff) * 0.55);
  let knocking = false;
  if (sparkDiff > 0.34 && throttle > 0.35 && rpm < 1100) {
    knocking = true;
    sparkEfficiency *= 0.72;
  }

  const effectiveThrottle = 0.08 + 0.92 * throttle;
  return {
    torque: basePeak * effectiveThrottle * sparkEfficiency,
    knocking,
  };
}

export function createInitialVehicleState(
  records: Pick<StoredTrialRecords, 'bestLapSec'> = { bestLapSec: null },
  vehicle: VehicleId = 'model-t'
): VehicleState {
  const startX = -56;
  const startZ = 0;
  const startTerrain = getTerrainSample(startX, startZ);

  return {
    vehicle,
    x: startX,
    y: startTerrain.height,
    z: startZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI / 2,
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
    staticContactSeq: 0,
    staticContactLabel: '',
    staticContactSpeedLostMps: 0,
    mudAccumulation: 0,
    gear: 'N',
    clutchEngagement: 0,
    handThrottle: 0.14,
    sparkAdvance: 0.38,
    handbrakePos: 0.5,
    steerAngle: 0,
    currentSurface: startTerrain.surface,
    effectiveGrip: ROAD.surfaces[startTerrain.surface].muDry,
    rearLockup: false,
    skidIntensity: 0,
    slideIntensity: 0,
    slopePercent: 0,
    nearestLandmark: OAMARU_LANDMARKS[1],
    focusLandmark: null,
    distanceDrivenMiles: 0,
    lapCount: 1,
    nextSector: 1,
    currentLapSec: 0,
    lastLapSec: null,
    bestLapSec: records.bestLapSec,
    courtesyScore: 100,
    racePosition: 1,
    raceTotalEntrants: 3,
    plunge: null,
    wheels: [
      { compression: 0.45, slipRatio: 0, grounded: true, surface: 'macadam', steerAngle: 0, spinAngle: 0 },
      { compression: 0.45, slipRatio: 0, grounded: true, surface: 'macadam', steerAngle: 0, spinAngle: 0 },
      { compression: 0.45, slipRatio: 0, grounded: true, surface: 'macadam', steerAngle: 0, spinAngle: 0 },
      { compression: 0.45, slipRatio: 0, grounded: true, surface: 'macadam', steerAngle: 0, spinAngle: 0 },
    ],
  };
}

/**
 * The date was moved with the car standing where a post now stands: the car is put on the nearest free ground, at rest. Left to
 * the crash rules it could be pressed between the post and a shopfront.
 */
function moveClearOf(posts: readonly PropCollider[], state: VehicleState, trialMode: TrialMode): void {
  const meets = (x: number, z: number, p: PropCollider) => carPenetration({ x, z, yaw: state.yaw, vehicle: state.vehicle }, { kind: 'circle', x: p.x, z: p.z, r: p.radius }).depth > 0;
  if (!posts.some((p) => meets(state.x, state.z, p))) return;
  const walls = getActiveWorldColliders(trialMode);
  const free = (x: number, z: number) =>
    !getStaticPropCollidersNear(x, z, 3).some((p) => meets(x, z, p)) &&
    !walls.some((b) => carPenetration({ x, z, yaw: state.yaw, vehicle: state.vehicle }, aabbFootprint(b.minX, b.maxX, b.minZ, b.maxZ)).depth > 0);
  for (let far = 0.2; far <= 6; far += 0.2) {
    for (let k = 0; k < 16; k++) {
      const x = state.x + Math.cos((k * Math.PI) / 8) * far;
      const z = state.z + Math.sin((k * Math.PI) / 8) * far;
      if (!free(x, z)) continue;
      Object.assign(state, { x, z, vx: 0, vz: 0, yawRate: 0, speedMps: 0, speedMph: 0 });
      return;
    }
  }
}

export function stepVehiclePhysics(
  state: VehicleState,
  controls: VehicleControls,
  mode: ControlMode,
  env: EnvironmentState,
  dt: number,
  trialMode: TrialMode = 'pre-race',
  holdOnGrid = false,
  /** C-098: moves the car and answers walls and posts in place of this file's own code (contacts/contactWorld.ts). */
  mover?: CarMover
): void {
  const planted = setPropDay(env.dayOfYear);
  if (planted.length > 0) moveClearOf(planted, state, trialMode);
  // U-031: once the car has gone over a wharf edge, the harbour owns it until restart (harbourPlunge.ts).
  // Any move that puts the car back on land (reset, applyState, race grid, a jump to a building) ends the plunge.
  if (state.plunge && isHarbourWaterAt(state.x, state.z)) {
    stepHarbourPlunge(state, dt);
    return;
  }
  state.plunge = null;

  const { chassis, drive, brakes, air } = VEHICLE_SPECS[state.vehicle];
  const { massKg, wheelRadius, wheelbase, maxSteerRad } = chassis;
  const rig = RIGS[state.vehicle];

  const sinYaw = Math.sin(state.yaw);
  const cosYaw = Math.cos(state.yaw);
  const fwdX = sinYaw;
  const fwdZ = cosYaw;
  const leftX = cosYaw;
  const leftZ = -sinYaw;

  const startYaw = state.yaw;
  const forwardVel = state.vx * fwdX + state.vz * fwdZ;
  const lateralVel = state.vx * leftX + state.vz * leftZ;
  state.forwardSpeedMps = forwardVel;
  state.speedMps = Math.hypot(state.vx, state.vz);
  state.speedMph = state.speedMps * 2.23694;

  // 1. Ignition & Hand-cranking sequence
  state.impactStrength = Math.max(0, state.impactStrength - dt * 1.55);

  if (!state.ignitionOn) {
    state.engineRunning = false;
    state.crankingProgress = 0;
    state.crankKickbackWarning = false;
  } else if (!state.engineRunning && state.crankingProgress > 0) {
    const coldRate = env.temperatureC < 4 || env.timeHour >= 20 || env.timeHour <= 6 ? 1.05 : 1.35;
    state.crankingProgress += dt * coldRate;
    if (state.crankingProgress >= 1) {
      state.crankingProgress = 0;
      state.crankKickbackWarning = false;
      state.engineRunning = true;
      state.rpm = 540;
      state.stallWarning = false;
    }
  }

  // 2. Transmission & Throttle inputs
  let activeThrottle = controls.handThrottle;
  let activeSpark = controls.sparkAdvance;
  let desiredGear: GearSelection = 'N';
  let serviceBrake = 0;
  let parkBrake = 0;

  if (mode === 'standard') {
    if (controls.brakePedal) {
      serviceBrake = 1.0;
      desiredGear = 'N';
      activeThrottle = 0.1;
      state.handbrakePos = 0.5;
    } else if (controls.throttleInput > 0.05) {
      activeThrottle = Math.max(0.18, controls.throttleInput);
      activeSpark = clamp(0.25 + (state.rpm - 450) / 1400, 0.25, 0.92);
      desiredGear = state.speedMph < 11.5 ? 'LOW' : 'HIGH';
      state.handbrakePos = 0;
    } else if (controls.brakeInput > 0.05) {
      if (forwardVel > 0.8) {
        serviceBrake = controls.brakeInput;
        desiredGear = 'N';
        activeThrottle = 0.1;
      } else {
        desiredGear = 'REV';
        activeThrottle = Math.max(0.22, controls.brakeInput * 0.72);
        state.handbrakePos = 0.5;
      }
    } else {
      activeThrottle = 0.12;
      desiredGear = 'N';
      state.handbrakePos = 0.5;
    }

    if (!controls.brakePedal && controls.reverseInput) {
      desiredGear = 'REV';
      activeThrottle = Math.max(activeThrottle, 0.35);
    }

    if (controls.handbrakePos > 0.65) {
      parkBrake = 1.0;
      desiredGear = 'N';
      state.handbrakePos = 1.0;
    }
  } else {
    activeThrottle = controls.handThrottle;
    activeSpark = controls.sparkAdvance;
    state.handbrakePos = controls.handbrakePos;

    if (controls.brakePedal) serviceBrake = 1.0;
    if (controls.handbrakePos > 0.75) parkBrake = (controls.handbrakePos - 0.75) * 4;

    if (controls.reversePedal) desiredGear = 'REV';
    else if (controls.lowPedal) desiredGear = 'LOW';
    else if (controls.handbrakePos < 0.25) desiredGear = 'HIGH';
    else desiredGear = 'N';
  }

  const prevThrottle = state.handThrottle;
  if (state.engineRunning && prevThrottle >= 0.56 && activeThrottle < 0.25 && state.rpm > 1220) {
    state.backfireTrigger += 1;
  }

  state.handThrottle = activeThrottle;
  state.sparkAdvance = activeSpark;
  state.gear = desiredGear;

  const targetClutch = desiredGear === 'N' ? 0 : 1;
  state.clutchEngagement = approach(state.clutchEngagement, targetClutch, 5.5, dt);

  // 3. Engine RPM, Thermosyphon Cooling & Drive Force
  const gearRatio = desiredGear === 'N' ? 0 : drive.gears[desiredGear] * drive.diffRatio;

  const wheelAngVel = forwardVel / wheelRadius;
  let driveForce = 0;

  if (state.engineRunning) {
    const targetIdleRpm = 420 + activeThrottle * 1450;
    const { torque, knocking } = engineTorqueNm(drive.torqueNm, state.rpm, activeThrottle, activeSpark);
    state.knocking = knocking;

    const overheatDerate = state.isOverheating ? 0.82 : 1.0;

    if (desiredGear === 'N' || state.clutchEngagement < 0.15) {
      state.rpm = approach(state.rpm, targetIdleRpm, 1800, dt);
    } else {
      const coupledRpm = (wheelAngVel * gearRatio * 60) / (2 * Math.PI);
      const slipRpm = Math.max(320, coupledRpm);
      const blendedRpm = targetIdleRpm * (1 - 0.72 * state.clutchEngagement) + slipRpm * (0.72 * state.clutchEngagement);
      state.rpm = approach(state.rpm, clamp(blendedRpm, 180, 2100), 1400, dt);

      const clutchSlipFactor = clamp(1.0 + (targetIdleRpm - coupledRpm) * 0.0004, 0.35, 1.35);
      const wheelTorque =
        torque * overheatDerate * gearRatio * 0.86 * state.clutchEngagement * clutchSlipFactor;
      driveForce = wheelTorque / wheelRadius;
    }

    if (desiredGear === 'HIGH' && state.speedMph < 3.5 && activeThrottle < 0.25 && state.clutchEngagement > 0.8) {
      state.rpm -= 380 * dt;
      state.stallWarning = state.rpm < 340;
      if (state.rpm < 220) {
        state.engineRunning = false;
        state.rpm = 0;
        state.stallWarning = true;
      }
    } else {
      state.stallWarning = state.rpm > 0 && state.rpm < 320;
    }

    const atStandpipe =
      Math.hypot(state.x - RADIATOR_STANDPIPE.interactionX, state.z - RADIATOR_STANDPIPE.interactionZ) <
        RADIATOR_STANDPIPE.radius && state.speedMph < 3.5;

    // Thermosyphon cooling: lugging in HIGH uphill or holding heavy throttle heats coolant
    const climbLoad = Math.max(0, state.slopePercent) * 0.85;
    const luggingHeat = desiredGear === 'HIGH' && state.speedMph < 13 && activeThrottle > 0.4 ? 11.5 : 0;
    const rpmLoad = (state.rpm / 2000) * 14 + activeThrottle * 9;
    const airflowCool = state.speedMps * 1.1 + (desiredGear === 'LOW' ? 2.5 : 0) + (env.weather === 'rainy' ? 3.5 : 0);
    const targetTemp = atStandpipe
      ? Math.max(env.temperatureC + 18, 56)
      : clamp(env.temperatureC + 64 + rpmLoad + climbLoad + luggingHeat - airflowCool, 58, 108);
    const coolRate = atStandpipe ? 16.0 : targetTemp > state.engineTempC ? 1.45 : 0.85;
    state.engineTempC = approach(state.engineTempC, targetTemp, coolRate, dt);
    state.isOverheating = state.engineTempC >= 100.5;
  } else {
    state.rpm = approach(state.rpm, 0, 1400, dt);
    state.knocking = false;
    state.stallWarning = false;
    const atStandpipe =
      Math.hypot(state.x - RADIATOR_STANDPIPE.interactionX, state.z - RADIATOR_STANDPIPE.interactionZ) <
        RADIATOR_STANDPIPE.radius && state.speedMph < 3.5;
    const offTargetTemp = atStandpipe ? Math.max(env.temperatureC + 12, 42) : Math.max(env.temperatureC + 10, 24);
    state.engineTempC = approach(state.engineTempC, offTargetTemp, atStandpipe ? 16.0 : 0.55, dt);
    state.isOverheating = state.engineTempC >= 100.5;
  }

  // 4. Sample Terrain at Center & 4 Wheel Corners with Seasonal Weather & Temperature Traction
  const centerSample = getTerrainSample(state.x, state.z);
  state.currentSurface = centerSample.surface;

  let avgTerrainH = 0;
  let muFrontSum = 0;
  let muRearSum = 0;
  let avgRollRes = 0;
  let avgRutPull = 0;
  const cornerHeights: [number, number, number, number] = [0, 0, 0, 0];

  for (let i = 0; i < 4; i++) {
    const [lx, lz] = rig.wheels[i];
    const wx = state.x + lx * leftX + lz * fwdX;
    const wz = state.z + lx * leftZ + lz * fwdZ;
    const sample = getTerrainSample(wx, wz);
    // U-031: a wheel hanging over the harbour is in the air, not in water: the car's weight rides on the frame over
    // the lip, so that corner takes the surface under the car, not the water's 0.45 rolling drag, which used to halt a
    // slow car with its front wheels over the edge (an invisible wall by another name).
    const contactSurface = centerSample.surface !== 'water' && sample.surface === 'water' ? centerSample.surface : sample.surface;
    const surfCfg = ROAD.surfaces[contactSurface] ?? ROAD.surfaces.macadam;
    const { gripMult, rollMult } = getWeatherGripMultiplier(contactSurface, env);

    // Prevent a wheel overhanging the harbour cliff or steep drop-off from dragging the chassis underground
    const clampedSampleHeight =
      centerSample.surface !== 'water' && (sample.surface === 'water' || sample.height < centerSample.height - 0.34)
        ? Math.max(sample.height, centerSample.height - 0.34)
        : sample.height;

    const wheelWave =
      Math.sin(state.wheels[i].spinAngle * 2.2 + i * 1.4) *
      sample.bumpAmplitude *
      clamp(state.speedMps / 4, 0, 1);
    const h = clampedSampleHeight + wheelWave;

    cornerHeights[i] = h;
    avgTerrainH += h;
    const cornerMu = surfCfg.muDry * gripMult;
    if (i < 2) muFrontSum += cornerMu;
    else muRearSum += cornerMu;
    avgRollRes += surfCfg.rollRes * rollMult;
    avgRutPull += sample.rutPull * (1.0 + env.wetness * 0.35 + env.snowCover * 0.28);

    const compression = clamp(0.45 + (h - state.y) * 2.4, 0.08, 0.92);
    state.wheels[i].compression = compression;
    state.wheels[i].surface = sample.surface;
    state.wheels[i].grounded = state.y - h < 0.35;
  }

  avgTerrainH *= 0.25;
  const muFront = muFrontSum * 0.5;
  const muRear = muRearSum * 0.5;
  const avgGrip = 0.5 * (muFront + muRear);
  avgRollRes *= 0.25;
  avgRutPull *= 0.25;

  state.effectiveGrip = avgGrip;

  const slopeCos = centerSample.normalX * fwdX + centerSample.normalZ * fwdZ;
  const gravitySlopeForce = massKg * GRAVITY * slopeCos;
  state.slopePercent = Math.round(-slopeCos * 100);

  // 5. Steering Dynamics
  const targetSteer = -controls.steer * maxSteerRad + avgRutPull * clamp(state.speedMps / 6, 0, 0.45);
  state.steerAngle = approach(state.steerAngle, clamp(targetSteer, -maxSteerRad, maxSteerRad), 2.8, dt);

  state.wheels[0].steerAngle = state.steerAngle;
  state.wheels[1].steerAngle = state.steerAngle * 0.94;

  // 6. Per-Axle Load Transfer, Friction Circle & Rear-Only Model T Brake Lockup
  const totalWeight = massKg * GRAVITY;
  const airDensity = clamp(1.293 - env.temperatureC * 0.004, 1.18, 1.32);
  const aeroDrag = -0.5 * airDensity * air.frontalAreaM2 * air.dragCoeff * forwardVel * Math.abs(forwardVel);
  const rollingDrag = Math.abs(forwardVel) > 0.03 ? -Math.sign(forwardVel) * totalWeight * avgRollRes : 0;

  // Sea wind force blowing inland (-X), stronger during 'windy' & 'rainy'
  const activeWind = env.windMps > 2.5 ? env.windMps : 0;
  const windX = -activeWind * 14.5;
  const windZ = Math.sin(state.x * 0.05 + state.z * 0.04) * activeWind * 3.5;
  const windFwd = windX * fwdX + windZ * fwdZ;
  const windLat = windX * leftX + windZ * leftZ;

  // Estimate longitudinal weight transfer from requested rear drive/brake before clamping
  const brakeDemandMag =
    serviceBrake * brakes.serviceMaxN + parkBrake * brakes.parkMaxN;
  const brakeDemandSigned = Math.abs(forwardVel) > 0.08 ? -Math.sign(forwardVel) * brakeDemandMag : 0;
  const estLongForce = driveForce + brakeDemandSigned + aeroDrag + rollingDrag + gravitySlopeForce;
  const estAx = clamp(estLongForce / massKg, -8.5, 5.5);
  const transferRatio = clamp((estAx / GRAVITY) * (chassis.cgHeightM / wheelbase), -0.24, 0.24);
  const fzFront = totalWeight * clamp(chassis.frontWeightShare - transferRatio, 0.24, 0.72);
  const fzRear = totalWeight * clamp(chassis.rearWeightShare + transferRatio, 0.28, 0.76);

  const rearPeakForce = muRear * fzRear;
  const brakeOverLimit = brakeDemandMag > rearPeakForce * ROAD.rearLockThresholdRatio;
  const rearLocked = !holdOnGrid && Math.abs(forwardVel) > 0.55 && brakeOverLimit && brakeDemandMag > 200;
  state.rearLockup = rearLocked;

  let fxRear = 0;
  if (Math.abs(forwardVel) > 0.08 && brakeDemandMag > 1) {
    const clampedBrakeMag = rearLocked
      ? rearPeakForce * ROAD.lockedSlideMuScale
      : Math.min(brakeDemandMag, rearPeakForce);
    fxRear = -Math.sign(forwardVel) * clampedBrakeMag;
  } else {
    fxRear = clamp(driveForce, -rearPeakForce, rearPeakForce);
  }

  const netLongitudinal = fxRear + aeroDrag + rollingDrag + gravitySlopeForce + windFwd;
  let newForwardVel = forwardVel + (netLongitudinal / massKg) * dt;

  if ((parkBrake > 0.4 || serviceBrake > 0.4) && Math.abs(newForwardVel) < 0.25 && Math.abs(gravitySlopeForce) < 650) {
    newForwardVel = 0;
  }
  if (desiredGear === 'N' && Math.abs(newForwardVel) < 0.08 && Math.abs(gravitySlopeForce) < 180) {
    newForwardVel = 0;
  }

  // 7. Steering and tyres (tyres.ts, C-014/C-015): the car goes where its wheels point as far as grip x load allows, on any road
  const corneringStiffness = chassis.corneringStiffnessBase * avgGrip;
  const speedSteerScale = clamp(1 - Math.abs(newForwardVel) * 0.014, 0.48, 1.0);
  const steerCurvature = (Math.tan(state.steerAngle) * speedSteerScale) / wheelbase;
  const desiredYawRate = newForwardVel * steerCurvature;

  let newLateralVel = 0;
  let frontSlip = 0;
  let rearSlip = 0;
  let slideShown = 0;

  if (holdOnGrid) {
    state.yawRate = 0;
  } else {
    const tyres = solveTyres(
      rig.axles,
      {
        u: newForwardVel,
        v: lateralVel,
        yawRate: state.yawRate,
        wantedV: lateralVel + (-lateralVel * corneringStiffness + windLat / massKg) * dt,
        wantedYawRate: approach(state.yawRate, desiredYawRate, 8.5, dt),
        steerCurvature,
        sideForce: windLat,
        frontMax: muFront * fzFront,
        rearMax: rearPeakForce,
        rearLong: fxRear,
        lockedRear: rearLocked
          ? {
              drag: rearPeakForce * ROAD.lockedSlideMuScale,
              sideHold: rearPeakForce * ROAD.lockedLateralBudgetRatio,
            }
          : null,
      },
      dt
    );
    newForwardVel = tyres.u;
    newLateralVel = tyres.v;
    state.yawRate = tyres.yawRate;
    state.yaw += state.yawRate * dt;

    // What the wheels show and sound like: how fast the tyres slide across the road, not how hard they are working, so a
    // quick turn of the wheel within the grip stays silent. Nothing at walking pace.
    const speedBlend = clamp(
      (Math.hypot(newForwardVel, newLateralVel) - ROAD.lowSpeedKinematicBlendMps) / 2.2,
      0,
      1
    );
    const shown = (slideMps: number) => Math.max(0, slideMps - SLIDE_SHOWN.fromMps) / SLIDE_SHOWN.rangeMps;
    const longDemand = Math.abs(fxRear) / Math.max(1, rearPeakForce);
    const throttleWheelspin =
      Math.abs(driveForce) > rearPeakForce * 0.95 ? clamp((Math.abs(driveForce) - rearPeakForce * 0.95) / 800, 0.2, 0.65) : 0;
    frontSlip = clamp(shown(tyres.frontSlide), 0, 1) * speedBlend;
    const lockedSlip = clamp(0.68 + Math.min(0.32, Math.abs(newForwardVel) / 14), 0.65, 1.0);
    const tailSlide = shown(tyres.rearSlide);
    rearSlip =
      (rearLocked
        ? lockedSlip
        : clamp(tailSlide + Math.max(0, (longDemand - ROAD.slipOnsetDemandRatio) / 0.58) + throttleWheelspin, 0, 1)) *
      speedBlend;
    slideShown = Math.max(frontSlip, (rearLocked ? lockedSlip : clamp(tailSlide, 0, 1)) * speedBlend);
  }

  const newSin = Math.sin(state.yaw);
  const newCos = Math.cos(state.yaw);
  if (holdOnGrid) {
    state.vx = 0;
    state.vz = 0;
    state.forwardSpeedMps = 0;
    state.speedMps = 0;
    state.speedMph = 0;
  } else {
    state.vx = newForwardVel * newSin + newLateralVel * newCos;
    state.vz = newForwardVel * newCos - newLateralVel * newSin;
  }

  state.wheels[0].slipRatio = frontSlip;
  state.wheels[1].slipRatio = frontSlip;
  state.wheels[2].slipRatio = rearSlip;
  state.wheels[3].slipRatio = rearSlip;
  state.skidIntensity = clamp(Math.max(frontSlip, rearSlip), 0, 1);
  state.slideIntensity = slideShown;

  const frontSpinFactor = 1 - frontSlip * 0.22;
  const rearSpinFactor = rearLocked ? 0.06 : !rearLocked && Math.abs(driveForce) > rearPeakForce * 0.95 ? 1.38 : 1.0;
  const baseWheelDTheta = (newForwardVel / wheelRadius) * dt;
  state.wheels[0].spinAngle += baseWheelDTheta * frontSpinFactor;
  state.wheels[1].spinAngle += baseWheelDTheta * frontSpinFactor;
  state.wheels[2].spinAngle += baseWheelDTheta * rearSpinFactor;
  state.wheels[3].spinAngle += baseWheelDTheta * rearSpinFactor;

  // 8. Integrate Position & Colliders
  const prevX = state.x;
  const prevZ = state.z;
  let moverHit: StaticHit | null = null;
  if (!holdOnGrid) {
    if (mover) {
      moverHit = mover.moveCar(state, startYaw, dt, trialMode);
    } else {
      state.x += state.vx * dt;
      state.z += state.vz * dt;
    }
  }

  // U-031: no invisible wall at the water. When the car's centre of mass passes a wharf edge it goes over.
  // Until then the wheel-height clamp above keeps an overhanging wheel from dragging the chassis down.
  const nextSample = getTerrainSample(state.x, state.z);
  if (nextSample.surface === 'water') {
    startHarbourPlunge(state, prevX, prevZ);
    stepHarbourPlunge(state, 0);
    return;
  }

  let touchedStaticSolid = false;
  // C-102: one record per frame of the static solid that cost the most speed, for the QA static contact log.
  let staticHitLabel = '';
  let staticHitLost = 0;
  const noteStaticHit = (label: string, speedBefore: number) => {
    const lost = Math.max(0, speedBefore - Math.hypot(state.vx, state.vz));
    if (!staticHitLabel || lost > staticHitLost) {
      staticHitLabel = label;
      staticHitLost = lost;
    }
  };

  const meetStaticSolids = (): void => {
    // World edge: the terrain mesh runs on past these limits, so the edge is a solid stop (scrubbed and logged),
    // not a silent position clamp that left the car pushing at 0 mph with no trace (pm4: z -172 on the grass).
    const edgeX = clamp(state.x, WORLD_EDGE.minX, WORLD_EDGE.maxX);
    const edgeZ = clamp(state.z, WORLD_EDGE.minZ, WORLD_EDGE.maxZ);
    if (edgeX !== state.x || edgeZ !== state.z) {
      const speedBefore = Math.hypot(state.vx, state.vz);
      if (edgeX !== state.x) {
        const nx = edgeX > state.x ? 1 : -1;
        scrubSolidHit(state, state.vx * nx, nx, 0, {
          threshold: 0.85, divisor: 3.1, floor: 0.4, bounce: 1.03, keep: 0.5, yawDamp: 0.42,
        });
      }
      if (edgeZ !== state.z) {
        const nz = edgeZ > state.z ? 1 : -1;
        scrubSolidHit(state, state.vz * nz, 0, nz, {
          threshold: 0.85, divisor: 3.1, floor: 0.4, bounce: 1.03, keep: 0.5, yawDamp: 0.42,
        });
      }
      state.x = edgeX;
      state.z = edgeZ;
      touchedStaticSolid = true;
      noteStaticHit('World edge', speedBefore);
    }

    // C-123: walls, blockades and posts meet the car's full body (carFootprint.ts), corners included.
    const carPose = { x: state.x, z: state.z, yaw: state.yaw, vehicle: state.vehicle };
    const near = rig.reach + 0.1;
    const activeColliders = getActiveWorldColliders(trialMode);
    for (const box of activeColliders) {
      if (state.x < box.minX - near || state.x > box.maxX + near || state.z < box.minZ - near || state.z > box.maxZ + near) continue;
      carPose.x = state.x;
      carPose.z = state.z;
      const pen = carPenetration(carPose, aabbFootprint(box.minX, box.maxX, box.minZ, box.maxZ));
      if (pen.depth > 0) {
        touchedStaticSolid = true;
        const clampedPen = Math.min(pen.depth, 1.5);
        state.x += pen.nx * clampedPen;
        state.z += pen.nz * clampedPen;
        const vn = state.vx * pen.nx + state.vz * pen.nz;
        const speedBefore = Math.hypot(state.vx, state.vz);
        scrubSolidHit(state, vn, pen.nx, pen.nz, {
          threshold: 0.85,
          divisor: 3.1,
          floor: 0.4,
          bounce: 1.03,
          keep: 0.5,
          yawDamp: 0.42,
        });
        noteStaticHit(box.label ?? 'World collider', speedBefore);
      }
    }

    const resolveCircularProp = (px: number, pz: number, pr: number, bounceVal: number, label: string) => {
      carPose.x = state.x;
      carPose.z = state.z;
      if (Math.abs(px - state.x) > pr + near || Math.abs(pz - state.z) > pr + near) return;
      const pen = carPenetration(carPose, { kind: 'circle', x: px, z: pz, r: pr });
      if (pen.depth > 0) {
        touchedStaticSolid = true;
        const clampedPen = Math.min(pen.depth, 1.2);
        state.x += pen.nx * clampedPen;
        state.z += pen.nz * clampedPen;
        const vn = state.vx * pen.nx + state.vz * pen.nz;
        const speedBefore = Math.hypot(state.vx, state.vz);
        scrubSolidHit(state, vn, pen.nx, pen.nz, {
          threshold: 0.8,
          divisor: 3.3,
          floor: 0.34,
          bounce: bounceVal,
          keep: 0.65,
          yawDamp: 0.65,
        });
        noteStaticHit(label, speedBefore);
      }
    };

    // Solid collision against road obstructions, tree guards, telegraph poles and every post in the built world (propColliders.ts)
    const props = getStaticPropCollidersNear(state.x, state.z);
    for (let i = 0; i < props.length; i++) {
      const prop = props[i];
      resolveCircularProp(prop.x, prop.z, prop.radius, 1.03, prop.label ?? 'Street post');
    }
  };
  if (moverHit) {
    touchedStaticSolid = moverHit.touched;
    staticHitLabel = moverHit.label;
    staticHitLost = moverHit.speedLostMps;
  } else {
    meetStaticSolids();
  }

  if (staticHitLabel && staticHitLost > 0.05) {
    state.staticContactSeq += 1;
    state.staticContactLabel = staticHitLabel;
    state.staticContactSpeedLostMps = staticHitLost;
  }

  // Eliminate micro-jitter when parked/wedged against a static wall, kerb prop, or tree guard
  if (touchedStaticSolid && Math.hypot(state.vx, state.vz) < 0.14) {
    state.vx = 0;
    state.vz = 0;
    state.yawRate *= 0.25;
    state.speedMps = 0;
    state.speedMph = 0;
    state.forwardSpeedMps = 0;
  }

  state.distanceDrivenMiles += Math.hypot(state.x - prevX, state.z - prevZ) * 0.000621371;

  // Dust on the sills. Dry macadam and cobbles lay it on with distance.
  // Standing water washes it off. The shader keeps it on the lower body.
  const onDustySurface =
    state.currentSurface === 'mud' ||
    state.currentSurface === 'grass' ||
    state.currentSurface === 'gravel' ||
    state.currentSurface === 'macadam' ||
    state.currentSurface === 'cobbles';
  if (state.speedMps > 1.0 && env.wetness < 0.35 && onDustySurface) {
    const rate =
      state.currentSurface === 'mud'
        ? 0.15
        : state.currentSurface === 'gravel'
          ? 0.075
          : state.currentSurface === 'grass'
            ? 0.05
            : 0.028;
    state.mudAccumulation = clamp(
      state.mudAccumulation + dt * rate * clamp(state.speedMps / 4, 0.3, 1.4),
      0,
      1
    );
  } else if (env.wetness > 0.45) {
    state.mudAccumulation = clamp(state.mudAccumulation - dt * (0.12 + env.wetness * 0.2), 0, 1);
  }

  // Courtesy recovers very gradually during calm, safe street driving
  if (state.speedMph > 1 && state.speedMph < 19 && state.currentSurface !== 'grass' && state.impactStrength < 0.05) {
    state.courtesyScore = clamp(state.courtesyScore + dt * 0.35, 0, 100);
  }

  // 9. Suspension Heave, Pitch & Roll (never sink wheels below road ribbon or jump violently at kerb transitions)
  const frontH = 0.5 * (cornerHeights[0] + cornerHeights[1]);
  const rearH = 0.5 * (cornerHeights[2] + cornerHeights[3]);
  const leftH = 0.5 * (cornerHeights[0] + cornerHeights[2]);
  const rightH = 0.5 * (cornerHeights[1] + cornerHeights[3]);

  const terrainPitch = clamp(Math.atan2(rearH - frontH, wheelbase), -0.30, 0.30);
  // + roll lifts the left side, so it is the left side's ground less the right's.
  const terrainRoll = clamp(Math.atan2(leftH - rightH, chassis.halfTrack * 2), -0.26, 0.26);

  const postSample = getTerrainSample(state.x, state.z);
  const maxCornerH = Math.max(cornerHeights[0], cornerHeights[1], cornerHeights[2], cornerHeights[3]);
  const surfaceLift = postSample.surface === 'grass' || postSample.surface === 'water' ? 0.015 : 0.036;
  const targetY = Math.max(avgTerrainH, postSample.height - 0.015, maxCornerH - 0.105) + surfaceLift;
  // The damper works between body and road, so it is measured against the road's own rise under the moving car. Measured
  // against a level it kept the car 0.2 s behind every hill: sunk in the road going up, hanging over it going down (U-077).
  const roadRise = -Math.tan(terrainPitch) * forwardVel;
  const ySpring = (targetY - state.y) * 90 - (state.vy - roadRise) * 18;
  state.vy += ySpring * dt;
  state.y += state.vy * dt;
  const floorGuardY = Math.max(targetY - 0.06, postSample.height + surfaceLift - 0.03, maxCornerH - 0.11);
  if (state.y < floorGuardY) {
    state.y = floorGuardY;
    state.vy = Math.max(0, state.vy);
  }

  const accelPitch = clamp(-(netLongitudinal / massKg) * 0.012, -0.06, 0.06);
  const cornerRoll = clamp(state.yawRate * forwardVel * 0.016, -0.09, 0.09);

  state.pitch = clamp(approach(state.pitch, terrainPitch + accelPitch, 1.2, dt), -0.32, 0.32);
  state.roll = clamp(approach(state.roll, terrainRoll + cornerRoll, 1.4, dt), -0.28, 0.28);

  // 10. Nearest Landmark (preserve Drive Here focus landmark until car moves > 20 m)
  if (state.focusLandmark) {
    if (Math.hypot(state.x - state.focusLandmark.originX, state.z - state.focusLandmark.originZ) <= 20) {
      state.nearestLandmark = state.focusLandmark.landmark;
    } else {
      state.focusLandmark = null;
    }
  }
  if (!state.focusLandmark) {
    let closest = OAMARU_LANDMARKS[0];
    let bestDist = Infinity;
    for (const lm of OAMARU_LANDMARKS) {
      const d = Math.hypot(state.x - lm.x, state.z - lm.z);
      if (d < bestDist) {
        bestDist = d;
        closest = lm;
      }
    }
    state.nearestLandmark = bestDist <= closest.radius + 14 ? closest : null;
  }

  // 11. Circuit Lap & Sector Timing
  if (!holdOnGrid && (state.speedMps > 0.25 || state.currentLapSec > 0)) {
    state.currentLapSec += dt;
  }
  const cp = CIRCUIT_CHECKPOINTS[state.nextSector];
  if (cp && Math.hypot(state.x - cp.x, state.z - cp.z) <= cp.radius) {
    if (state.nextSector === 0) {
      state.lastLapSec = state.currentLapSec;
      state.bestLapSec =
        state.bestLapSec === null ? state.currentLapSec : Math.min(state.bestLapSec, state.currentLapSec);
      // The best lap is saved by the caller when it sees lapCount rise (C-092).
      state.lapCount += 1;
      state.currentLapSec = 0;
      state.nextSector = 1;
    } else {
      state.nextSector = (state.nextSector + 1) % CIRCUIT_CHECKPOINTS.length;
    }
  }

  for (let i = 0; i < 4; i++) {
    if (state.wheels[i].spinAngle > Math.PI * 200) {
      state.wheels[i].spinAngle -= Math.PI * 200;
    }
  }
}

export function triggerHandCrank(
  state: VehicleState,
  mode: ControlMode = 'standard',
  sparkAdvance = 0.38
): void {
  state.ignitionOn = true;
  if (mode === 'authentic' && sparkAdvance > 0.68) {
    state.crankKickbackWarning = true;
    state.crankingProgress = 0;
    return;
  }
  state.crankKickbackWarning = false;
  if (!state.engineRunning && state.crankingProgress === 0) {
    state.crankingProgress = 0.01;
  }
}

export function toggleIgnition(
  state: VehicleState,
  mode: ControlMode = 'standard',
  sparkAdvance = 0.38
): boolean {
  if (state.ignitionOn) {
    state.ignitionOn = false;
    state.engineRunning = false;
    state.crankingProgress = 0;
    state.crankKickbackWarning = false;
    state.stallWarning = false;
    state.knocking = false;
    return false;
  } else {
    state.ignitionOn = true;
    if (mode === 'authentic' && sparkAdvance > 0.68) {
      state.crankKickbackWarning = true;
      return true;
    }
    state.crankKickbackWarning = false;
    if (!state.engineRunning && state.crankingProgress === 0) {
      state.crankingProgress = 0.01;
    }
    return true;
  }
}
