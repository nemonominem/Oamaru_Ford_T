import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ModelTAudioEngine } from '../sim/audio';
import { renderVoiceOffline } from '../sim/engineVoice';
import { renderStreetOffline } from '../sim/streetSounds';
import { renderOpenAirOffline, type OpenAirScene } from '../sim/openAirSounds';
import { computeAmbientTempC, getSeasonClimateInfo, pickLikelyWeather } from '../sim/climate';
import {
  ActiveErrandState,
  OAMARU_ERRANDS,
  loadTrialRecords,
  saveTrialRecords,
} from '../sim/errands';
import { ModelTInstrumentKey, buildFordModelT } from '../sim/modelTGeometry';
import { RIM_RADIUS } from '../sim/steeringWheel';
import { buildOamaruTraffic } from '../sim/oamaruTraffic';
import type { DynamicObstacle } from '../sim/oamaruTraffic';
import { buildOamaruWorld } from '../sim/oamaruWorld';
import {
  ARTHUR_LESSON_STEPS,
  PASSENGERS,
  PassengerHudState,
  PassengerId,
  PassengerRideEvent,
  PassengerSpec,
  WaitingMapPoint,
  buildPassengerSystem,
  getArthurLessonSteps,
  getMechanicLiveTipWithFocus,
  getPassengerById,
  parseSheepSubtitle,
  pickPassengerRideLine,
} from '../sim/passengers';
import { stepVehiclePhysics } from '../sim/physics';
import { VEHICLE_SPECS, vehicleInPlay, type VehicleId } from '../sim/vehicles/vehicleSpecs';
import { WHEEL_CONTACT, hubHeight } from '../sim/vehicles/wheelContact';
import { createFixedTicker } from '../sim/fixedTicker';
import { tickCarAndContacts, type ContactWorld } from '../sim/contacts/contactWorld';
import { contactEngineFromUrl, loadContactWorld } from '../sim/contacts/loadContactWorld';
import { createLoosePropMeshes, type LoosePropMeshes } from '../sim/render/loosePropMeshes';
import {
  HarbourPlungeState,
  HarbourSurfacer,
  computeHarbourRestartPose,
  harbourGameOverText,
  isHarbourGameOver,
  pickHarbourSurfacingLine,
} from '../sim/harbourPlunge';
import { createAirborne } from '../sim/render/airborne';
import { playerOnFoot } from '../sim/seatSwap';
import { DRAW_RULES, createDistanceTiers } from '../sim/render/drawBudget';
import { createFiguresAtRest } from '../sim/render/figuresAtRest';
import { simplifyShadows } from '../sim/render/shadowShape';
import { FORD, halfAt, hoodAt } from '../sim/vehicles/fordTable';
import { DRIVER_POSTURE } from '../sim/driverRig';
import { LESSON_SEAT, eyeOn, seatIn } from '../sim/carSeats';
import { buildCompany, COMPANY_PAUSE_SEC } from '../sim/company';
import { dogCall } from '../sim/dogCalls';
import { createMountedCamera } from '../sim/mountedCamera';
import { createVehicleRig } from '../sim/vehicles/vehicleRig';
import { briefOf } from '../help/whosWho';
import { COMPANY, DOG_IN_FRONT, companyRow, dogMayRideInFront, driverRow, isCompany, partyOf, rideAction, say, type CharacterId, type CompanyId, type DriverId } from '../sim/roster';
import type { Rider } from '../sim/seating';
import { AFTER_SCOLD_SEC, ANSWER_AFTER_SEC, ANSWER_WITHIN_M, CAPTION_SEC, createPassWatch, drivingLine, passingLine, talkEvent } from '../sim/driverTalk';
import { variedLine } from '../sim/linePools';
import { hasWandered, wander } from '../sim/steeringManner';
import { createHarbourSplashFx } from '../sim/render/harbourSplashFx';
import { HarbourGameOverCard, HarbourGameOverInfo } from './HarbourGameOverCard';
import { exitPointerLockSafe, requestPointerLockSafe } from '../sim/pointerLock';
import { FrameStats, formatFrameStats, isFpsOverlayRequested } from '../sim/frameStats';
import { installOamaruQa, isBenchPage, isQaModeEnabled } from '../qa/qaGate';
import type { BenchStage } from '../bench/benchLoad';
import { modelsPending } from '../sim/assetModels';
import { filesPending } from '../sim/fileFetcher';
import { slicesUnderWay } from '../sim/render/slices';
import { comparePictures, FIGURE_LAYERS, figureLayer, measureRender } from '../qa/renderBreakdown';
import { aimEye, type EyeSpec } from '../qa/pictureFrom';
import { auditCarIntrusions, measureChildFootprints } from '../qa/carIntrusionAudit';
import { clearDerivedPropColliders, derivePostColliders, getAllPropColliders, registerPropColliders } from '../sim/propColliders';
import {
  BadDrivingReason,
  StreetDialogueEvent,
  pickCasualStreetLine,
  pickCrossingKeeperLine,
  pickScoldingLine,
} from '../sim/streetVoices';
import { classifyBadDriving, isSliding, isSoftSurface, SKID_MIN_SPEED_MPS } from '../sim/badDriving';
import {
  AchievementId,
  OAMARU_ACHIEVEMENTS,
  UnlockedAchievementsMap,
  loadUnlockedAchievements,
  saveUnlockedAchievements,
} from '../sim/achievements';
import { OAMARU_HISTORICAL_BUILDINGS } from '../sim/historicalBuildings';
import {
  OAMARU_LANDMARKS,
  SPEED_TRAP_ZONE,
  PLANTED_PLOT_LABEL,
  WORLD_COLLIDERS,
  checkTussockPlacement,
  getRenderedGroundHeight,
  HARBOUR_WATER_SURFACE_Y,
  WHARF_DECK_SPEC,
  getTerrainHeightAndSurface,
  sampleFootprintGround,
} from '../sim/terrain';
import { installHeightFog } from '../sim/heightFog';
import '../sim/render/unlitLamps';
import { onShade } from '../sim/render/softShade';
import { GROUND_BOUNCE, sampleLighting, solarPosition, sunWorldDirection } from '../sim/render/lightingTable';
import { createOutdoorSky } from '../sim/outdoorSky';
import { createProceduralTextures } from '../sim/textures';
import { createArthurTourController } from '../sim/arthurTour';
import { TOTAL_CIRCUIT_LEN, sampleCircuitLoop } from '../sim/circuitPath';
import { computeCelestialLight, get1914CalendarInfo } from '../sim/climate';
import { CROSSING_STOP_M, createRailway, crossingHoldSpeed, roadDirZ } from '../sim/railway';
import {
  ApplyStateResult,
  GAME_STATE_APP_VERSION,
  GAME_STATE_SCHEMA_VERSION,
  GameState,
  GameStateDiffOptions,
  GameStateDiffResult,
  defaultVisibilityForWeather,
  defaultWindForWeather,
  diffGameStates,
  validateAndNormalizeGameState,
} from '../sim/gameState';
import { DEFAULT_SIM_SEED, createSeededRng, simRng } from '../sim/seededRng';
import {
  ArthurTourHudState,
  CameraMode,
  ControlMode,
  EnvironmentState,
  HeadLookInput,
  RaceEntrantCategory,
  RacePhase,
  RaceStandingEntry,
  TrialMode,
  VehicleControls,
  VehicleState,
} from '../sim/types';
import { MinimapOverlay, MinimapSharedData } from './MinimapOverlay';

export interface GameStateHandle {
  captureState: () => GameState;
  applyState: (state: unknown) => ApplyStateResult;
}

export interface RecorderControlHandle {
  start: () => void;
  stop: () => void;
  captureSnapshot: () => void;
}

export interface RecordingStatusState {
  isRecording: boolean;
  elapsedSec: number;
  recordedMode: CameraMode;
  error: string | null;
  lastSavedFilename: string | null;
}

interface OamaruViewportProps {
  vehicleStateRef: React.MutableRefObject<VehicleState>;
  controlsRef: React.MutableRefObject<VehicleControls>;
  envRef: React.MutableRefObject<EnvironmentState>;
  cameraModeRef: React.MutableRefObject<CameraMode>;
  recordCameraModeRef: React.MutableRefObject<CameraMode>;
  controlModeRef: React.MutableRefObject<ControlMode>;
  trialMode: TrialMode;
  trialModeRef: React.MutableRefObject<TrialMode>;
  headlightsManualRef: React.MutableRefObject<boolean | null>;
  wiperOnRef: React.MutableRefObject<boolean>;
  audioRef: React.MutableRefObject<ModelTAudioEngine>;
  hornTriggerRef?: React.MutableRefObject<number>;
  passengerActionTriggerRef?: React.MutableRefObject<number>;
  resetTriggerRef?: React.MutableRefObject<number>;
  raceGridTriggerRef?: React.MutableRefObject<number>;
  arthurTourTriggerRef?: React.MutableRefObject<number>;
  arthurTourCancelTriggerRef?: React.MutableRefObject<number>;
  headLookInputRef?: React.MutableRefObject<HeadLookInput>;
  onMouseLookLockChange?: (locked: boolean, fromPointerLockExit?: boolean) => void;
  onRestartRaceGrid?: () => void;
  /** U-031: the game-over card's Main menu button. */
  onReturnToMainMenu?: () => void;
  recorderControlRef: React.MutableRefObject<RecorderControlHandle | null>;
  gameStateHandleRef?: React.MutableRefObject<GameStateHandle | null>;
  onSyncFromGameState?: (gs: GameState) => void;
  envManualRevisionRef?: React.MutableRefObject<number>;
  onQaScenarioChange?: (scenarioId: string | null) => void;
  steerSensitivity?: number;
  startShieldOpen: boolean;
  hasStartedOnce: boolean;
  gamePaused: boolean;
  gamePausedRef: React.MutableRefObject<boolean>;
  photoMode: boolean;
  onExitPhotoMode?: () => void;
  onCaptureSnapshot?: () => void;
  holdRProgress: number;
  holdRHeldRef?: React.MutableRefObject<boolean>;
  holdRSessionNonceRef?: React.MutableRefObject<number>;
  onHoldRProgressChange?: (progress: number) => void;
  onHoldRTriggerReset?: () => void;
  onOpenMapSheet?: () => void;
  onMinimapDataChange?: (data: MinimapSharedData) => void;
  onRaceFinishModalOpenChange?: (open: boolean) => void;
  /** Who has the wheel (roster.ts). */
  driver: DriverId;
  /** DOG_IN_FRONT (roster.ts) may have the seat beside the driver. */
  dogInFront: boolean;
  /** The vehicle chosen on the start card. */
  vehicle: VehicleId;
  passengerHud: PassengerHudState;
  onPassengerHudChange: (hud: PassengerHudState) => void;
  onPassengerAction: () => void;
  onRecordingStateChange: (status: RecordingStatusState) => void;
  errandState: ActiveErrandState;
  errandStateRef: React.MutableRefObject<ActiveErrandState>;
  onErrandUpdate: React.Dispatch<React.SetStateAction<ActiveErrandState>>;
  onTelemetryTick: (snapshot: VehicleState, envSnapshot: EnvironmentState) => void;
  qualityMode: 'fun' | 'realistic';
  showHUD: boolean;
  touchControlsEnabled?: boolean;
  isPortrait?: boolean;
  controlsHintVisible?: boolean;
  onAchievementsChange?: (unlocked: UnlockedAchievementsMap) => void;
  onArthurTourActiveChange?: (active: boolean) => void;
}

// Pre-allocated math helpers outside render loop (zero GC)
/** The player's eye on Arthur's tour: on the back seat, over the empty one in front. */
const LESSON_EYE = eyeOn(LESSON_SEAT);
const _seatEye = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();
const _recLookAt = new THREE.Vector3();
const _carQuat = new THREE.Quaternion();
const _carEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _camCarQuat = new THREE.Quaternion();
const _camCarEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _offsetVec = new THREE.Vector3();
const _lookOffsetVec = new THREE.Vector3();
const _headLookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _headDirVec = new THREE.Vector3();
const _shakeVec = new THREE.Vector3();
const _rearWheelPos = new THREE.Vector3();
const _radCapPos = new THREE.Vector3();
const _trackDummy = new THREE.Object3D();
const _segDir = new THREE.Vector3();
const _shadowBiasVec = new THREE.Vector3();
const _qaProjVec = new THREE.Vector3();
const _qaCarQuat = new THREE.Quaternion();
const _qaCarEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _fpRaycaster = new THREE.Raycaster();
const _fpRayOrigin = new THREE.Vector3();
const _fpRayDir = new THREE.Vector3(0, 1, 0);

type CinemaShotKind =
  | 'roadside-pass'
  | 'balcony'
  | 'pedestrian'
  | 'rival-passenger'
  | 'rolling-quarter';

function isBuildingCollider(label?: string): boolean {
  if (!label) return true;
  return (
    !label.includes('Barrier') &&
    !label.includes('Carts') &&
    !label.includes('Barricade') &&
    !label.includes('Harbour Shore') &&
    !label.includes('Garden fence') &&
    !label.startsWith('Race course') &&
    !label.startsWith(PLANTED_PLOT_LABEL)
  );
}

function rayHitsBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number
): number {
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (ox < minX || ox > maxX) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return -1;
  }

  if (Math.abs(dy) < 1e-6) {
    if (oy < minY || oy > maxY) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return -1;
  }

  if (Math.abs(dz) < 1e-6) {
    if (oz < minZ || oz > maxZ) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return -1;
  }

  return tMin >= 0 && tMin <= 1 ? tMin : -1;
}

function isCameraSightClear(
  cx: number,
  cy: number,
  cz: number,
  tx: number,
  ty: number,
  tz: number,
  pad = 1.05
): boolean {
  const dx = cx - tx;
  const dy = cy - ty;
  const dz = cz - tz;
  for (let i = 0; i < WORLD_COLLIDERS.length; i++) {
    const box = WORLD_COLLIDERS[i];
    if (!isBuildingCollider(box.label)) continue;
    const minX = box.minX - pad;
    const maxX = box.maxX + pad;
    const minZ = box.minZ - pad;
    const maxZ = box.maxZ + pad;
    const minY = -2;
    const maxY = 17.5;
    // Point inside building footprint
    if (cx >= minX && cx <= maxX && cz >= minZ && cz <= maxZ && cy <= maxY) {
      return false;
    }
    // Ray from target (car) to camera hits building wall
    const t = rayHitsBox(tx, ty, tz, dx, dy, dz, minX, maxX, minY, maxY, minZ, maxZ);
    if (t > 0.04 && t < 0.995) {
      return false;
    }
  }
  return true;
}

function clampCameraOutsideBuildings(pos: THREE.Vector3, target: THREE.Vector3): void {
  const pad = 0.9;
  const maxBuildingY = 17.5;
  _segDir.subVectors(pos, target);

  // 1. Pull camera in front of any building wall blocking line-of-sight from target
  let bestT = 1.0;
  for (let i = 0; i < WORLD_COLLIDERS.length; i++) {
    const box = WORLD_COLLIDERS[i];
    if (!isBuildingCollider(box.label)) continue;
    const t = rayHitsBox(
      target.x,
      target.y,
      target.z,
      _segDir.x,
      _segDir.y,
      _segDir.z,
      box.minX - pad,
      box.maxX + pad,
      -2,
      maxBuildingY,
      box.minZ - pad,
      box.maxZ + pad
    );
    if (t > 0.08 && t < bestT) {
      bestT = t;
    }
  }
  if (bestT < 1.0) {
    pos.copy(target).addScaledVector(_segDir, Math.max(0.22, bestT * 0.94));
  }

  // 2. Hard point-out-of-box pushout if still inside any building footprint
  for (let i = 0; i < WORLD_COLLIDERS.length; i++) {
    const box = WORLD_COLLIDERS[i];
    if (!isBuildingCollider(box.label)) continue;
    const minX = box.minX - pad;
    const maxX = box.maxX + pad;
    const minZ = box.minZ - pad;
    const maxZ = box.maxZ + pad;
    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ && pos.y < maxBuildingY) {
      const dLeft = pos.x - minX;
      const dRight = maxX - pos.x;
      const dBack = pos.z - minZ;
      const dFront = maxZ - pos.z;
      const minD = Math.min(dLeft, dRight, dBack, dFront);
      if (minD === dLeft) pos.x = minX;
      else if (minD === dRight) pos.x = maxX;
      else if (minD === dBack) pos.z = minZ;
      else pos.z = maxZ;
    }
  }

  // 3. Keep camera cleanly above ground/kerb height
  const groundH = getRenderedGroundHeight(pos.x, pos.z);
  if (pos.y < groundH + 0.65) {
    pos.y = groundH + 0.65;
  }
}

// Pre-allocated atmosphere color interpolants
const _cDaySky = new THREE.Color(0xcfd8dc);
const _cCloudySky = new THREE.Color(0x9ca6ad);
const _cDuskSky = new THREE.Color(0xc97f5c);
const _cNightSky = new THREE.Color(0x161d2b);
const _cRainSky = new THREE.Color(0x707c85);
const _cSnowSky = new THREE.Color(0xd5dfe6);
const _cWindSky = new THREE.Color(0xc8c2b0);


/** Below the horizon: moonlight throws no patches of shade. */
const NO_SUN = { x: 0, y: -1, z: 0 } as const;
const _cSkyCurrent = new THREE.Color();
const _cSunCurrent = new THREE.Color();
const _cHemiSky = new THREE.Color();
const _cHemiGround = new THREE.Color();
const _cZenithDay = new THREE.Color(0x6f97c4);
const _cHorizonDay = new THREE.Color(0xd7e6ef);
const _cZenithDusk = new THREE.Color(0x243656);
const _cHorizonApricot = new THREE.Color(0xf0c09a);
const _cHorizonNight = new THREE.Color(0x2c3548);
const _cGroundDay = new THREE.Color(GROUND_BOUNCE);
const _sunDir = new THREE.Vector3();
// C-116 part 2b: the sun light sits this far from its target along the celestial direction; the shadow
// box takes casters up to 45 m toward the sun and 25 m beyond the target, so a low sun (long shadows)
// does not pull a whole street of extra casters into the shadow pass (draw-call budget).
const SUN_LIGHT_DIST = 100;
/** The box the shadow map covers round the car: half its side, and its reach towards the sun and away from it. */
const SHADOW_HALF_M = 28;
const SHADOW_TO_SUN_M = 45;
const SHADOW_FROM_SUN_M = 25;
const _trackTint = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const OamaruViewport: React.FC<OamaruViewportProps> = ({
  vehicleStateRef,
  controlsRef,
  envRef,
  cameraModeRef,
  recordCameraModeRef,
  controlModeRef,
  trialMode,
  trialModeRef,
  headlightsManualRef,
  wiperOnRef,
  audioRef,
  hornTriggerRef,
  passengerActionTriggerRef,
  resetTriggerRef,
  raceGridTriggerRef,
  arthurTourTriggerRef,
  arthurTourCancelTriggerRef,
  headLookInputRef,
  onMouseLookLockChange,
  onRestartRaceGrid,
  recorderControlRef,
  gameStateHandleRef,
  onSyncFromGameState,
  envManualRevisionRef,
  onQaScenarioChange,
  steerSensitivity = 1.0,
  startShieldOpen,
  hasStartedOnce,
  gamePaused,
  gamePausedRef,
  photoMode,
  onExitPhotoMode,
  onCaptureSnapshot,
  holdRProgress,
  holdRHeldRef,
  holdRSessionNonceRef,
  onHoldRProgressChange,
  onHoldRTriggerReset,
  onOpenMapSheet,
  onMinimapDataChange,
  onRaceFinishModalOpenChange,
  onReturnToMainMenu,
  driver,
  dogInFront,
  vehicle,
  passengerHud,
  onPassengerHudChange,
  onPassengerAction,
  onRecordingStateChange,
  errandState,
  errandStateRef,
  onErrandUpdate,
  onTelemetryTick,
  qualityMode,
  showHUD,
  touchControlsEnabled = false,
  isPortrait = false,
  controlsHintVisible = false,
  onAchievementsChange,
  onArthurTourActiveChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const vignetteRef = useRef<HTMLDivElement | null>(null);
  const fpsOverlayRef = useRef<HTMLDivElement | null>(null);
  const [showFpsOverlay] = useState(() =>
    typeof window !== 'undefined' && isFpsOverlayRequested(window.location.search)
  );
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const isSoftwareGlRef = useRef(false);
  const startShieldOpenRef = useRef(startShieldOpen);
  startShieldOpenRef.current = startShieldOpen;
  const hasStartedOnceRef = useRef(hasStartedOnce);
  hasStartedOnceRef.current = hasStartedOnce;
  const qualityModeRef = useRef(qualityMode);
  qualityModeRef.current = qualityMode;
  const showHUDRef = useRef(showHUD);
  showHUDRef.current = showHUD;
  const steerSensitivityRef = useRef(steerSensitivity);
  steerSensitivityRef.current = steerSensitivity;
  const photoModeRef = useRef(photoMode);
  photoModeRef.current = photoMode;
  const touchControlsEnabledRef = useRef(touchControlsEnabled);
  touchControlsEnabledRef.current = touchControlsEnabled;
  const onTelemetryRef = useRef(onTelemetryTick);
  onTelemetryRef.current = onTelemetryTick;
  const onSyncFromGameStateRef = useRef(onSyncFromGameState);
  onSyncFromGameStateRef.current = onSyncFromGameState;
  const onQaScenarioChangeRef = useRef(onQaScenarioChange);
  onQaScenarioChangeRef.current = onQaScenarioChange;
  const onErrandUpdateRef = useRef(onErrandUpdate);
  onErrandUpdateRef.current = onErrandUpdate;
  const driverRef = useRef(driver);
  driverRef.current = driver;
  const dogInFrontRef = useRef(dogInFront);
  dogInFrontRef.current = dogInFront;
  const vehicleChoiceRef = useRef(vehicle);
  vehicleChoiceRef.current = vehicle;
  const onPassengerHudRef = useRef(onPassengerHudChange);
  onPassengerHudRef.current = onPassengerHudChange;
  const onRecordingStateRef = useRef(onRecordingStateChange);
  onRecordingStateRef.current = onRecordingStateChange;
  const onAchievementsChangeRef = useRef(onAchievementsChange);
  onAchievementsChangeRef.current = onAchievementsChange;
  const onMinimapDataRef = useRef(onMinimapDataChange);
  onMinimapDataRef.current = onMinimapDataChange;
  const onRaceFinishModalOpenRef = useRef(onRaceFinishModalOpenChange);
  onRaceFinishModalOpenRef.current = onRaceFinishModalOpenChange;
  const onMouseLookLockChangeRef = useRef(onMouseLookLockChange);
  onMouseLookLockChangeRef.current = onMouseLookLockChange;
  const onHoldRProgressRef = useRef(onHoldRProgressChange);
  onHoldRProgressRef.current = onHoldRProgressChange;
  const onHoldRTriggerResetRef = useRef(onHoldRTriggerReset);
  onHoldRTriggerResetRef.current = onHoldRTriggerReset;
  const onArthurTourActiveChangeRef = useRef(onArthurTourActiveChange);
  onArthurTourActiveChangeRef.current = onArthurTourActiveChange;

  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    r.setPixelRatio(
      isSoftwareGlRef.current ? 1 : Math.min(window.devicePixelRatio, qualityMode === 'realistic' ? 2 : 1.5)
    );
  }, [qualityMode]);

  useEffect(() => {
    if (gamePaused || startShieldOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        active !== document.body &&
        (active.tagName === 'BUTTON' || active.tagName === 'A' || active.tagName === 'INPUT')
      ) {
        active.blur();
      }
      const canvasEl = rendererRef.current?.domElement;
      if (canvasEl && document.activeElement !== canvasEl) {
        canvasEl.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [gamePaused, startShieldOpen, photoMode]);

  const [contextLost, setContextLost] = useState(false);
  const [dialogue, putDialogue] = useState<StreetDialogueEvent | null>(null);
  // Every line of the tables is worded for whoever drives, on screen here and aloud in the audio (say(), address.ts).
  const setDialogue = React.useCallback((said: StreetDialogueEvent | null) => putDialogue(said && { ...said, text: say(said.text, driverRef.current) }), []);
  audioRef.current.wording = (line) => say(line, driverRef.current);
  const [sheepSubtitle, setSheepSubtitle] = useState<{ id: number; text: string } | null>(null);
  const [kiwiGrudgeUi, setKiwiGrudgeUi] = useState(false);
  const [lateRacePressureUi, setLateRacePressureUi] = useState(false);
  const [arthurTourHud, setArthurTourHud] = useState<ArthurTourHudState | null>(null);
  const skipArthurTourRef = useRef<(() => void) | null>(null);
  const [raceCountdownBanner, setRaceCountdownBanner] = useState<'3' | '2' | '1' | 'GO!' | null>(null);
  const [raceFinishModal, setRaceFinishModal] = useState<{
    standings: RaceStandingEntry[];
    lapSec: number;
    courtesyScore: number;
    lapCompleted: number;
  } | null>(null);
  const [isRecordingUi, setIsRecordingUi] = useState(false);
  // U-031: game-over card after the car sinks in the harbour; restart is wired inside the render effect.
  const [harbourGameOver, setHarbourGameOver] = useState<HarbourGameOverInfo | null>(null);
  const harbourRestartRef = useRef<(() => void) | null>(null);
  const [inHarbourUi, setInHarbourUi] = useState(false);
  const [startupDismissed, setStartupDismissed] = useState(false);
  const [hasMetArthur, setHasMetArthur] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourStepIdx, setTourStepIdx] = useState(0);
  const [achievementToast, setAchievementToast] = useState<{
    id: AchievementId;
    title: string;
    subtitle: string;
  } | null>(null);
  const [snapshotToast, setSnapshotToast] = useState<string | null>(null);
  const [driverLookHintVisible, setDriverLookHintVisible] = useState(false);
  const [mouseLookFallbackHintVisible, setMouseLookFallbackHintVisible] = useState(false);

  useEffect(() => {
    onRaceFinishModalOpenRef.current?.(Boolean(raceFinishModal));
  }, [raceFinishModal]);

  useEffect(() => {
    onArthurTourActiveChangeRef.current?.(tourActive || arthurTourHud !== null);
  }, [tourActive, arthurTourHud]);
  const unlockedMapRef = useRef<UnlockedAchievementsMap>(loadUnlockedAchievements());
  const toastTimerRef = useRef<number | null>(null);
  const snapshotTimerRef = useRef<number | null>(null);
  const shownDriverLookHintRef = useRef(false);
  const driverLookHintTimerRef = useRef<number | null>(null);
  const shownMouseLookFallbackHintRef = useRef(false);
  const mouseLookFallbackHintTimerRef = useRef<number | null>(null);
  const tourActiveRef = useRef(false);
  tourActiveRef.current = tourActive;
  const tourStepIdxRef = useRef(0);
  tourStepIdxRef.current = tourStepIdx;

  const grantAchievement = useRef<(id: AchievementId, playSound?: boolean) => void>(() => {});
  grantAchievement.current = (id: AchievementId, playSound = true) => {
    if (unlockedMapRef.current[id]) return;
    const spec = OAMARU_ACHIEVEMENTS.find((a) => a.id === id);
    if (!spec) return;
    const nextMap: UnlockedAchievementsMap = { ...unlockedMapRef.current, [id]: Date.now() };
    unlockedMapRef.current = nextMap;
    saveUnlockedAchievements(nextMap);
    onAchievementsChangeRef.current?.(nextMap);
    if (playSound) {
      audioRef.current.playErrandChime();
    }
    setAchievementToast({ id: spec.id, title: spec.title, subtitle: spec.subtitle });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setAchievementToast(null), 5200);
  };

  useEffect(() => {
    onAchievementsChangeRef.current?.({ ...unlockedMapRef.current });
  }, []);
  const [minimapTelemetry, setMinimapTelemetry] = useState<VehicleState>(() => ({
    ...vehicleStateRef.current,
    wheels: [...vehicleStateRef.current.wheels] as VehicleState['wheels'],
  }));
  const [minimapMeta, setMinimapMeta] = useState<{
    rivals: { x: number; z: number; category?: RaceEntrantCategory }[];
    trainPos: { x: number; z: number } | null;
    piperPos: { x: number; z: number; down: boolean } | null;
    waitingPassengers: WaitingMapPoint[];
    passengerTarget: { x: number; z: number; label: string; name: string } | null;
  }>({ rivals: [], trainPos: null, piperPos: null, waitingPassengers: [], passengerTarget: null });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // C-116: `?render=full` forces the full render path (shadows, antialias) even on a software GL,
    // so CI's SwiftShader can render the reference views as a GPU would (slowly). Image and draw-call
    // counts are usable; frame times are not.
    const forceFullRender = new URLSearchParams(window.location.search).get('render') === 'full';
    const isSoftwareGl = forceFullRender ? false : detectSoftwareGl();
    isSoftwareGlRef.current = isSoftwareGl;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    rendererRef.current = renderer;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = qualityModeRef.current === 'fun' ? 1.14 : 1.0;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, qualityModeRef.current === 'realistic' ? 2 : 1.5)
    );
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvas = renderer.domElement;
    canvas.tabIndex = -1;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.outline = 'none';
    container.appendChild(canvas);
    const focusCanvasOnPointer = () => {
      if (!gamePausedRef.current && !startShieldOpenRef.current) {
        canvas.focus({ preventScroll: true });
      }
    };
    canvas.addEventListener('pointerdown', focusCanvasOnPointer);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0xcfd8dc);
    const fog = new THREE.FogExp2(0xcfd8dc, 0.0042);
    scene.background = bgColor;
    scene.fog = fog;

    const sky = createOutdoorSky();
    scene.add(sky.dome);
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    let envTex = pmremGenerator.fromScene(sky.captureScene, 0.04).texture;
    scene.environment = envTex;
    let envKey = '';

    const camera = new THREE.PerspectiveCamera(
      cameraModeRef.current === 'orbit' ? 46 : 50,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.12,
      520
    );
    const orbitControls = new OrbitControls(camera, canvas);
    orbitControls.enableDamping = !isSoftwareGl;
    orbitControls.dampingFactor = 0.08;
    orbitControls.maxPolarAngle = Math.PI * 0.485;
    orbitControls.minDistance = 3.0;
    orbitControls.maxDistance = 18;
    orbitControls.enabled = cameraModeRef.current === 'orbit';

    const hemiLight = new THREE.HemisphereLight(0xd9e8f2, GROUND_BOUNCE, 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.15);
    sunLight.position.set(55, 78, -32);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = SUN_LIGHT_DIST - SHADOW_TO_SUN_M;
    sunLight.shadow.camera.far = SUN_LIGHT_DIST + SHADOW_FROM_SUN_M;
    const d = SHADOW_HALF_M;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    sunLight.shadow.camera.updateProjectionMatrix();
    scene.add(sunLight);
    scene.add(sunLight.target);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);
    const world = buildOamaruWorld(textures, isSoftwareGl);
    scene.add(world.group);
    // C-123: every free-standing post in the built world is solid to the car (propColliders.ts).
    clearDerivedPropColliders();
    const derivedPostCount = registerPropColliders(
      derivePostColliders(world.group, (x, z) => getRenderedGroundHeight(x, z))
    );
    world.joinBuildingParts(); // C-117: after the posts, which are read from the parts one by one.

    const traffic = buildOamaruTraffic(() => world.getWalkableMeshes());
    scene.add(traffic.group);
    const distanceTiers = createDistanceTiers(traffic.tieredSkins, world.getBuildingBodies()); // C-139, C-165: far figures and carts drop parts too small to see, or all when behind a building.
    distanceTiers.addActors(traffic.group);
    distanceTiers.addActors(world.tiered);
    distanceTiers.follow(traffic.presentSheep);
    world.drawFollowers.forEach(distanceTiers.follow);

    const modelT = buildFordModelT(isSoftwareGl, textures.radiatorHoneycomb);
    modelT.setSky(envTex);
    modelT.joinParts();
    simplifyShadows(modelT.root, DRAW_RULES.carShadowErrorM);
    modelT.driverRig.setFirstPersonMode(cameraModeRef.current === 'cockpit');
    modelT.root.userData.kind = "player's car";
    scene.add(modelT.root);

    const vehicleRig = createVehicleRig(modelT, isSoftwareGl);

    const passengers = buildPassengerSystem(modelT.chassisGroup, modelT.riders);
    passengers.group.userData.kind = 'waiting passengers';
    scene.add(passengers.group);
    let shownDriver = driverRef.current;
    modelT.setPlayer(driverRow(shownDriver).figure);
    const company = buildCompany({ chassis: modelT.chassisGroup, riders: modelT.riders, dogs: traffic, driver: shownDriver });
    scene.add(company.group);
    distanceTiers.follow(modelT.riders.follow);
    distanceTiers.follow(createFiguresAtRest(traffic.figures, sunLight)); // C-199: last, when the layers are settled.

    // Contact shadow beneath car
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: traffic.softShade,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const contactShadowPlane = new THREE.Mesh(onShade(new THREE.PlaneGeometry(1, 1), 'car'), contactShadowMat);
    contactShadowPlane.rotation.x = -Math.PI / 2;
    // The car's origin rides 3.6 cm above the road (physics.ts, surfaceLift); the shade lies just over the road itself.
    contactShadowPlane.position.y = -0.02;
    modelT.root.add(contactShadowPlane);
    // Where each tyre meets the road no light comes in from any side. Without this dark spot the car seems to float (U-077).
    // The same soft spot three times over itself, each smaller: darkest right under the tread.
    const tyreShadeGeo = onShade(mergeGeometries([[0.4, 0.84], [0.28, 0.6], [0.2, 0.42]].map(([w, l], i) => new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, i * 0.002, 0))), 'car');
    const tyreShades = modelT.wheelHubs.map((hub) => {
      const shade = new THREE.Mesh(tyreShadeGeo, contactShadowMat);
      hub.add(shade);
      return shade;
    });

    // Ring-buffer mud / grass / snow tire track decals
    const trackCount = 180;
    const trackGeo = new THREE.PlaneGeometry(0.18, 0.56);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const trackInst = new THREE.InstancedMesh(trackGeo, trackMat, trackCount);
    trackInst.frustumCulled = false;
    _trackDummy.position.set(0, -50, 0);
    _trackDummy.updateMatrix();
    _trackTint.set(0x3b3022);
    for (let i = 0; i < trackCount; i++) {
      trackInst.setMatrixAt(i, _trackDummy.matrix);
      trackInst.setColorAt(i, _trackTint);
    }
    trackInst.instanceMatrix.needsUpdate = true;
    if (trackInst.instanceColor) trackInst.instanceColor.needsUpdate = true;
    scene.add(trackInst);
    let trackCursor = 0;
    let lastTrackStampX = vehicleStateRef.current.x;
    let lastTrackStampZ = vehicleStateRef.current.z;

    const createSoftParticleTexture = () => {
      const size = 64;
      const texCanvas = document.createElement('canvas');
      texCanvas.width = size;
      texCanvas.height = size;
      const ctx = texCanvas.getContext('2d');
      if (ctx) {
        const half = size * 0.5;
        const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
        grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.78)');
        grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.22)');
        grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
        ctx.clearRect(0, 0, size, size);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
      }
      const tex = new THREE.CanvasTexture(texCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      return tex;
    };
    const softParticleSpriteTex = createSoftParticleTexture();

    // Radiator boiling steam particle pool
    const steamCount = 26;
    const steamPositions = new Float32Array(steamCount * 3);
    const steamVel: [number, number, number][] = Array.from({ length: steamCount }, () => [0, 0, 0]);
    const steamLife = new Float32Array(steamCount);
    for (let i = 0; i < steamCount; i++) steamPositions[i * 3 + 1] = -50;
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPositions, 3));
    const steamMat = new THREE.PointsMaterial({
      color: 0xf4f7fa,
      size: 0.45,
      map: softParticleSpriteTex,
      alphaTest: 0.02,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const steamPoints = new THREE.Points(steamGeo, steamMat);
    steamPoints.frustumCulled = false;
    scene.add(steamPoints);
    let steamCursor = 0;

    // C-120, C-113: dust, spray and snow off the wheels, and smoke from the chimneys (src/sim/render/airborne.ts).
    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const _pipeAt = new THREE.Vector3();
    const airborne = createAirborne(scene, world.getChimneys(), isSoftwareGl ? 'softwareGl' : coarsePointer ? 'mobile' : 'desktop');

    // U-031: splash, foam ring and bubbles when the car goes into the harbour (reads state.plunge only).
    const harbourFx = createHarbourSplashFx(scene, softParticleSpriteTex);
    let harbourWasPlunging = false;
    let harbourSplashHeard = 0;
    let harbourCardShown = false;
    let harbourBubbleDebt = 0;
    let harbourRestartState: GameState | null = null;
    let harbourLastLine: string | null = null;
    const harbourCamAnchor = new THREE.Vector3();
    const harbourCamTarget = new THREE.Vector3();

    let weatherFxRng = createSeededRng(DEFAULT_SIM_SEED);

    // 3D Rain Streaks Pool
    const rainCount = 360;
    const rainPositions = new Float32Array(rainCount * 6);
    const rainDrops: [number, number, number][] = [];
    for (let i = 0; i < rainCount; i++) {
      rainDrops.push([(weatherFxRng.next() - 0.5) * 46, weatherFxRng.next() * 22, (weatherFxRng.next() - 0.5) * 46]);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcad6df,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
    rainMesh.frustumCulled = false;
    rainMesh.visible = false;
    scene.add(rainMesh);

    // 3D Snowflake Particle Pool
    const snowCount = 320;
    const snowPositions = new Float32Array(snowCount * 3);
    const snowFlakes: [number, number, number, number][] = [];
    for (let i = 0; i < snowCount; i++) {
      snowFlakes.push([
        (weatherFxRng.next() - 0.5) * 48,
        weatherFxRng.next() * 22,
        (weatherFxRng.next() - 0.5) * 48,
        weatherFxRng.next() * Math.PI * 2,
      ]);
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xf4f8fc,
      size: 0.24,
      map: softParticleSpriteTex,
      alphaTest: 0.02,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    snowPoints.frustumCulled = false;
    snowPoints.visible = false;
    scene.add(snowPoints);

    // 3D Coastal Wind Gust Streaks
    const windStreakCount = 130;
    const windStreakPositions = new Float32Array(windStreakCount * 6);
    const windStreaks: [number, number, number][] = [];
    for (let i = 0; i < windStreakCount; i++) {
      windStreaks.push([
        (weatherFxRng.next() - 0.5) * 52,
        0.3 + weatherFxRng.next() * 9,
        (weatherFxRng.next() - 0.5) * 52,
      ]);
    }
    const windGeo = new THREE.BufferGeometry();
    windGeo.setAttribute('position', new THREE.BufferAttribute(windStreakPositions, 3));
    const windMat = new THREE.LineBasicMaterial({
      color: 0xcfc4ac,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const windMesh = new THREE.LineSegments(windGeo, windMat);
    windMesh.frustumCulled = false;
    windMesh.visible = false;
    scene.add(windMesh);

    const resetWeatherAndTransientVfx = (seedVal: number, stateX: number, stateZ: number) => {
      weatherFxRng = createSeededRng(seedVal);
      for (let i = 0; i < rainCount; i++) {
        rainDrops[i][0] = (weatherFxRng.next() - 0.5) * 46;
        rainDrops[i][1] = weatherFxRng.next() * 22;
        rainDrops[i][2] = (weatherFxRng.next() - 0.5) * 46;
      }
      for (let i = 0; i < snowCount; i++) {
        snowFlakes[i][0] = (weatherFxRng.next() - 0.5) * 48;
        snowFlakes[i][1] = weatherFxRng.next() * 22;
        snowFlakes[i][2] = (weatherFxRng.next() - 0.5) * 48;
        snowFlakes[i][3] = weatherFxRng.next() * Math.PI * 2;
      }
      for (let i = 0; i < windStreakCount; i++) {
        windStreaks[i][0] = (weatherFxRng.next() - 0.5) * 52;
        windStreaks[i][1] = 0.3 + weatherFxRng.next() * 9;
        windStreaks[i][2] = (weatherFxRng.next() - 0.5) * 52;
      }
      trackCursor = 0;
      lastTrackStampX = stateX;
      lastTrackStampZ = stateZ;
      _trackDummy.position.set(0, -50, 0);
      _trackDummy.scale.set(1, 1, 1);
      _trackDummy.updateMatrix();
      for (let i = 0; i < trackCount; i++) {
        trackInst.setMatrixAt(i, _trackDummy.matrix);
      }
      trackInst.instanceMatrix.needsUpdate = true;
      steamCursor = 0;
      for (let i = 0; i < steamCount; i++) {
        steamLife[i] = 0;
        steamPositions[i * 3 + 1] = -50;
      }
      steamGeo.attributes.position.needsUpdate = true;
      airborne.clear(seedVal);
    };

    // Initialize camera directly in the active initial mode (Driver Cockpit by default)
    const initState = vehicleStateRef.current;
    _carEuler.set(0, initState.yaw, 0);
    _carQuat.setFromEuler(_carEuler);
    if (cameraModeRef.current === 'cockpit') {
      _offsetVec.set(-0.23, 1.44, -0.36).applyQuaternion(_carQuat);
      _lookOffsetVec.set(-0.18, 1.20, 14.0).applyQuaternion(_carQuat);
    } else if (cameraModeRef.current === 'bonnet') {
      _offsetVec.set(0, 1.42, 0.35).applyQuaternion(_carQuat);
      _lookOffsetVec.set(0, 1.15, 16.0).applyQuaternion(_carQuat);
    } else {
      _offsetVec.set(0, 2.45, -6.2).applyQuaternion(_carQuat);
      _lookOffsetVec.set(0, 1.0, 3.2).applyQuaternion(_carQuat);
    }
    camera.position.set(initState.x + _offsetVec.x, initState.y + _offsetVec.y, initState.z + _offsetVec.z);
    _currentLookAt.set(
      initState.x + _lookOffsetVec.x,
      initState.y + _lookOffsetVec.y,
      initState.z + _lookOffsetVec.z
    );
    camera.lookAt(_currentLookAt);

    installHeightFog(scene);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let lastPausedRenderKey = '';
    let prevCanvasW = 0;
    let prevCanvasH = 0;
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      if (w === prevCanvasW && h === prevCanvasH) return;
      prevCanvasW = w;
      prevCanvasH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      lastPausedRenderKey = '';
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => handleResize()) : null;
    resizeObserver?.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    // C-092: the car and the traffic move only in whole fixed ticks, whatever the frame rate.
    const simTicker = createFixedTicker();
    // C-026: main line, timetable and level crossings, stepped on the same ticks.
    const railway = createRailway();
    /** Arthur sees a closed crossing as a barrier across the road, so his lap waits for the train too. */
    const withClosedCrossing = (obstacles: DynamicObstacle[], car: VehicleState): DynamicObstacle[] => {
      const dirZ = roadDirZ(Math.cos(car.yaw));
      const shut = railway.crossings.find(
        (c) => c.closed && crossingHoldSpeed([c], car.x, car.z, dirZ, car.speedMps, 2) !== null
      );
      return shut ? [...obstacles, { x: shut.x, z: shut.z, radius: 4, kind: 'vehicle', restitution: 0 }] : obstacles;
    };
    /** What the crossing keeper has said during this closure, so he says each thing once. */
    let keeperSaid: 'none' | 'hold' | 'ran' = 'none';
    let keeperCursor = 0;
    let badDrivingForTraffic = 0;
    let hornForTraffic = false;
    // C-098: Rapier works out the crashes. Null means the built-in rules: until Rapier has loaded (the car can drive at once,
    // and it takes over between two ticks), if it fails, or with ?contacts=builtin.
    let contactWorld: ContactWorld | null = null;
    let loosePropMeshes: LoosePropMeshes | null = null;
    const contactWorldReady = loadContactWorld(contactEngineFromUrl(window.location.search))
      .then((loaded) => {
        if (!loaded) return;
        if (disposed) return loaded.dispose();
        contactWorld = loaded;
        loosePropMeshes = createLoosePropMeshes(world.getRoadObstructionGroups());
        traffic.setShovable(true);
      })
      .catch((err) => console.warn('Contact engine did not load; the built-in rules stay.', err));
    const dropContactWorld = (err: unknown) => {
      console.warn('Contact engine failed; the built-in rules take over.', err);
      contactWorld = null;
      traffic.setShovable(false);
      loosePropMeshes?.putBack();
    };
    // C-092: the lap count last persisted, and the state object it belongs to (a reset swaps the object).
    let lapSaveState: VehicleState | null = null;
    let lapSaveCount = 0;
    // C-096: frame-time readout (?fps=1 overlay, __oamaruQa.frameStats()).
    const frameStats = new FrameStats(600);
    let lastFpsOverlayPush = 0;
    let prevFrameAt = performance.now();
    const onFrameStatsVisibility = () => {
      frameStats.reset();
      prevFrameAt = performance.now();
    };
    document.addEventListener('visibilitychange', onFrameStatsVisibility);
    let elapsed = 0;
    let lastUiPush = 0;
    let prevCamMode: CameraMode = cameraModeRef.current;
    let autoWeatherTimer = 0;
    let autoRollSeed = 0;
    let lastScoldAt = -10000;
    let actorPenaltyCooldownAt = -10000;
    let lastChatAt = -10000;
    let dialogueExpireAt = 0;
    let dialogueId = 0;
    let sheepSubtitleExpireAt = 0;
    let sheepSubtitleId = 0;
    let prevKiwiGrudgeUi = false;
    let prevLateRaceUi = false;
    let chatCursor = 0;
    let scoldCursor = 0;
    let piperHitCursor = 0;
    let lastHornCount = hornTriggerRef?.current ?? 0;
    let lastPassengerActionCount = passengerActionTriggerRef?.current ?? 0;
    let lastResetCount = resetTriggerRef?.current ?? 0;
    const HOLD_R_RESET_SECONDS = 2.5;
    let holdRSimSec = 0;
    let lastReportedHoldRPct = 0;
    let lastHoldRSessionNonce = holdRSessionNonceRef?.current ?? 0;
    let lastBackfireCount = vehicleStateRef.current.backfireTrigger;
    let prevKickbackWarning = vehicleStateRef.current.crankKickbackWarning;
    let badDrivingMomentum = 0;
    let errandCooldownUntil = 0;
    let lastPassengerBanterAt = -10000;
    let lastFullCarLineAt = -10000;
    let companySpokeAt = -10000;
    // U-078: a driver who talks at the wheel, and whose wheel moves by itself.
    let driverSpokeAt = 0;
    let driverTalkCursor = Math.floor(Math.random() * 1000);
    const passWatch = createPassWatch();
    let wandering = 0;
    /** Whoever was passed answers once the driver has finished, if the car is still near. */
    let answerFrom: DriverId | null = null;
    let companyCursor = 0;
    let dogCallCursor = 0;
    let lastImpactAt = -10000;
    let passengerBanterCursor = 0;
    let autoDropoffDwellSec = 0;
    let passengerNotice: string | null = null;
    let passengerNoticeUntil = 0;
    let prevCoachTipFocusKey: ModelTInstrumentKey | null = null;
    let liveFocusKey: ModelTInstrumentKey | null = null;
    let liveFocusUntil = -1;
    let liveFocusCooldownUntil = -1;
    let prevFocusStepActive = false;
    let prevTourActiveInLoop = false;
    let prevTourStepInLoop = -1;
    let activeSeed = DEFAULT_SIM_SEED;
    let activeMockSpeechAdvance: ((elapsedSec: number) => void) | null = null;
    let speechAuditActive = false;
    // C-162: with ?qa=1&clock=held the street stands still and only stepSim() moves it, so a picture is the same in every run.
    const clockHeld = isBenchPage() || (isQaModeEnabled() && new URLSearchParams(window.location.search).get('clock') === 'held');
    const lightEnvOverrides = {
      cloudCover: null as number | null,
      gasStreetLampsLit: null as boolean | null,
      windowLightsLit: null as boolean | null,
      fogDensity: null as number | null,
      windDirectionDeg: 315,
      frost: 0,
      mud: 0,
      datedEvent: null as string | null,
      lastEnvManualRevision: envManualRevisionRef?.current ?? 0,
    };
    let carStatusExtras = {
      fuel: 1,
      water: 1,
      tyres: [1, 1, 1, 1] as [number, number, number, number],
      damage: 0,
      dust: 0,
      faults: [] as string[],
      hoodUp: false,
    };

    const speakPassengerDialogue = (
      speakerName: string,
      voiceRole: string,
      locationLabel: string,
      text: string,
      interrupt = true,
      speechOpts?: {
        priority?: 'ambient' | 'passenger' | 'interrupt' | 'demo' | 'queue';
        protectDemo?: boolean;
        allowRepeat?: boolean;
      }
    ) => {
      const simNowMs = elapsed * 1000;
      if (voiceRole.toLowerCase() === 'sheep') {
        const { subtitle, mood } = parseSheepSubtitle(say(text, driverRef.current));
        dialogueExpireAt = 0;
        setDialogue(null);
        sheepSubtitleId += 1;
        sheepSubtitleExpireAt = simNowMs + 5400;
        setSheepSubtitle({ id: sheepSubtitleId, text: subtitle });
        audioRef.current.speakStreetLine(subtitle, voiceRole, interrupt, 0.96, {
          priority: 'passenger',
          sheepMood: mood,
          subtitleShown: true,
          allowRepeat: speechOpts?.allowRepeat ?? true,
        });
        return;
      }
      sheepSubtitleExpireAt = 0;
      setSheepSubtitle(null);
      dialogueId += 1;
      dialogueExpireAt = simNowMs + 5400;
      setDialogue({
        id: dialogueId,
        speaker: speakerName,
        location: locationLabel,
        text,
        isScolding: false,
        isPassengerLine: true,
      });
      audioRef.current.speakStreetLine(text, voiceRole, interrupt, 0.96, {
        priority: speechOpts?.priority ?? 'passenger',
        protectDemo: speechOpts?.protectDemo,
        allowRepeat: speechOpts?.allowRepeat ?? true,
        subtitleShown: true,
      });
    };

    const asRider = (id: PassengerId): Rider => ({ id, kind: id === 'sheep' ? 'sheep' : 'person' });
    const nameOfRider = (id: CharacterId) => (isCompany(id) ? companyRow(id).name : getPassengerById(id).shortName);

    // Friends and dogs (company.ts): no destination, so getting in and out is all there is to it.
    const speakForCompany = (id: CompanyId, pool: readonly string[], place: string) => {
      const row = companyRow(id);
      companySpokeAt = elapsed * 1000;
      const line = variedLine(`${id}:getting in and out`, (c) => pool[c % pool.length], companyCursor++);
      speakPassengerDialogue(row.name, row.voiceRole, place, line, true, { priority: 'passenger', allowRepeat: true });
    };
    const partyNames = (id: CompanyId) => partyOf(id).map((one) => companyRow(one).name).join(' and ');
    const boardCompany = (id: CompanyId): boolean => {
      if (!company.board(id)) return false;
      const row = companyRow(id);
      audioRef.current.playPassengerBell(true);
      const names = partyNames(id);
      const key = touchControlsEnabledRef.current ? 'Unload' : 'P';
      passengerNotice =
        id === DOG_IN_FRONT.dog && dogMayRideInFront(driverRef.current, company.boarded())
          ? `${names} is aboard, and may sit in front: ${touchControlsEnabledRef.current ? 'Menu' : 'Esc'}, Passengers.`
          : partyOf(id).length > 1
            ? `${names} are aboard. ${key} sets them down again.`
            : `${names} is aboard. ${key} sets ${names} down again.`;
      passengerNoticeUntil = elapsed * 1000 + 4200;
      speakForCompany(id, row.greeting, company.placeOf(id));
      return true;
    };
    const setDownCompany = (id: CompanyId) => {
      const row = companyRow(id);
      company.setDown(id);
      audioRef.current.playPassengerBell(false);
      passengerNotice = row.kind === 'dog' ? `${row.name} hopped out and is off home.` : `${partyNames(id)} got out here.`;
      passengerNoticeUntil = elapsed * 1000 + 2800;
      speakForCompany(id, row.farewell, 'Getting out');
    };

    const boardPassengerWithDialogue = (
      boarded: PassengerSpec,
      opts: { startLesson: boolean; trialMode?: TrialMode }
    ): boolean => {
      const modeNow = opts.trialMode ?? trialModeRef.current;
      const simNowMs = elapsed * 1000;
      if (!company.roomForFare(asRider(boarded.id))) {
        const last = company.boarded().at(-1);
        passengerNotice = `The car is full. Set down ${last ? partyNames(last) : 'somebody'} first.`;
        passengerNoticeUntil = simNowMs + 3800;
        return false;
      }
      if (!passengers.boardPassenger(boarded, modeNow)) {
        passengerNotice = 'Race Rules: Only Baa-bara rides during the Race!';
        passengerNoticeUntil = simNowMs + 3800;
        return false;
      }
      passengers.update(0.016, elapsed, vehicleStateRef.current, modeNow);
      autoDropoffDwellSec = 0;
      if (!startShieldOpenRef.current) {
        try {
          audioRef.current.init();
        } catch {
          // AudioContext may defer until user gesture
        }
      }
      audioRef.current.playPassengerBell(true);
      if (boarded.id === 'mechanic' && opts.startLesson && vehicleStateRef.current.vehicle === 'model-t') {
        setHasMetArthur(true);
        tourStepIdxRef.current = 0;
        tourActiveRef.current = true;
        setTourStepIdx(0);
        setTourActive(true);
        liveFocusKey = null;
        liveFocusUntil = -1;
        passengerNotice = 'Arthur is aboard! Inspect each control in the Model T lesson.';
        passengerNoticeUntil = simNowMs + 4200;
        lastPassengerBanterAt = simNowMs;
        speakPassengerDialogue(
          boarded.shortName,
          boarded.voiceRole,
          boarded.pickupLabel,
          boarded.greetingLine,
          true,
          { priority: 'demo', protectDemo: true, allowRepeat: true }
        );
        // Queue Step 1 control instruction cleanly right behind Arthur's greeting
        audioRef.current.speakStreetLine(
          ARTHUR_LESSON_STEPS[0].instruction,
          'Mechanic',
          false,
          0.96,
          { priority: 'queue', protectDemo: true, allowRepeat: true, subtitleShown: true }
        );
      } else {
        if (boarded.id !== 'mechanic' && tourActiveRef.current) {
          tourActiveRef.current = false;
          setTourActive(false);
        }
        passengerNotice = `Picked up ${boarded.shortName}! Destination: ${boarded.dropoffLabel}.`;
        passengerNoticeUntil = simNowMs + 4200;
        lastPassengerBanterAt = simNowMs;
        speakPassengerDialogue(
          boarded.shortName,
          boarded.voiceRole,
          boarded.pickupLabel,
          boarded.greetingLine,
          true,
          { priority: 'passenger', allowRepeat: true }
        );
      }
      return true;
    };

    // Reusable Cinema Director Orbit Factory (powers both Main Orbit and independent Recording Orbit)
    const createCinemaDirector = () => {
      let shot: CinemaShotKind = 'roadside-pass';
      let shotStartedAt = 0;
      let shotMinEndAt = 0;
      let shotMaxEndAt = 0;
      let cutIndex = 0;
      let sideSign: 1 | -1 = 1;
      let rivalIdx = 0;
      let quarterAngle = 0.92;
      let wasBehindCounter = 0;
      const fwd = new THREE.Vector2(0, 1);
      const anchor = new THREE.Vector3();
      const target = new THREE.Vector3();

      const pickNextShot = (st: VehicleState, curElapsed: number) => {
        const hasMotion = st.speedMps > 0.75;
        const fx = hasMotion ? st.vx / st.speedMps : Math.sin(st.yaw);
        const fz = hasMotion ? st.vz / st.speedMps : Math.cos(st.yaw);
        fwd.set(fx, fz);
        const rx = -fz;
        const rz = fx;

        const rivals = traffic.getRivalCarStates();
        let bestRivalIdx = -1;
        let bestRivalDist = 46;
        for (let i = 0; i < rivals.length; i++) {
          const rv = rivals[i];
          const d = Math.hypot(st.x - rv.x, st.z - rv.z);
          if (d > 4.0 && d < bestRivalDist) {
            bestRivalDist = d;
            bestRivalIdx = i;
          }
        }

        const cycle: CinemaShotKind[] = [
          'roadside-pass',
          'balcony',
          'rolling-quarter',
          'pedestrian',
          'rival-passenger',
        ];

        let chosen: CinemaShotKind = 'rolling-quarter';
        for (let attempt = 0; attempt < cycle.length; attempt++) {
          const candidate = cycle[(cutIndex + attempt) % cycle.length];
          if (candidate === 'rival-passenger' && bestRivalIdx < 0) continue;
          chosen = candidate;
          cutIndex = (cutIndex + attempt + 1) % cycle.length;
          break;
        }

        sideSign = cutIndex % 2 === 0 ? 1 : -1;
        shotStartedAt = curElapsed;
        wasBehindCounter = 0;

        const tryStaticAnchor = (
          aheadDist: number,
          latDist: number,
          eyeAboveGround: number
        ): boolean => {
          const signs: (1 | -1)[] = [sideSign, (sideSign === 1 ? -1 : 1) as 1 | -1];
          for (let si = 0; si < signs.length; si++) {
            const sgn = signs[si];
            const ax = st.x + fx * aheadDist + rx * latDist * sgn;
            const az = st.z + fz * aheadDist + rz * latDist * sgn;
            const surf = getTerrainHeightAndSurface(ax, az);
            if (surf.surface === 'water') continue;
            const ay = getRenderedGroundHeight(ax, az) + eyeAboveGround;
            const clearNow = isCameraSightClear(ax, ay, az, st.x, st.y + 1.0, st.z, 1.0);
            const midX = st.x + fx * (aheadDist * 0.65);
            const midZ = st.z + fz * (aheadDist * 0.65);
            const clearMid = isCameraSightClear(ax, ay, az, midX, st.y + 1.0, midZ, 1.0);
            if (clearNow && clearMid) {
              anchor.set(ax, ay, az);
              sideSign = sgn;
              return true;
            }
          }
          return false;
        };

        if (chosen === 'rival-passenger' && bestRivalIdx >= 0) {
          shot = 'rival-passenger';
          rivalIdx = bestRivalIdx;
          shotMinEndAt = curElapsed + 2.4;
          shotMaxEndAt = curElapsed + 6.8;
          return;
        }
        if (chosen === 'balcony') {
          const speedLead = Math.min(18, 9.5 + st.speedMps * 1.1);
          if (tryStaticAnchor(speedLead, 7.6, 4.35)) {
            shot = 'balcony';
            shotMinEndAt = curElapsed + 2.2;
            shotMaxEndAt = curElapsed + 6.4;
            return;
          }
        }
        if (chosen === 'pedestrian') {
          const speedLead = Math.min(17, 9.0 + st.speedMps * 1.05);
          if (tryStaticAnchor(speedLead, 6.2, 1.68)) {
            shot = 'pedestrian';
            shotMinEndAt = curElapsed + 2.0;
            shotMaxEndAt = curElapsed + 6.0;
            return;
          }
        }
        if (chosen === 'roadside-pass') {
          const speedLead = Math.min(18, 10.0 + st.speedMps * 1.15);
          if (tryStaticAnchor(speedLead, 4.4, 1.18)) {
            shot = 'roadside-pass';
            shotMinEndAt = curElapsed + 2.0;
            shotMaxEndAt = curElapsed + 6.2;
            return;
          }
        }

        shot = 'rolling-quarter';
        quarterAngle = (0.72 + (cutIndex % 3) * 0.24) * sideSign;
        shotMinEndAt = curElapsed + 3.2;
        shotMaxEndAt = curElapsed + 6.5;
      };

      const stepCamera = (
        cam: THREE.PerspectiveCamera,
        lookAtVec: THREE.Vector3,
        st: VehicleState,
        curElapsed: number,
        dt: number,
        forceSnap = false
      ) => {
        target.set(st.x, st.y + 1.02, st.z);
        let needCut = curElapsed > shotMaxEndAt;
        let targetFov = 46;
        let instantCutMove = forceSnap || curElapsed - shotStartedAt < 0.08;

        const hasVel = st.speedMps > 0.7;
        const curFx = hasVel ? st.vx / st.speedMps : Math.sin(st.yaw);
        const curFz = hasVel ? st.vz / st.speedMps : Math.cos(st.yaw);

        if (shot === 'rival-passenger') {
          const rivals = traffic.getRivalCarStates();
          const rv = rivals[rivalIdx];
          if (!rv) {
            needCut = true;
          } else {
            const rDist = Math.hypot(st.x - rv.x, st.z - rv.z);
            if (rDist > 52 || rDist < 2.2) {
              needCut = true;
            } else {
              const ry = getRenderedGroundHeight(rv.x, rv.z);
              const sinR = Math.sin(rv.yaw);
              const cosR = Math.cos(rv.yaw);
              const px = rv.x + cosR * 0.34 - sinR * 0.15;
              const pz = rv.z - sinR * 0.34 - cosR * 0.15;
              _desiredCamPos.set(px, ry + 1.38, pz);
              if (!isCameraSightClear(px, ry + 1.38, pz, target.x, target.y, target.z, 0.85)) {
                needCut = true;
              }
              const zoomClose = Math.max(0, 1 - rDist / 32);
              targetFov = 48 - zoomClose * 10;
            }
          }
        } else if (shot === 'rolling-quarter') {
          const breathe = Math.sin((curElapsed - shotStartedAt) * 1.15);
          const dist = 4.9 - breathe * 1.05;
          const relAngle = quarterAngle + Math.sin((curElapsed - shotStartedAt) * 0.55) * 0.22;
          const worldAz = Math.atan2(curFx, curFz) + relAngle;
          const h = 1.25 + Math.cos((curElapsed - shotStartedAt) * 0.75) * 0.34;
          _desiredCamPos.set(
            st.x + Math.sin(worldAz) * dist,
            st.y + h,
            st.z + Math.cos(worldAz) * dist
          );
          clampCameraOutsideBuildings(_desiredCamPos, target);
          targetFov = 46 - Math.max(0, breathe) * 6.5;
        } else {
          _desiredCamPos.copy(anchor);
          const toCarX = st.x - anchor.x;
          const toCarZ = st.z - anchor.z;
          const distToCar = Math.hypot(toCarX, toCarZ);
          const pastProgress = toCarX * fwd.x + toCarZ * fwd.y;

          if (shot === 'pedestrian') {
            _desiredCamPos.y += Math.sin(curElapsed * 2.1) * 0.025;
          }

          const passZoom = Math.max(0, 1 - distToCar / 15);
          targetFov = shot === 'balcony' ? 48 - passZoom * 7 : 49 - passZoom * 9.5;

          if (curElapsed > shotMinEndAt) {
            if (pastProgress > 12.5 || distToCar > 25) {
              needCut = true;
            }
            const dirDot = (toCarX * curFx + toCarZ * curFz) / Math.max(0.01, distToCar);
            if (dirDot > 0.93 && pastProgress > 6.5) {
              wasBehindCounter += dt;
              if (wasBehindCounter > 1.1) needCut = true;
            } else {
              wasBehindCounter = 0;
            }
          }
          if (!isCameraSightClear(_desiredCamPos.x, _desiredCamPos.y, _desiredCamPos.z, target.x, target.y, target.z, 0.85)) {
            needCut = true;
          }
        }

        if (needCut) {
          pickNextShot(st, curElapsed);
          instantCutMove = true;
          if (shot === 'rolling-quarter') {
            const worldAz = Math.atan2(curFx, curFz) + quarterAngle;
            _desiredCamPos.set(
              st.x + Math.sin(worldAz) * 5.0,
              st.y + 1.35,
              st.z + Math.cos(worldAz) * 5.0
            );
          } else if (shot === 'rival-passenger') {
            const rv = traffic.getRivalCarStates()[rivalIdx];
            if (rv) {
              const ry = getRenderedGroundHeight(rv.x, rv.z);
              const sinR = Math.sin(rv.yaw);
              const cosR = Math.cos(rv.yaw);
              _desiredCamPos.set(
                rv.x + cosR * 0.34 - sinR * 0.15,
                ry + 1.38,
                rv.z - sinR * 0.34 - cosR * 0.15
              );
            }
          } else {
            _desiredCamPos.copy(anchor);
          }
        }

        clampCameraOutsideBuildings(_desiredCamPos, target);

        if (instantCutMove) {
          cam.position.copy(_desiredCamPos);
          lookAtVec.copy(target);
        } else {
          const camLambda = shot === 'rolling-quarter' ? 7.5 : shot === 'rival-passenger' ? 14 : 18;
          cam.position.x = THREE.MathUtils.damp(cam.position.x, _desiredCamPos.x, camLambda, dt);
          cam.position.y = THREE.MathUtils.damp(cam.position.y, _desiredCamPos.y, camLambda, dt);
          cam.position.z = THREE.MathUtils.damp(cam.position.z, _desiredCamPos.z, camLambda, dt);
          lookAtVec.x = THREE.MathUtils.damp(lookAtVec.x, target.x, 12, dt);
          lookAtVec.y = THREE.MathUtils.damp(lookAtVec.y, target.y, 12, dt);
          lookAtVec.z = THREE.MathUtils.damp(lookAtVec.z, target.z, 12, dt);
        }

        clampCameraOutsideBuildings(cam.position, target);
        cam.lookAt(lookAtVec);

        if (Math.abs(cam.fov - targetFov) > 0.08) {
          cam.fov = THREE.MathUtils.damp(cam.fov, targetFov, instantCutMove ? 18 : 2.8, dt);
          cam.updateProjectionMatrix();
        }
      };

      return { pickNextShot, stepCamera };
    };

    const mainCinema = createCinemaDirector();
    const recCinema = createCinemaDirector();
    let manualOrbitDragging = false;
    let manualOrbitResumeAt = -1;

    const onOrbitDragStart = () => {
      manualOrbitDragging = true;
      manualOrbitResumeAt = elapsed + 7.5;
    };
    const onOrbitDragEnd = () => {
      manualOrbitDragging = false;
      manualOrbitResumeAt = elapsed + 6.5;
    };
    orbitControls.addEventListener('start', onOrbitDragStart);
    orbitControls.addEventListener('end', onOrbitDragEnd);

    // Frame-0 Cinema Orbit placement when Orbit is the initial default mode
    if (cameraModeRef.current === 'orbit') {
      const initSt = vehicleStateRef.current;
      orbitControls.target.set(initSt.x, initSt.y + 1.02, initSt.z);
      _currentLookAt.set(initSt.x, initSt.y + 1.02, initSt.z);
      mainCinema.pickNextShot(initSt, 0);
      camera.position.set(initSt.x + 4.4, initSt.y + 2.1, initSt.z + 3.6);
      clampCameraOutsideBuildings(camera.position, _currentLookAt);
      camera.lookAt(_currentLookAt);
    }

    // Independent Multi-Angle Video Recorder Setup
    const recCamera = new THREE.PerspectiveCamera(56, camera.aspect, 0.12, 520);
    const recCanvas = document.createElement('canvas');
    const recCtx = recCanvas.getContext('2d');
    let mediaRecorder: MediaRecorder | null = null;
    let recordedChunks: BlobPart[] = [];
    let isRecordingActive = false;
    let recordingStartedAtMs = 0;
    let activeRecAngle: CameraMode = recordCameraModeRef.current;
    let lastRecModeInLoop: CameraMode | null = null;
    let lastSavedFilename: string | null = null;
    let lastRecUiPush = 0;
    let displayMediaStream: MediaStream | null = null;

    /** The driver's eyes and the bonnet view belong to the car, each camera by itself (mountedCamera.ts). */
    const mounts = new Map([camera, recCamera].map((c) => [c, createMountedCamera()]));

    const updateStandardCameraPose = (
      targetCam: THREE.PerspectiveCamera,
      lookVec: THREE.Vector3,
      modeToUse: Exclude<CameraMode, 'orbit'>,
      st: VehicleState,
      dt: number,
      snap = false,
      occupantMode: 'player-driver' | 'arthur-driver' | 'handover' = 'player-driver',
      handoverT = 0,
      headYaw = 0,
      headPitch = 0
    ) => {
      // Horizon-stabilized camera orientation: chase keeps pure heading + gentle terrain pitch so kerb/obstacle jitters never shake the 6.7m boom
      if (modeToUse === 'chase') {
        _camCarEuler.set(st.pitch * 0.22, st.yaw, 0, 'YXZ');
      } else if (modeToUse === 'bonnet') {
        _camCarEuler.set(st.pitch * 0.35, st.yaw, st.roll * 0.2, 'YXZ');
      } else {
        _camCarEuler.set(st.pitch * 0.55, st.yaw, st.roll * 0.35, 'YXZ');
      }
      _carQuat.setFromEuler(_camCarEuler);
      const camAspect = Number.isFinite(targetCam.aspect) && targetCam.aspect > 0.1 ? targetCam.aspect : 1;
      const portraitFactor = THREE.MathUtils.clamp((1.0 - camAspect) / 0.5, 0, 1);

      if (modeToUse === 'cockpit') {
        if (occupantMode === 'handover') {
          // The player's own way round the car (seatSwap.ts), at eye height: out of the back seat first, onto the driver's eye
          // (DRIVER_POSTURE) last, so neither cut jumps. Looks at the car while walking, down the road once seated.
          const walker = playerOnFoot(handoverT);
          const seated = handoverT < 0.5 ? LESSON_EYE : _seatEye.copy(modelT.driverRig.skinned?.eyeInCab ?? DRIVER_POSTURE.eye).add(modelT.cab.position);
          const up = THREE.MathUtils.smoothstep(Math.min(handoverT, 1 - handoverT), 0, 0.18); // 0 seated, 1 on foot
          const ex = THREE.MathUtils.lerp(seated.x, walker.x, up);
          const ey = THREE.MathUtils.lerp(seated.y, 1.6, up);
          const ez = THREE.MathUtils.lerp(seated.z, walker.z, up);
          const lx = THREE.MathUtils.lerp(handoverT < 0.5 ? 0 : -0.18, 0, up);
          const ly = THREE.MathUtils.lerp(1.2, 1.05, up);
          const lz = THREE.MathUtils.lerp(14, 0.2, up);
          _offsetVec.set(ex, ey, ez).applyQuaternion(_carQuat);
          _lookOffsetVec.set(lx, ly, lz).applyQuaternion(_carQuat);
        } else {
          // Player driving: the skinned driver's own eye (driverRig.ts DRIVER_POSTURE), so the camera sits in the
          // head the body shows from outside; the fixed eye only while the Blender figure is still loading.
          const driver = modelT.driverRig.skinned;
          if (occupantMode === 'arthur-driver') _offsetVec.copy(LESSON_EYE);
          else {
            if (driver) driver.eyeAt(headPitch, headYaw, _offsetVec); // nods forward when he looks down (U-064)
            else _offsetVec.copy(DRIVER_POSTURE.eye);
            _offsetVec.add(modelT.cab.position);
          }
          _headLookEuler.set(-headPitch, headYaw, 0, 'YXZ');
          // Resting gaze 4 degrees down (was 1): the road stays in the upper two thirds and the hands on the rim are
          // in view (U-057 round 3).
          _headDirVec.set(0, -1.0, 14.0).applyEuler(_headLookEuler);
          _headDirVec.applyQuaternion(_carQuat);
        }
      } else if (modeToUse === 'bonnet') {
        _offsetVec.copy(vehicleRig.body().bonnetEye);
        _headLookEuler.set(-headPitch, headYaw, 0, 'YXZ');
        _headDirVec.set(0, -0.26, 16.0).applyEuler(_headLookEuler).applyQuaternion(_carQuat);
      } else {
        const speedPullback = Math.min(1.4, st.speedMps * 0.08);
        // Car local +z is the bonnet, the same forward physics uses
        // (yaw 0 keeps local +z on world +z). Chase sits on local −z
        // and looks toward local +z; lookAt then aims the camera's own −z.
        // For narrow portrait viewports, elevate/pull back, lift aim pitch, and
        // widen vertical FOV proportionally so >=40 m road ahead is visible above the lower-third car.
        const { up, back } = vehicleRig.body().chase;
        const camY = 2.05 + up + speedPullback * 0.18 + portraitFactor * 1.15;
        const camBack = 6.7 + back + speedPullback + portraitFactor * 2.2;
        const lookY = 0.92 + up * 0.5 + portraitFactor * 2.05;
        const lookAhead = 4.4 + portraitFactor * 14.6;
        if (Math.abs(headYaw) > 0.0005 || Math.abs(headPitch) > 0.0005) {
          const pivotY = 1.12;
          _headLookEuler.set(-headPitch * 0.48, headYaw, 0, 'YXZ');
          _offsetVec.set(0, camY - pivotY, -camBack).applyEuler(_headLookEuler);
          _offsetVec.y += pivotY;
          _lookOffsetVec.set(0, lookY - pivotY, lookAhead).applyEuler(_headLookEuler);
          _lookOffsetVec.y += pivotY;
          _offsetVec.applyQuaternion(_carQuat);
          _lookOffsetVec.applyQuaternion(_carQuat);
        } else {
          _offsetVec.set(0, camY, -camBack).applyQuaternion(_carQuat);
          _lookOffsetVec.set(0, lookY, lookAhead).applyQuaternion(_carQuat);
        }
      }

      const isHandover = modeToUse === 'cockpit' && occupantMode === 'handover';
      const onTheCar = modeToUse === 'bonnet' || (modeToUse === 'cockpit' && !isHandover);
      if (!snap && st.skidIntensity > 0.15) {
        const skidShakeAmp = Math.min(0.012, (st.skidIntensity - 0.15) * 0.014);
        const tShake = elapsed * 1000;
        _shakeVec.set(Math.sin(tShake * 0.047), Math.cos(tShake * 0.061) * 0.75, 0).multiplyScalar(skidShakeAmp);
        _offsetVec.add(_shakeVec);
        // What is looked at shakes about half as much.
        _lookOffsetVec.addScaledVector(_shakeVec, 0.55);
        _headDirVec.addScaledVector(_shakeVec, -0.45);
      }
      const mount = mounts.get(targetCam)!;
      if (onTheCar) mount.hold(targetCam, lookVec, modelT.root, _offsetVec, _headDirVec, dt, snap);
      else {
        mount.leave();
        _desiredCamPos.set(st.x + _offsetVec.x, Math.max(st.y + 0.5, st.y + _offsetVec.y), st.z + _offsetVec.z);
        _desiredLookAt.set(st.x + _lookOffsetVec.x, st.y + _lookOffsetVec.y, st.z + _lookOffsetVec.z);
        clampCameraOutsideBuildings(_desiredCamPos, _desiredLookAt);
        if (snap) {
          targetCam.position.copy(_desiredCamPos);
          lookVec.copy(_desiredLookAt);
        } else {
          const orbited = modeToUse === 'chase' && (Math.abs(headYaw) > 0.015 || Math.abs(headPitch) > 0.015);
          const posLambda = isHandover ? 11 : orbited ? 14 : 7.5;
          const lookLambda = isHandover ? 11 : orbited ? 15 : 9.5;
          targetCam.position.x = THREE.MathUtils.damp(targetCam.position.x, _desiredCamPos.x, posLambda, dt);
          targetCam.position.y = THREE.MathUtils.damp(targetCam.position.y, _desiredCamPos.y, posLambda, dt);
          targetCam.position.z = THREE.MathUtils.damp(targetCam.position.z, _desiredCamPos.z, posLambda, dt);
          clampCameraOutsideBuildings(targetCam.position, _desiredLookAt);
          lookVec.x = THREE.MathUtils.damp(lookVec.x, _desiredLookAt.x, lookLambda, dt);
          lookVec.y = THREE.MathUtils.damp(lookVec.y, _desiredLookAt.y, lookLambda, dt);
          lookVec.z = THREE.MathUtils.damp(lookVec.z, _desiredLookAt.z, lookLambda, dt);
        }
      }

      targetCam.lookAt(lookVec);
      const targetFov =
        modeToUse === 'cockpit'
          ? DRIVER_POSTURE.lens.fov + portraitFactor * DRIVER_POSTURE.lens.portrait
          : modeToUse === 'bonnet'
            ? 52 + portraitFactor * 12
            : 50 + Math.min(3, st.speedMph * 0.06) + portraitFactor * 15;
      if (snap || Math.abs(targetCam.fov - targetFov) > 0.05) {
        targetCam.fov = snap || Math.abs(targetCam.fov - targetFov) > 4
          ? targetFov
          : THREE.MathUtils.damp(targetCam.fov, targetFov, 8, dt);
        targetCam.updateProjectionMatrix();
      }
    };

    const syncRecCanvasSize = () => {
      const srcW = Math.max(2, canvas.width || container.clientWidth);
      const srcH = Math.max(2, canvas.height || container.clientHeight);
      const maxH = isSoftwareGl ? 480 : 720;
      const targetH = Math.max(240, Math.min(srcH, maxH)) & ~1;
      const targetW = Math.max(320, Math.round((targetH * srcW) / srcH)) & ~1;
      if (recCanvas.width !== targetW || recCanvas.height !== targetH) {
        recCanvas.width = targetW;
        recCanvas.height = targetH;
      }
    };

    const stopRecordingInternal = () => {
      if (!isRecordingActive && !mediaRecorder && !displayMediaStream) return;
      isRecordingActive = false;
      // Stop system audio capture stream (getDisplayMedia)
      if (displayMediaStream) {
        displayMediaStream.getTracks().forEach((t) => t.stop());
        displayMediaStream = null;
      }
      try {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
      } catch {
        mediaRecorder = null;
        onRecordingStateRef.current({
          isRecording: false,
          elapsedSec: 0,
          recordedMode: activeRecAngle,
          error: null,
          lastSavedFilename,
        });
      }
    };

    const startRecordingInternal = async () => {
      if (isRecordingActive) return;
      if (typeof MediaRecorder === 'undefined' || typeof recCanvas.captureStream !== 'function' || !recCtx) {
        onRecordingStateRef.current({
          isRecording: false,
          elapsedSec: 0,
          recordedMode: recordCameraModeRef.current,
          error: 'Video recording is not supported in this browser.',
          lastSavedFilename,
        });
        return;
      }

      syncRecCanvasSize();
      activeRecAngle = recordCameraModeRef.current;
      lastRecModeInLoop = null;
      const st = vehicleStateRef.current;
      if (activeRecAngle === 'orbit') {
        recCinema.pickNextShot(st, elapsed);
        recCinema.stepCamera(recCamera, _recLookAt, st, elapsed, 0.016, true);
      } else {
        updateStandardCameraPose(recCamera, _recLookAt, activeRecAngle, st, 0.016, true);
      }

      const fps = isSoftwareGl ? 15 : 30;
      const videoStream = recCanvas.captureStream(fps);
      const audioStream = audioRef.current.getRecordingAudioStream();
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (audioStream) {
        audioStream.getAudioTracks().forEach((t) => tracks.push(t));
      }
      // Capture system/tab audio so Web Speech API dialogue (speakStreetLine)
      // and all system sounds are included in the recording, not just Web Audio API nodes.
      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: false });
        displayStream.getAudioTracks().forEach((t) => tracks.push(t));
        displayMediaStream = displayStream;
      } catch {
        // User denied permission or browser doesn't support system audio capture.
        // Recording continues with Web Audio API audio only.
      }
      const combinedStream = new MediaStream(tracks);

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ];
      let chosenMime = '';
      for (const mime of mimeCandidates) {
        if (MediaRecorder.isTypeSupported(mime)) {
          chosenMime = mime;
          break;
        }
      }

      try {
        recordedChunks = [];
        const recorder = chosenMime
          ? new MediaRecorder(combinedStream, { mimeType: chosenMime, videoBitsPerSecond: 3_500_000 })
          : new MediaRecorder(combinedStream);
        const angleAtStop = activeRecAngle;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordedChunks.push(ev.data);
          }
        };

        recorder.onstop = () => {
          const mimeOut = recorder.mimeType || chosenMime || 'video/webm';
          const ext = mimeOut.includes('mp4') ? 'mp4' : 'webm';
          const blob = new Blob(recordedChunks, { type: mimeOut });
          recordedChunks = [];
          videoStream.getTracks().forEach((t) => t.stop());
          if (blob.size > 0) {
            const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const filename = `oamaru-1914-${angleAtStop}-${stamp}.${ext}`;
            lastSavedFilename = filename;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          }
          mediaRecorder = null;
          isRecordingActive = false;
          onRecordingStateRef.current({
            isRecording: false,
            elapsedSec: 0,
            recordedMode: angleAtStop,
            error: null,
            lastSavedFilename,
          });
        };

        recorder.onerror = () => {
          mediaRecorder = null;
          isRecordingActive = false;
          onRecordingStateRef.current({
            isRecording: false,
            elapsedSec: 0,
            recordedMode: angleAtStop,
            error: 'Recording interrupted by browser media encoder.',
            lastSavedFilename,
          });
        };

        mediaRecorder = recorder;
        isRecordingActive = true;
        recordingStartedAtMs = performance.now();
        recorder.start(250);
        onRecordingStateRef.current({
          isRecording: true,
          elapsedSec: 0,
          recordedMode: activeRecAngle,
          error: null,
          lastSavedFilename,
        });
      } catch {
        mediaRecorder = null;
        isRecordingActive = false;
        onRecordingStateRef.current({
          isRecording: false,
          elapsedSec: 0,
          recordedMode: activeRecAngle,
          error: 'Could not start browser video recorder.',
          lastSavedFilename,
        });
      }
    };

    const captureSnapshotInternal = () => {
      if (disposed) return;
      const st = vehicleStateRef.current;
      const envNow = envRef.current;

      // Render active viewport camera synchronously so buffer is populated regardless of preserveDrawingBuffer
      sky.dome.position.copy(camera.position);
      renderer.render(scene, camera);

      const srcW = Math.max(1, canvas.width);
      const srcH = Math.max(1, canvas.height);
      const outW = Math.min(1440, Math.max(840, srcW));
      const outH = Math.round(outW * (srcH / srcW));
      const pad = 32;
      const footerH = 88;

      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = outW + pad * 2;
      snapCanvas.height = outH + pad + footerH;
      const ctx2 = snapCanvas.getContext('2d');
      if (!ctx2) return;

      // Archival 1914 cream postcard mat
      ctx2.fillStyle = '#f2ead9';
      ctx2.fillRect(0, 0, snapCanvas.width, snapCanvas.height);

      // Draw rendered 3D scene with subtle warm period toning
      ctx2.save();
      ctx2.filter = 'sepia(0.14) contrast(1.04) saturate(0.94)';
      ctx2.drawImage(canvas, pad, pad, outW, outH);
      ctx2.restore();

      // Thin archival ink rule framing photograph
      ctx2.strokeStyle = '#6f5d43';
      ctx2.lineWidth = 2;
      ctx2.strokeRect(pad - 1, pad - 1, outW + 2, outH + 2);
      ctx2.strokeStyle = 'rgba(111, 93, 67, 0.32)';
      ctx2.lineWidth = 1;
      ctx2.strokeRect(10, 10, snapCanvas.width - 20, snapCanvas.height - 20);

      // Nearest historical building or landmark caption
      let captionTitle = 'Victorian Whitestone Precinct';
      let captionSub = 'Harbour & Thames Streets, Oamaru';
      const activeFocus =
        st.focusLandmark &&
        Math.hypot(st.x - st.focusLandmark.originX, st.z - st.focusLandmark.originZ) <= 20
          ? st.focusLandmark
          : null;
      if (activeFocus) {
        captionTitle = activeFocus.yearBuilt
          ? `${activeFocus.landmark.name} (${activeFocus.yearBuilt})`
          : activeFocus.landmark.name;
        captionSub = activeFocus.landmark.subtitle;
      } else {
        let bestDist = 52;
        for (const b of OAMARU_HISTORICAL_BUILDINGS) {
          const d = Math.hypot(st.x - b.x, st.z - b.z);
          if (d < bestDist) {
            bestDist = d;
            captionTitle = `${b.name} (${b.yearBuilt})`;
            captionSub = b.streetLocation;
          }
        }
        if (bestDist >= 52) {
          let bestLmDist = 9999;
          for (const lm of OAMARU_LANDMARKS) {
            const d = Math.hypot(st.x - lm.x, st.z - lm.z);
            if (d < bestLmDist) {
              bestLmDist = d;
              captionTitle = lm.name;
              captionSub = lm.subtitle;
            }
          }
        }
      }

      const weatherLabel =
        envNow.weather === 'rainy'
          ? 'Coastal Rain'
          : envNow.weather === 'snowy'
            ? 'Winter Snow'
            : envNow.weather === 'cloudy'
              ? 'Overcast'
              : envNow.weather === 'windy'
                ? "Nor'wester"
                : 'Clear Sunshine';
      const totalMins = Math.floor((((envNow.timeHour % 24) + 24) % 24) * 60);
      const clockStr = `${String(Math.floor(totalMins / 60)).padStart(2, '0')}:${String(totalMins % 60).padStart(2, '0')}`;

      const textTop = pad + outH + 26;
      ctx2.fillStyle = '#2d2418';
      ctx2.font = 'bold 18px Georgia, serif';
      ctx2.fillText(`OAMARU, 1914 — ${captionTitle}`, pad, textTop);

      ctx2.fillStyle = '#5c4d39';
      ctx2.font = '13px Georgia, serif';
      ctx2.fillText(captionSub, pad, textTop + 23);

      ctx2.textAlign = 'right';
      ctx2.fillStyle = '#3d3121';
      ctx2.font = 'bold 13px monospace';
      ctx2.fillText(
        `${envNow.dateLabel}, 1914 · ${clockStr} · ${weatherLabel}`,
        snapCanvas.width - pad,
        textTop
      );
      ctx2.fillStyle = '#6f5d43';
      ctx2.font = '12px monospace';
      ctx2.fillText(
        `${st.vehicle === 'model-t' ? '1914 Ford Model T Touring' : VEHICLE_SPECS[st.vehicle].name} · ${Math.round(st.speedMph)} mph · ${st.gear} Gear`,
        snapCanvas.width - pad,
        textTop + 23
      );

      const slug = captionTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 28);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `oamaru-1914-${slug || 'postcard'}-${stamp}.png`;

      snapCanvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }, 'image/png');

      audioRef.current.playPassengerBell(true);
      setSnapshotToast(`Saved 1914 postcard: ${captionTitle}`);
      if (snapshotTimerRef.current !== null) window.clearTimeout(snapshotTimerRef.current);
      snapshotTimerRef.current = window.setTimeout(() => setSnapshotToast(null), 3600);
    };

    recorderControlRef.current = {
      start: startRecordingInternal,
      stop: stopRecordingInternal,
      captureSnapshot: captureSnapshotInternal,
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const startedAt = performance.now();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED && performance.now() - startedAt < 2500) {
          frameId = requestAnimationFrame(poll);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 140);
        }
      };
      frameId = requestAnimationFrame(poll);
    };

    let lastRaceGridTrigger = -1;
    let racePhase: RacePhase = 'idle';
    let countdownSec = 0;
    let lastCountdownInt = 0;
    let goBannerSec = 0;
    let prevRaceLapCount = vehicleStateRef.current.lapCount;

    const arthurTour = createArthurTourController();
    // QA: ring buffer of everything the player's car touched (read via __oamaruQa.contactLog())
    const contactLog: Array<{
      t: number;
      obsIndex: number;
      kind: string;
      actorType: string | null;
      actorIdx: number | null;
      x: number;
      z: number;
      speedMph: number;
      inbound: number;
      tourActive: boolean;
    }> = [];
    // C-102: ring buffer of static solids the car hit (world boxes, blockade drays, poles, the world edge).
    // Static hits never appeared in contactLog, so an invisible wall left no trace (read via __oamaruQa.staticContactLog()).
    const staticContactLog: Array<{ t: number; label: string; x: number; z: number; speedLostMph: number; speedMph: number }> = [];
    let lastStaticContactSeq = vehicleStateRef.current.staticContactSeq ?? 0;
    let lastArthurTourTrigger = 0;
    let lastArthurTourCancel = 0;
    let prevArthurTourHudKey = '';
    let headLookTargetYaw = 0;
    let headLookTargetPitch = 0;
    let headLookYaw = 0;
    let headLookPitch = 0;
    let lastLookSideSign = 1;
    let lastRecentreNonce = headLookInputRef?.current.recentreNonce ?? 0;

    let mouseLookActive = false;
    let mouseLookBtn = -1;
    let lastMouseX = 0;
    let lastMouseY = 0;
    let hasLastMousePos = false;
    let prevPointerLocked = false;
    let skipLockEntrySpike = false;
    let touchLookPointerId: number | null = null;
    let lastTouchX = 0;
    let lastTouchY = 0;
    let lastTapDownAt = 0;
    let lastTapUpAt = 0;
    let tapDownX = 0;
    let tapDownY = 0;
    let gamepadLookActive = false;
    let gyroBaseAlpha: number | null = null;
    let gyroBaseBeta: number | null = null;
    let gyroYawOffset = 0;
    let gyroPitchOffset = 0;

    const canFreeLookCamera = () =>
      cameraModeRef.current !== 'orbit' &&
      !startShieldOpenRef.current &&
      !gamePausedRef.current;

    const HEAD_LOOK_MAX_PITCH = 0.61; // 35 deg limit (0.6108 rad -> strictly <= 0.61)

    const clearMouseLookFallbackHint = () => {
      if (mouseLookFallbackHintTimerRef.current !== null) {
        window.clearTimeout(mouseLookFallbackHintTimerRef.current);
        mouseLookFallbackHintTimerRef.current = null;
      }
      setMouseLookFallbackHintVisible(false);
    };

    const triggerMouseLookFallbackHint = () => {
      if (!headLookInputRef?.current.mouseLookLocked || touchControlsEnabledRef.current) return;
      if (!canFreeLookCamera()) return;
      shownMouseLookFallbackHintRef.current = true;
      setMouseLookFallbackHintVisible(true);
      if (mouseLookFallbackHintTimerRef.current !== null) {
        window.clearTimeout(mouseLookFallbackHintTimerRef.current);
      }
      mouseLookFallbackHintTimerRef.current = window.setTimeout(() => {
        setMouseLookFallbackHintVisible(false);
        mouseLookFallbackHintTimerRef.current = null;
      }, 6000);
    };

    const releaseMouseLook = (forceExitLock = false) => {
      mouseLookActive = false;
      mouseLookBtn = -1;
      const keepHoldFreeLock = !forceExitLock && Boolean(headLookInputRef?.current.mouseLookLocked);
      if (!keepHoldFreeLock && document.pointerLockElement === canvas) {
        void exitPointerLockSafe();
      }
    };

    const handleHeadContextMenu = (e: MouseEvent) => {
      if (canFreeLookCamera()) {
        e.preventDefault();
      }
    };

    const handleHeadMouseDown = (e: MouseEvent) => {
      if (!canFreeLookCamera()) return;
      // 13 Dec playtest (U-052): right-drag is awkward on a Mac trackpad or Magic Mouse, so Alt/Option or
      // Ctrl + left-drag also holds head-look.
      const modifierLeftDrag = e.button === 0 && (e.altKey || e.ctrlKey);
      if (e.button === 2 || e.button === 1 || modifierLeftDrag) {
        e.preventDefault();
        mouseLookActive = true;
        mouseLookBtn = e.button;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        hasLastMousePos = true;
        void requestPointerLockSafe(canvas);
      } else if (
        e.button === 0 &&
        headLookInputRef?.current.mouseLookLocked &&
        document.pointerLockElement !== canvas
      ) {
        void requestPointerLockSafe(canvas, () => {
          if (headLookInputRef?.current.mouseLookLocked && canFreeLookCamera()) {
            triggerMouseLookFallbackHint();
          }
        });
      }
    };

    const handleHeadMouseMove = (e: MouseEvent) => {
      const holdFree = Boolean(headLookInputRef?.current.mouseLookLocked);
      const isLooking = mouseLookActive || holdFree;
      if (!isLooking) {
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        hasLastMousePos = true;
        return;
      }
      if (!canFreeLookCamera()) {
        if (mouseLookActive) releaseMouseLook();
        if (holdFree && cameraModeRef.current === 'orbit') {
          onMouseLookLockChangeRef.current?.(false);
        }
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        hasLastMousePos = true;
        return;
      }
      const locked = document.pointerLockElement === canvas;
      if (locked && skipLockEntrySpike) {
        skipLockEntrySpike = false;
        if (Math.hypot(e.movementX, e.movementY) > 120) {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          hasLastMousePos = true;
          return;
        }
      }
      if (locked && mouseLookActive && !holdFree && e.buttons === 0) {
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        hasLastMousePos = true;
        return;
      }
      let dx = 0;
      let dy = 0;
      if (locked) {
        dx = e.movementX;
        dy = e.movementY;
      } else if (hasLastMousePos) {
        dx = e.clientX - lastMouseX;
        dy = e.clientY - lastMouseY;
      } else if (e.movementX !== 0 || e.movementY !== 0) {
        dx = e.movementX;
        dy = e.movementY;
      }
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      hasLastMousePos = true;
      if (dx === 0 && dy === 0) return;
      applyMouseLookDelta(dx, dy);
    };

    const applyMouseLookDelta = (dx: number, dy: number): boolean => {
      if (!canFreeLookCamera()) return false;
      if (dx === 0 && dy === 0) return true;
      headLookTargetYaw = THREE.MathUtils.clamp(headLookTargetYaw - dx * 0.0046, -1.83, 1.83);
      headLookTargetPitch = THREE.MathUtils.clamp(
        headLookTargetPitch - dy * 0.0040,
        -HEAD_LOOK_MAX_PITCH,
        HEAD_LOOK_MAX_PITCH
      );
      if (Math.abs(headLookTargetYaw) > 0.08) {
        lastLookSideSign = headLookTargetYaw >= 0 ? 1 : -1;
      }
      return true;
    };

    const handleHeadMouseUp = (e: MouseEvent) => {
      if (!mouseLookActive) return;
      if (e.button === mouseLookBtn || e.buttons === 0) {
        releaseMouseLook();
      }
    };

    const handlePointerLockChange = () => {
      const nowLocked = document.pointerLockElement === canvas;
      if (nowLocked && !prevPointerLocked) {
        skipLockEntrySpike = true;
        clearMouseLookFallbackHint();
      }
      if (prevPointerLocked && !nowLocked) {
        skipLockEntrySpike = false;
        if (mouseLookActive) releaseMouseLook(true);
        if (
          headLookInputRef?.current.mouseLookLocked &&
          !gamePausedRef.current &&
          !startShieldOpenRef.current
        ) {
          onMouseLookLockChangeRef.current?.(false, true);
        }
      }
      prevPointerLocked = nowLocked;
    };

    const handlePointerLockError = () => {
      if (headLookInputRef?.current.mouseLookLocked && canFreeLookCamera()) {
        triggerMouseLookFallbackHint();
      }
    };

    const handlePointerLockRefused = () => {
      if (headLookInputRef?.current.mouseLookLocked && canFreeLookCamera()) {
        triggerMouseLookFallbackHint();
      }
    };

    const handleTouchLookDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || !canFreeLookCamera() || touchLookPointerId !== null) return;
      touchLookPointerId = e.pointerId;
      lastTouchX = e.clientX;
      lastTouchY = e.clientY;
      lastTapDownAt = performance.now();
      tapDownX = e.clientX;
      tapDownY = e.clientY;
      try {
        canvas.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore pointer capture failure
      }
    };

    const handleTouchLookMove = (e: PointerEvent) => {
      if (e.pointerId !== touchLookPointerId) return;
      if (!canFreeLookCamera()) {
        touchLookPointerId = null;
        return;
      }
      const dx = e.clientX - lastTouchX;
      const dy = e.clientY - lastTouchY;
      lastTouchX = e.clientX;
      lastTouchY = e.clientY;
      headLookTargetYaw = THREE.MathUtils.clamp(headLookTargetYaw - dx * 0.0052, -1.83, 1.83);
      headLookTargetPitch = THREE.MathUtils.clamp(
        headLookTargetPitch - dy * 0.0044,
        -HEAD_LOOK_MAX_PITCH,
        HEAD_LOOK_MAX_PITCH
      );
      if (Math.abs(headLookTargetYaw) > 0.08) {
        lastLookSideSign = headLookTargetYaw >= 0 ? 1 : -1;
      }
    };

    const handleTouchLookUp = (e: PointerEvent) => {
      if (e.pointerId !== touchLookPointerId) return;
      const nowMs = performance.now();
      const wasTap = nowMs - lastTapDownAt < 260 && Math.hypot(e.clientX - tapDownX, e.clientY - tapDownY) < 18;
      if (wasTap) {
        if (nowMs - lastTapUpAt < 300) {
          headLookTargetYaw = 0;
          headLookTargetPitch = 0;
          gyroBaseAlpha = null;
          gyroBaseBeta = null;
          lastTapUpAt = 0;
        } else {
          lastTapUpAt = nowMs;
        }
      }
      touchLookPointerId = null;
    };

    const handleDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (!headLookInputRef?.current.gyroEnabled || !canFreeLookCamera()) {
        gyroBaseAlpha = null;
        gyroBaseBeta = null;
        gyroYawOffset = 0;
        gyroPitchOffset = 0;
        return;
      }
      if (e.alpha === null || e.beta === null) return;
      if (gyroBaseAlpha === null || gyroBaseBeta === null) {
        gyroBaseAlpha = e.alpha;
        gyroBaseBeta = e.beta;
        return;
      }
      let dAlpha = e.alpha - gyroBaseAlpha;
      if (dAlpha > 180) dAlpha -= 360;
      if (dAlpha < -180) dAlpha += 360;
      const dBeta = e.beta - gyroBaseBeta;
      gyroYawOffset = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(dAlpha), -1.83, 1.83);
      gyroPitchOffset = THREE.MathUtils.clamp(
        THREE.MathUtils.degToRad(dBeta),
        -HEAD_LOOK_MAX_PITCH,
        HEAD_LOOK_MAX_PITCH
      );
    };

    const handleHeadLookBlur = () => {
      releaseMouseLook();
      touchLookPointerId = null;
      gamepadLookActive = false;
    };

    canvas.addEventListener('contextmenu', handleHeadContextMenu);
    canvas.addEventListener('mousedown', handleHeadMouseDown);
    window.addEventListener('mousemove', handleHeadMouseMove);
    window.addEventListener('mouseup', handleHeadMouseUp);
    window.addEventListener('blur', handleHeadLookBlur);
    document.addEventListener('pointerlockchange', handlePointerLockChange);
    document.addEventListener('pointerlockerror', handlePointerLockError);
    window.addEventListener('oamaru-pointerlock-refused', handlePointerLockRefused);
    canvas.addEventListener('pointerdown', handleTouchLookDown);
    canvas.addEventListener('pointermove', handleTouchLookMove);
    canvas.addEventListener('pointerup', handleTouchLookUp);
    canvas.addEventListener('pointercancel', handleTouchLookUp);
    window.addEventListener('deviceorientation', handleDeviceOrientation);

    const cleanupOamaruQa = installOamaruQa(() => ({
      captureState: () => captureStateImpl(),
      /** C-098: which contact engine is running, once it has loaded, and right now; its own state for replays; the props it has moved. */
      contactEngine: async () => {
        await contactWorldReady;
        return contactWorld?.id ?? 'builtin';
      },
      contactEngineNow: () => contactWorld?.id ?? 'builtin',
      contactCapture: () => contactWorld?.capture() ?? null,
      contactRestore: (saved: unknown) => contactWorld?.restore(saved),
      looseProps: () => contactWorld?.loosePropPoses().filter((p) => p.moved).map((p) => ({ ...p })) ?? [],
      applyState: (state: unknown) => applyStateImpl(state),
      stepSim: (steps: number, stepDt = 1 / 60) => stepSimImpl(steps, stepDt),
      look: (dx: number, dy: number) => {
        const holdFree = Boolean(headLookInputRef?.current.mouseLookLocked);
        const isLooking = mouseLookActive || holdFree;
        if (!isLooking || !applyMouseLookDelta(Number(dx) || 0, Number(dy) || 0)) {
          return {
            ok: false,
            yaw: Number(headLookYaw.toFixed(4)),
            pitch: Number(headLookPitch.toFixed(4)),
            targetYaw: Number(headLookTargetYaw.toFixed(4)),
            targetPitch: Number(headLookTargetPitch.toFixed(4)),
          };
        }
        return {
          ok: true,
          yaw: Number(headLookYaw.toFixed(4)),
          pitch: Number(headLookPitch.toFixed(4)),
          targetYaw: Number(headLookTargetYaw.toFixed(4)),
          targetPitch: Number(headLookTargetPitch.toFixed(4)),
        };
      },
      loadScenario: async (idOrState: unknown) => loadScenarioImpl(idOrState),
      knockPiperForQa: async () => loadScenarioImpl('piper-knockdown'),
      listScenarios: async () => listScenariosImpl(),
      speechAudit: async (opts?: { scenario?: string; repeats?: number }) => speechAuditImpl(opts),
      diffState: (a: unknown, b?: unknown, opts?: GameStateDiffOptions): GameStateDiffResult =>
        diffGameStates(a, b === undefined ? captureStateImpl() : b, opts),
      raceHealth: () => traffic.getRaceHealth(),
      frameStats: () => frameStats.summary(),
      // C-116: draw calls and memory of the last rendered frame, for tools/visual/refshots.mjs budgets.
      renderInfo: () => ({
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs?.length ?? 0,
        softwareGl: isSoftwareGl,
        forceFullRender,
        overhaulPoc: world.getOverhaulPocInfo(),
        airborne: airborne.counts(),
        vegetation: world.getVegetationStats(),
        openings: world.getOpeningsStats(),
      }),
      // U-062: the cart horses, their gait and any slide of a planted hoof (tests/smoke.mjs, tools/visual/horseshots.mjs).
      cartHorses: () => traffic.getCartHorseReport(),
      // C-139: the same frame charged draw by draw to kinds of object (tools/visual/refshots.mjs).
      renderBreakdown: () => ({ ...measureRender(renderer, scene, camera), actorsPerTier: distanceTiers.counts(), hiddenActors: distanceTiers.hidden(), figures: traffic.figures.counts() }),
      // The frame as the game draws it, then with every part of every figure and no piece of the town skipped. `forwardM`
      // moves a copy of the camera along its heading, to follow the tiers as if driving in.
      // `tiles: false` leaves the skipping of tiles alone and judges only the figures, at a third of the cost.
      // `whole: ['horse', 'cart']` keeps those layers (figureLayer()) at full detail in the first picture too: what is then left
      // of the difference belongs to the others.
      compareDrawBudget: ({ forwardM = 0, pictures = true, tiles = true, whole = [] as string[] } = {}) => {
        const eye = camera.clone();
        const ahead = eye.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
        eye.position.addScaledVector(ahead, forwardM);
        eye.updateMatrixWorld(true);
        const draw = () => renderer.render(scene, eye);
        distanceTiers.update(eye, whole.length ? (mesh) => whole.includes(figureLayer(mesh)) : false);
        const actorsPerTier = distanceTiers.counts();
        const result = comparePictures(renderer, draw, () => {
          distanceTiers.update(eye, true);
          const skippable: THREE.Object3D[] = [];
          world.group.traverse((o) => {
            if (tiles && o.frustumCulled) skippable.push(o);
          });
          skippable.forEach((o) => (o.frustumCulled = false));
          draw();
          skippable.forEach((o) => (o.frustumCulled = true));
        }, pictures);
        distanceTiers.update(eye);
        return { ...result, actorsPerTier };
      },
      figureLayers: () => FIGURE_LAYERS,
      /** Models on their way and preparations under way: 0 when everything that will be drawn has arrived (C-162). */
      stillLoading: () => modelsPending() + filesPending() + slicesUnderWay(),
      /** C-202: the phone test (src/bench/) runs and draws the game frame by frame itself, without sound. */
      stage: (): BenchStage => ({
        renderer,
        scene,
        frame: (dtSec, pushUi) => stepSimulation(dtSec, dtSec, true, pushUi),
        quiet: () => audioRef.current.setMuted(true),
      }),
      // One JPEG of the current frame from anywhere: `height` metres above the ground at x, z (tools/visual/sheepshots.mjs).
      pictureFrom: (spec: EyeSpec) => {
        const eye = aimEye(camera, spec, getRenderedGroundHeight(spec.x, spec.z));
        sky.dome.position.copy(eye.position);
        distanceTiers.update(eye, spec.full);
        const hidden: THREE.Object3D[] = [];
        if (spec.without) scene.traverse((o) => { if (o.visible && spec.without!.includes(o.userData.kind)) hidden.push(o); });
        for (const o of hidden) o.visible = false;
        renderer.render(scene, eye);
        for (const o of hidden) o.visible = true;
        const picture = renderer.domElement.toDataURL('image/jpeg', 0.88);
        const { triangles, calls } = renderer.info.render;
        sky.dome.position.copy(camera.position);
        distanceTiers.update(camera);
        return { picture, triangles, calls };
      },
      // The dogs and cats drawn from models (streetDogs.ts, streetCats.ts) and the ball, for tools/visual/animalshots.mjs.
      dogs: () => traffic.getDogReport(),
      piper: () => traffic.getPiperReport(),
      cats: () => traffic.getCatReport(),
      birds: () => traffic.getBirdReport(),
      ball: () => traffic.getBallReport(),
      // C-145: the paddock sheep and the Race's ewe, for tools/visual/sheepshots.mjs and tests/smoke.mjs.
      sheep: () => traffic.getSheepReport(),
      /** Metres from each tyre's lowest point to the drawn ground under it, FL, FR, RL, RR (+ in the air, - in the ground). */
      wheelGaps: () => {
        const { wheelRadius } = VEHICLE_SPECS[vehicleStateRef.current.vehicle].chassis;
        modelT.root.updateMatrixWorld(true);
        return modelT.wheelHubs.map((hub) => {
          const axle = new THREE.Vector3(1, 0, 0).transformDirection(hub.matrixWorld);
          const reach = wheelRadius * Math.sqrt(1 - axle.y * axle.y);
          const { x, y, z } = new THREE.Vector3().setFromMatrixPosition(hub.matrixWorld);
          return y - reach - getRenderedGroundHeight(x, z);
        });
      },
      // U-057 round 3: where the skinned driver's hands and arms are, in the chassis frame, against the rim, the dash and
      // the cockpit camera. Read by tools/visual/cockpitshots.mjs and tests; numbers only, no side effects.
      driverHandsReport: () => {
        const skinned = modelT.driverRig.skinned;
        if (!skinned) return { skinned: false };
        modelT.root.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(modelT.cab.matrixWorld).invert();
        const wheelInv = new THREE.Matrix4().copy(modelT.steeringWheel.matrixWorld).invert();
        const r3 = (v: THREE.Vector3) => [v.x, v.y, v.z].map((n) => Math.round(n * 1000) / 1000);
        const at = (name: string) => {
          const b = skinned.figure.getObjectByName(name);
          return b ? b.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv) : null;
        };
        const sides: Record<string, unknown> = {};
        for (const side of ['L', 'R'] as const) {
          const grip = skinned.grips[side].getWorldPosition(new THREE.Vector3());
          const local = grip.clone().applyMatrix4(wheelInv);
          const radial = Math.hypot(local.x, local.z) - RIM_RADIUS;
          const rimErr = Math.hypot(radial, local.y);
          const clock = ((Math.atan2(local.x, local.z) * 180) / Math.PI + 360) % 360;
          sides[side] = {
            rimErrorMm: Math.round(rimErr * 1000),
            clockDegFrom12: Math.round(clock),
            shoulder: r3(at(`upperarm_${side}`)!),
            elbow: r3(at(`forearm_${side}`)!),
            wrist: r3(at(`hand_${side}`)!),
            grip: r3(grip.applyMatrix4(inv)),
          };
        }
        // Arm-sleeve vertices beyond the back of the Ford's dash and below its top, in the frame of the driver's place.
        const [, cabY, cabZ] = FORD.cab;
        let armVerts = 0;
        let inDash = 0;
        const v = new THREE.Vector3();
        skinned.figure.traverse((o) => {
          const sm = o as THREE.SkinnedMesh;
          if (!sm.isSkinnedMesh) return;
          const { position, skinIndex } = sm.geometry.attributes; // a vertex's first bone is the one it hangs on most
          const onArm = sm.skeleton.bones.map((b) => /^(upperarm|elbow|forearm|twist|cuff|hand|index|middle|ring|pinky|thumb)/.test(b.name));
          for (let i = 0; i < position.count; i += 3) {
            if (!onArm[skinIndex.getX(i)]) continue;
            sm.getVertexPosition(i, v).applyMatrix4(sm.matrixWorld).applyMatrix4(inv);
            armVerts++;
            if (v.z > FORD.dash.back - cabZ && v.y < FORD.dash.top - cabY && Math.abs(v.x) < FORD.dash.half) inDash++;
          }
        });
        const eye = camera.position.clone().applyMatrix4(inv);
        const wc = modelT.steeringWheel.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
        return {
          skinned: true,
          wheelRotY: Math.round(modelT.steeringWheel.rotation.y * 1000) / 1000,
          wheelCentre: r3(wc),
          eye: r3(eye),
          eyeToWheelM: Math.round(eye.distanceTo(wc) * 1000) / 1000,
          fov: Math.round(camera.fov * 10) / 10,
          sides,
          armVerticesSampled: armVerts,
          armVerticesInDash: inDash,
        };
      },
      /** Floor of a store of the joined rows and the ground at a place, for the square-on pictures of tools/visual/frontshots.mjs. */
      floorOf: (row: string) => world.getFootprintEntries().find((e) => e.id.endsWith(`-${row}`))?.group.position.y,
      groundHeight: (x: number, z: number) => getRenderedGroundHeight(x, z),
      footprintAudit: (thresholdM = 0.05) => {
        const entries = [...world.getFootprintEntries(), ...traffic.getFootprintEntries()];
        const violations: Array<{
          id: string;
          title: string;
          kind: 'building' | 'structure';
          worstGapM: number;
          missingSampleCount: number;
          worstPoint: { wx: number; wz: number; groundY: number; meshBottomY: number | null };
        }> = [];
        let worstGapM = 0;
        let worstId: string | null = null;
        let sampleCount = 0;

        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          entry.group.updateMatrixWorld(true);
          const insetW = Math.max(0.08, entry.width - 0.12);
          const insetD = Math.max(0.08, entry.depth - 0.12);
          const placement = sampleFootprintGround(entry.x, entry.z, insetW, insetD, entry.yaw, 0);

          let entryWorstGap = -Infinity;
          let entryMissingCount = 0;
          let entryWorstPt = { wx: entry.x, wz: entry.z, groundY: 0, meshBottomY: null as number | null };

          for (let k = 0; k < placement.samples.length; k++) {
            const pt = placement.samples[k];
            sampleCount += 1;
            _fpRayOrigin.set(pt.wx, pt.groundY - 25, pt.wz);
            _fpRaycaster.set(_fpRayOrigin, _fpRayDir);
            _fpRaycaster.far = 60;
            const hits = _fpRaycaster.intersectObject(entry.group, true);

            let lowestHitY: number | null = null;
            for (let h = 0; h < hits.length; h++) {
              if (lowestHitY === null || hits[h].point.y < lowestHitY) {
                lowestHitY = hits[h].point.y;
              }
            }

            if (lowestHitY === null) {
              entryMissingCount += 1;
              entryWorstGap = Infinity;
              entryWorstPt = { wx: pt.wx, wz: pt.wz, groundY: pt.groundY, meshBottomY: null };
            } else {
              const gap = lowestHitY - pt.groundY;
              if (gap > entryWorstGap) {
                entryWorstGap = gap;
                entryWorstPt = {
                  wx: Number(pt.wx.toFixed(2)),
                  wz: Number(pt.wz.toFixed(2)),
                  groundY: Number(pt.groundY.toFixed(3)),
                  meshBottomY: Number(lowestHitY.toFixed(3)),
                };
              }
            }
          }

          if (entryWorstGap > worstGapM) {
            worstGapM = entryWorstGap;
            worstId = entry.id;
          }
          if (entryMissingCount > 0 || entryWorstGap > thresholdM) {
            violations.push({
              id: entry.id,
              title: entry.title,
              kind: entry.kind,
              worstGapM: Number.isFinite(entryWorstGap) ? Number(entryWorstGap.toFixed(4)) : 999,
              missingSampleCount: entryMissingCount,
              worstPoint: entryWorstPt,
            });
          }
        }

        return {
          ok: violations.length === 0,
          thresholdM,
          total: entries.length,
          sampleCount,
          worstId,
          worstGapM: Number.isFinite(worstGapM) ? Number(worstGapM.toFixed(4)) : 999,
          violations,
        };
      },
      tussockAudit: (minEdgeDistM = 0.5) => {
        const coords = world.getTussockCoords();
        const violations: Array<{ index: number; x: number; z: number; reason: string }> = [];
        for (let i = 0; i < coords.length; i++) {
          const [tx, tz] = coords[i];
          const res = checkTussockPlacement(tx, tz, minEdgeDistM);
          if (!res.valid) {
            violations.push({ index: i, x: tx, z: tz, reason: res.reason || 'non-grass' });
          }
        }
        return {
          ok: violations.length === 0 && coords.length > 0,
          minEdgeDistM,
          total: coords.length,
          groupCount: world.getTussockGroupCount(),
          violations,
        };
      },
      propColliders: (near?: { x: number; z: number; r: number }) => ({
        derived: derivedPostCount,
        total: getAllPropColliders().length,
        list: near
          ? getAllPropColliders().filter((c) => Math.hypot(c.x - near.x, c.z - near.z) <= near.r)
          : [],
      }),
      trafficFootprints: (near?: { x: number; z: number; r: number }) => measureChildFootprints(traffic.group, near),
      // C-123: rendered meshes (people, carts, posts) that reach into the car's rendered body.
      carIntrusionAudit: (minDepthM = 0.04) =>
        auditCarIntrusions(
          modelT.root,
          [
            { name: 'traffic', object: traffic.group },
            { name: 'world', object: world.group },
            { name: 'passengers', object: passengers.group },
          ],
          (x, z) => getRenderedGroundHeight(x, z),
          () => false,
          minDepthM
        ),
      snapshot: () => {
        const s = vehicleStateRef.current;
        const c = controlsRef.current;
        const qaCamera: 'driver' | 'chase' | 'bonnet' | 'orbit' | 'photo' =
          photoModeRef.current || (isRecordingActive && recordCameraModeRef.current === 'orbit')
            ? 'photo'
            : cameraModeRef.current === 'cockpit'
              ? 'driver'
              : cameraModeRef.current;
        camera.updateMatrixWorld();
        const projectScreen = (wx: number, wy: number, wz: number) => {
          _qaProjVec.set(wx, wy, wz).project(camera);
          return {
            x: Number(((1 + _qaProjVec.x) * 0.5).toFixed(4)),
            y: Number(((1 - _qaProjVec.y) * 0.5).toFixed(4)),
            inFront: _qaProjVec.z >= -1 && _qaProjVec.z <= 1,
          };
        };
        _qaCarEuler.set(0, s.yaw, 0);
        _qaCarQuat.setFromEuler(_qaCarEuler);
        const sinY = Math.sin(s.yaw);
        const cosY = Math.cos(s.yaw);
        const topOff = _offsetVec.set(0, 1.84, -0.35).applyQuaternion(_qaCarQuat);
        const topPt = projectScreen(s.x + topOff.x, s.y + topOff.y, s.z + topOff.z);
        const ctrPt = projectScreen(s.x, s.y + 0.85, s.z);
        const botOff = _offsetVec.set(0, 0.0, -1.4).applyQuaternion(_qaCarQuat);
        const botPt = projectScreen(s.x + botOff.x, s.y + botOff.y, s.z + botOff.z);
        const r40x = s.x + sinY * 40;
        const r40z = s.z + cosY * 40;
        const r40 = projectScreen(r40x, getTerrainHeightAndSurface(r40x, r40z).height, r40z);
        const r55x = s.x + sinY * 55;
        const r55z = s.z + cosY * 55;
        const r55 = projectScreen(r55x, getTerrainHeightAndSurface(r55x, r55z).height, r55z);
        return {
          t: elapsed,
          paused: Boolean(gamePausedRef.current),
          camera: qaCamera,
          cameraFraming: {
            fov: Number(camera.fov.toFixed(2)),
            aspect: Number(camera.aspect.toFixed(4)),
            carTopY: topPt.y,
            carCenterY: ctrPt.y,
            carBottomY: botPt.y,
            carInLowerThird: ctrPt.inFront && ctrPt.y >= 0.62 && botPt.y <= 0.96,
            road40mY: r40.y,
            road40mVisible: r40.inFront && r40.x >= 0 && r40.x <= 1 && r40.y >= 0.05 && r40.y < topPt.y,
            road55mY: r55.y,
            road55mVisible: r55.inFront && r55.x >= 0 && r55.x <= 1 && r55.y >= 0.05 && r55.y < r40.y,
          },
          mode: trialModeRef.current,
          arthurActive: arthurTour.isActive(),
          arthurPhase: arthurTour.getPhase(),
          onboardPassengerId: passengers.getOnboardId(),
          waitingPassengers: passengers.getWaitingMapPoints(trialModeRef.current).map((w) => w.id),
          driver: shownDriver,
          companySeats: Object.fromEntries(company.riding().map((id) => [id, company.seats()[id]])),
          fareSeat: (() => { const id = passengers.getOnboardId(); return id ? (company.seats()[id] ?? null) : null; })(),
          companyInStreet: company.inStreet().map(({ row, x, z }) => ({ id: row.id, x, z })),
          controls: {
            throttleInput: Number(c.throttleInput.toFixed(3)),
            brakeInput: Number(c.brakeInput.toFixed(3)),
            reverseInput: c.reverseInput,
            steer: Number(c.steer.toFixed(3)),
            handbrakePos: Number(c.handbrakePos.toFixed(3)),
            gear: s.gear,
            lowPedal: c.lowPedal,
            brakePedal: c.brakePedal,
            reversePedal: c.reversePedal,
          },
          headLook: {
            yaw: Number(headLookYaw.toFixed(4)),
            pitch: Number(headLookPitch.toFixed(4)),
            targetYaw: Number(headLookTargetYaw.toFixed(4)),
            targetPitch: Number(headLookTargetPitch.toFixed(4)),
            mouseLookLocked: Boolean(headLookInputRef?.current.mouseLookLocked),
          },
          player: {
            x: s.x,
            z: s.z,
            yaw: s.yaw,
            speedMps: s.speedMps,
            speedMph: s.speedMph,
            lap: s.lapCount,
            currentSurface: s.currentSurface,
            effectiveGrip: Number(s.effectiveGrip.toFixed(4)),
            maxSlipRatio: Number(
              Math.max(
                s.wheels[0].slipRatio,
                s.wheels[1].slipRatio,
                s.wheels[2].slipRatio,
                s.wheels[3].slipRatio
              ).toFixed(4)
            ),
            rearLocked: s.rearLockup,
            skidIntensity: Number(s.skidIntensity.toFixed(4)),
          },
          nearestLandmark: s.nearestLandmark ? s.nearestLandmark.name : null,
          actors: traffic.getDynamicDebugStates(),
          piper: traffic.getPiperMapPoint(),
          trains: [
            { id: 'harbour-shunter', ...world.getTrainPos(), speedMps: Math.hypot(...world.getTrainObstacles(1 / 60).slice(0, 1).flatMap((o) => [o.vx, o.vz])) },
            ...railway.vehicles().slice(0, 1).map((v) => ({ id: railway.train()?.movement.id ?? '', x: v.x, z: v.z, speedMps: Math.hypot(v.vx, v.vz) })),
          ],
        };
      },
      stepTraffic: (steps: number, stepDt = 0.05) => {
        const trace: unknown[] = [];
        const s = vehicleStateRef.current;
        const env = envRef.current;
        const mode = trialModeRef.current;
        traffic.setTrialMode(mode);
        for (let i = 0; i < steps; i++) {
          elapsed += stepDt;
          traffic.beginFrame();
          traffic.update(stepDt, elapsed, env.windMps, false, {
            vehicle: s.vehicle,
            x: s.x,
            z: s.z,
            yaw: s.yaw,
            speedMps: s.speedMps,
            badDrivingIntensity: 0,
            hornJustFired: false,
            surface: s.currentSurface,
            trialMode: mode,
            nightFactor: 0,
            lapCount: s.lapCount,
          });
          trace.push({
            t: Number(elapsed.toFixed(3)),
            actors: traffic.getDynamicDebugStates(),
          });
        }
        return trace;
      },
      stepArthur: (steps: number, stepDt = 0.05) => {
        const trace: unknown[] = [];
        const s = vehicleStateRef.current;
        const c = controlsRef.current;
        const env = envRef.current;
        const mode = trialModeRef.current;
        for (let i = 0; i < steps; i++) {
          elapsed += stepDt;
          const res = arthurTour.step(stepDt, stepDt, s, c, false, traffic.getObstacles());
          const subSteps = Math.max(1, Math.round(stepDt / (1 / 120)));
          const subDt = stepDt / subSteps;
          for (let k = 0; k < subSteps; k++) {
            stepVehiclePhysics(s, c, 'standard', env, subDt, mode, false);
          }
          trace.push({
            t: Number(elapsed.toFixed(3)),
            phase: res.phase,
            x: s.x,
            z: s.z,
            yaw: s.yaw,
            speedMps: s.speedMps,
            steer: c.steer,
          });
        }
        return trace;
      },
      probeSkidPhysics: (
        pose: { x: number; z: number; yaw?: number; forwardMps?: number },
        controlsPatch: Partial<VehicleControls>,
        envPatch: Partial<EnvironmentState> = {},
        steps = 30,
        stepDt = 1 / 60
      ) => {
        const base = vehicleStateRef.current;
        const probeYaw = pose.yaw ?? base.yaw;
        const fwdMps = pose.forwardMps ?? 0;
        const ground = getTerrainHeightAndSurface(pose.x, pose.z);
        const probeState: VehicleState = {
          ...base,
          x: pose.x,
          y: ground.height,
          z: pose.z,
          yaw: probeYaw,
          yawRate: 0,
          vx: Math.sin(probeYaw) * fwdMps,
          vz: Math.cos(probeYaw) * fwdMps,
          speedMps: Math.abs(fwdMps),
          forwardSpeedMps: fwdMps,
          speedMph: Math.abs(fwdMps) * 2.23694,
          ignitionOn: true,
          engineRunning: true,
          rpm: 950,
          steerAngle: 0,
          currentSurface: ground.surface,
          rearLockup: false,
          skidIntensity: 0,
          wheels: base.wheels.map((w) => ({ ...w, slipRatio: 0, surface: ground.surface })) as VehicleState['wheels'],
        };
        const probeControls: VehicleControls = {
          steer: 0,
          throttleInput: 0,
          brakeInput: 0,
          reverseInput: false,
          handThrottle: 0.28,
          sparkAdvance: 0.6,
          lowPedal: false,
          reversePedal: false,
          brakePedal: false,
          handbrakePos: 0,
          horn: false,
          ...controlsPatch,
        };
        const probeEnv: EnvironmentState = {
          ...envRef.current,
          ...envPatch,
        };
        let peakSlip = 0;
        let sawRearLockup = false;
        let maxAbsYawRate = 0;
        const subSteps = Math.max(1, Math.round(stepDt / (1 / 120)));
        const subDt = stepDt / subSteps;
        for (let i = 0; i < steps; i++) {
          for (let k = 0; k < subSteps; k++) {
            stepVehiclePhysics(probeState, probeControls, 'standard', probeEnv, subDt, 'pre-race', false);
          }
          const stepMaxSlip = Math.max(
            probeState.wheels[0].slipRatio,
            probeState.wheels[1].slipRatio,
            probeState.wheels[2].slipRatio,
            probeState.wheels[3].slipRatio
          );
          if (stepMaxSlip > peakSlip) peakSlip = stepMaxSlip;
          if (probeState.rearLockup) sawRearLockup = true;
          if (Math.abs(probeState.yawRate) > maxAbsYawRate) maxAbsYawRate = Math.abs(probeState.yawRate);
        }
        const yawDeltaRad = Math.atan2(Math.sin(probeState.yaw - probeYaw), Math.cos(probeState.yaw - probeYaw));
        return {
          surface: probeState.currentSurface,
          effectiveGrip: Number(probeState.effectiveGrip.toFixed(4)),
          peakSlipRatio: Number(peakSlip.toFixed(4)),
          endSlipRatio: Number(
            Math.max(
              probeState.wheels[0].slipRatio,
              probeState.wheels[1].slipRatio,
              probeState.wheels[2].slipRatio,
              probeState.wheels[3].slipRatio
            ).toFixed(4)
          ),
          rearLocked: sawRearLockup,
          endRearLocked: probeState.rearLockup,
          skidIntensity: Number(probeState.skidIntensity.toFixed(4)),
          yawDeltaDeg: Number(((yawDeltaRad * 180) / Math.PI).toFixed(2)),
          maxAbsYawRate: Number(maxAbsYawRate.toFixed(4)),
          endSpeedMph: Number(probeState.speedMph.toFixed(2)),
          endSpeedMps: Number(probeState.speedMps.toFixed(2)),
        };
      },
      groundingAudit: () => traffic.getGroundingAudit(),
      // U-054: where the people on foot are now (walkers, spectators, constables, the piper).
      peoplePoints: () => traffic.getPeopleAuditPoints(),
      contactLog: (clear = false) => {
        const out = contactLog.slice();
        if (clear) contactLog.length = 0;
        return out;
      },
      // U-031: the harbour plunge record (null on land) with the game-over test, and the card's Restart here.
      harbourPlunge: () => {
        const st = vehicleStateRef.current;
        const p = st.plunge;
        if (!p) return null;
        return {
          ...p,
          gameOver: isHarbourGameOver(p),
          car: { x: st.x, y: st.y, z: st.z, pitch: st.pitch, roll: st.roll, engineRunning: st.engineRunning },
        };
      },
      harbourRestart: () => {
        harbourRestartRef.current?.();
        const st = vehicleStateRef.current;
        return { x: st.x, y: st.y, z: st.z, yaw: st.yaw, speedMph: st.speedMph, engineRunning: st.engineRunning, plunge: st.plunge };
      },
      // C-026: the main line. railway(): crossings, clock, train and its vehicles; runTrain(id, m) puts a timetable
      // train on the line with its engine m metres before the Thames Street crossing.
      railway: () => {
        const t = railway.train();
        return {
          clock: railway.clock(),
          crossings: railway.crossings.map((c) => ({ ...c })),
          train: t && { id: t.movement.id, dir: t.dir, s: t.s, speedMps: t.speed, whistled: t.whistled },
          vehicles: railway.vehicles(),
        };
      },
      runTrain: (id: string, metres: number) => railway.runForQa(id, metres),
      // U-059: the harbour shunter (arc length on the line, loco and wagon poses); placeShunter(s) puts it at s.
      shunter: () => world.getShunterForQa(),
      placeShunter: (s: number) => world.placeShunterForQa(s),
      staticContactLog: (clear = false) => {
        const out = staticContactLog.slice();
        if (clear) staticContactLog.length = 0;
        return out;
      },
      tourClearanceAudit: (minRequiredM = 1.5) => {
        const TOUR_LANE_OFFSET = -1.6;
        const pathPts: { x: number; z: number }[] = [];
        for (let d = 0; d < TOTAL_CIRCUIT_LEN; d += 0.5) {
          const p = sampleCircuitLoop(d, TOUR_LANE_OFFSET);
          pathPts.push({ x: p.x, z: p.z });
        }
        const minPathDist = (px: number, pz: number): number => {
          let best = Infinity;
          for (let i = 0; i < pathPts.length; i++) {
            const dx = pathPts[i].x - px;
            const dz = pathPts[i].z - pz;
            const d = Math.hypot(dx, dz);
            if (d < best) best = d;
          }
          return best;
        };

        const allEntries: Array<{
          id: string;
          category: 'passenger' | 'walker' | 'spectator' | 'constable' | 'piper';
          x: number;
          z: number;
          minDistM: number;
          approachDistM?: number;
          boardableFromLane?: boolean;
        }> = [];

        for (let i = 0; i < PASSENGERS.length; i++) {
          const spec = PASSENGERS[i];
          const minDistM = minPathDist(spec.pickupX, spec.pickupZ);
          const approachDistM = Math.hypot(spec.approachX - spec.pickupX, spec.approachZ - spec.pickupZ);
          allEntries.push({
            id: `passenger-${spec.id}`,
            category: 'passenger',
            x: spec.pickupX,
            z: spec.pickupZ,
            minDistM: Number(minDistM.toFixed(3)),
            approachDistM: Number(approachDistM.toFixed(3)),
            boardableFromLane: approachDistM < 10.5 && (spec.id === 'sheep' || minDistM < 10.5),
          });
        }

        const trafficPeople = traffic.getPeopleAuditPoints();
        for (let i = 0; i < trafficPeople.length; i++) {
          const tp = trafficPeople[i];
          const minDistM = minPathDist(tp.x, tp.z);
          allEntries.push({
            id: tp.id,
            category: tp.category,
            x: Number(tp.x.toFixed(2)),
            z: Number(tp.z.toFixed(2)),
            minDistM: Number(minDistM.toFixed(3)),
          });
        }

        let globalMin = Infinity;
        let worst: (typeof allEntries)[number] | null = null;
        const violations: Array<(typeof allEntries)[number]> = [];
        for (let i = 0; i < allEntries.length; i++) {
          const item = allEntries[i];
          if (item.minDistM < globalMin) {
            globalMin = item.minDistM;
            worst = item;
          }
          if (item.minDistM < minRequiredM) {
            violations.push(item);
          }
        }

        return {
          ok: violations.length === 0,
          thresholdM: minRequiredM,
          checkedCount: allEntries.length,
          minDistanceM: Number((Number.isFinite(globalMin) ? globalMin : 0).toFixed(3)),
          worst,
          passengers: allEntries.filter((e) => e.category === 'passenger'),
          violations,
        };
      },
      boardCompanyForQa: (id: CompanyId) => boardCompany(id),
      boardPassengerForQa: (id: PassengerId | null) => {
        const s = vehicleStateRef.current;
        if (id === null) {
          passengers.unloadPassenger(s.x, s.z, false);
          autoDropoffDwellSec = 0;
          liveFocusKey = null;
          liveFocusUntil = -1;
          if (tourActiveRef.current) {
            tourActiveRef.current = false;
            setTourActive(false);
          }
          dialogueExpireAt = 0;
          sheepSubtitleExpireAt = 0;
          passengerNotice = null;
          passengerNoticeUntil = 0;
          setDialogue(null);
          setSheepSubtitle(null);
          return { onboardId: passengers.getOnboardId() };
        }
        const spec = getPassengerById(id);
        boardPassengerWithDialogue(spec, { startLesson: false, trialMode: trialModeRef.current });
        return { onboardId: passengers.getOnboardId() };
      },
      seatBoundsAudit: () => {
        const { cabMeshes, occupants } = modelT.getSeatAuditRefs();
        const passengerRigs = passengers.getSeatedAuditRigs();
        modelT.chassisGroup.updateMatrixWorld(true);
        const invChassis = new THREE.Matrix4().copy(modelT.chassisGroup.matrixWorld).invert();
        const invSeatBack = new THREE.Matrix4().copy(cabMeshes.frontSeatBack.matrix).invert();
        const matToChassis = new THREE.Matrix4();
        const v = new THREE.Vector3();
        const vBack = new THREE.Vector3();
        const driverEye = (modelT.driverRig.skinned?.eyeInCab ?? DRIVER_POSTURE.eye).clone().add(modelT.cab.position);
        const arthurEye = LESSON_EYE;

        const prevOnboard = passengers.getOnboardId();
        const prevState = vehicleStateRef.current;

        const isDescendantOf = (obj: THREE.Object3D, ancestor?: THREE.Object3D) => {
          if (!ancestor) return false;
          let cur: THREE.Object3D | null = obj;
          while (cur) {
            if (cur === ancestor) return true;
            cur = cur.parent;
          }
          return false;
        };

        const measureGroup = (
          id: string,
          group: THREE.Group,
          checkCamEye: THREE.Vector3,
          skipCamSubgroup?: THREE.Object3D,
          bench: 'front' | 'rear' = 'front'
        ) => {
          group.updateMatrixWorld(true);
          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          let minZ = Infinity;
          let maxZ = -Infinity;
          let leftSidePen = 0;
          let rightSidePen = 0;
          let seatBackPen = 0;
          let floorPen = 0;
          let roofPen = 0;
          let wsPen = 0;
          let minCamDist = Infinity;

          group.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            // Skip a primitive driver that a skinned Blender driver has replaced (kept only as the fallback).
            for (let a: THREE.Object3D | null = obj; a && a !== group; a = a.parent) {
              if (a.userData.replacedBySkinned) return;
            }
            const posAttr = obj.geometry.getAttribute('position');
            if (!posAttr) return;
            const skipCamForMesh = isDescendantOf(obj, skipCamSubgroup);
            matToChassis.multiplyMatrices(invChassis, obj.matrixWorld);
            // Skinned meshes (Blender drivers, src/sim/driverRig.ts) are measured as posed, not in bind pose.
            const skinned = (obj as THREE.SkinnedMesh).isSkinnedMesh ? (obj as THREE.SkinnedMesh) : null;
            for (let i = 0; i < posAttr.count; i++) {
              if (skinned) skinned.getVertexPosition(i, v).applyMatrix4(matToChassis);
              else v.fromBufferAttribute(posAttr, i).applyMatrix4(matToChassis);
              if (v.x < minX) minX = v.x;
              if (v.x > maxX) maxX = v.x;
              if (v.y < minY) minY = v.y;
              if (v.y > maxY) maxY = v.y;
              if (v.z < minZ) minZ = v.z;
              if (v.z > maxZ) maxZ = v.z;

              // The room inside, from the car's own table: the sides, to a hand above the rail so that elbows and coats never hang over them.
              if (v.y >= FORD.floor && v.y <= FORD.rail + 0.1 && v.z >= -1.4 && v.z <= FORD.dash.back) {
                const inside = halfAt(v.z) - 0.035;
                if (v.x > inside) leftSidePen = Math.max(leftSidePen, v.x - inside);
                if (v.x < -inside) rightSidePen = Math.max(rightSidePen, -inside - v.x);
              }
              vBack.copy(v).applyMatrix4(invSeatBack);
              if (Math.abs(vBack.x) <= 0.46 && Math.abs(vBack.y) <= 0.21) {
                // The front seat's back: behind whoever sits in front, before the knees of whoever sits behind.
                if (bench === 'front' && vBack.z < 0.07 && vBack.z > -0.25) seatBackPen = Math.max(seatBackPen, 0.07 - vBack.z);
                if (bench === 'rear' && vBack.z > -0.07) seatBackPen = Math.max(seatBackPen, vBack.z + 0.07);
              }
              if (Math.abs(v.x) <= 0.5 && v.z >= FORD.seats.rear.rear && v.z <= FORD.dash.back && v.y < FORD.floor) {
                floorPen = Math.max(floorPen, FORD.floor - v.y);
              }
              if (Math.abs(v.x) <= FORD.hoodUp.half && v.y > hoodAt(v.z)) {
                roofPen = Math.max(roofPen, v.y - hoodAt(v.z));
              }
              if (Math.abs(v.x) <= FORD.screen.half && v.y >= FORD.rail && v.y <= FORD.screen.top && v.z > FORD.screen.bar[0]) {
                wsPen = Math.max(wsPen, v.z - FORD.screen.bar[0]);
              }
              if (!skipCamForMesh) {
                const camD = v.distanceTo(checkCamEye);
                if (camD < minCamDist) minCamDist = camD;
              }
            }
          });

          const ok =
            leftSidePen <= 0.001 &&
            rightSidePen <= 0.001 &&
            seatBackPen <= 0.001 &&
            floorPen <= 0.001 &&
            roofPen <= 0.001 &&
            wsPen <= 0.001 &&
            minCamDist > 0.14;

          return {
            id,
            ok,
            bounds: {
              minX: Number(minX.toFixed(4)),
              maxX: Number(maxX.toFixed(4)),
              minY: Number(minY.toFixed(4)),
              maxY: Number(maxY.toFixed(4)),
              minZ: Number(minZ.toFixed(4)),
              maxZ: Number(maxZ.toFixed(4)),
            },
            penetrations: {
              leftSide: Number(leftSidePen.toFixed(4)),
              rightSide: Number(rightSidePen.toFixed(4)),
              seatBack: Number(seatBackPen.toFixed(4)),
              floor: Number(floorPen.toFixed(4)),
              roof: Number(roofPen.toFixed(4)),
              windshield: Number(wsPen.toFixed(4)),
            },
            minCamDist: Number(minCamDist.toFixed(4)),
          };
        };

        const results = [];
        const testPose = { ...prevState, speedMps: 6, speedMph: 13.4, roll: 0, yawRate: 0 };
        for (const pRig of passengerRigs) {
          passengers.boardPassenger(getPassengerById(pRig.id), 'pre-race');
          for (const [name, seat] of [['', seatIn('model-t', 'front')], [':rear', seatIn('model-t', 'rear')]] as const) {
            passengers.sit(seat);
            passengers.update(0.016, elapsed, testPose, 'pre-race');
            results.push(measureGroup(`passenger:${pRig.id}${name}`, pRig.group, driverEye, undefined, seat.id === 'rear' ? 'rear' : 'front'));
          }
        }
        for (const { id, figure } of COMPANY) {
          if (!figure || company.where(id) === 'wheel') continue;
          for (const seat of ['front', 'rear', 'rearRight'] as const) {
            results.push(measureGroup(`company:${id}:${seat}`, company.auditRig(id, seat), driverEye, undefined, seat === 'front' ? 'front' : 'rear'));
          }
        }
        company.putBack();
        if (prevOnboard) {
          passengers.boardPassenger(getPassengerById(prevOnboard), trialModeRef.current);
          passengers.update(0.016, elapsed, prevState, trialModeRef.current);
        } else {
          passengers.unloadPassenger(prevState.x, prevState.z, false);
        }

        // Ensure Arthur tour driver & player passenger poses are fresh for measurement
        modelT.setOccupantMode('arthur-driver', false);
        modelT.updateOccupants(0, 0, 0, elapsed, 0, 0, 0);
        modelT.setOccupantMode('player-driver', cameraModeRef.current === 'cockpit');
        // Re-pose the player driver for the current wheel angle (the Arthur call above left it posed for his mode).
        modelT.updateOccupants(0, 0, prevState.steerAngle, elapsed, 0, 0, 0);

        for (const occ of occupants) {
          const skipForCam =
            occ.id === 'driverRig' || occ.id === 'playerPassengerRig' ? occ.bodyAndHeadGroup : undefined;
          const eye =
            occ.id === 'playerPassengerRig' || occ.id === 'arthurDriverRig' ? arthurEye : driverEye;
          results.push(measureGroup(occ.id, occ.group, eye, skipForCam, occ.id === 'playerPassengerRig' ? 'rear' : 'front'));
        }

        return {
          ok: results.every((r) => r.ok),
          results,
        };
      },
      audio: () => audioRef.current.getQaAudioSnapshot(),
      // C-097: the engine or horn graph rendered offline to samples; tests/smoke.mjs measures them.
      renderVoice: renderVoiceOffline,
      renderStreet: renderStreetOffline, // C-059: a whole street scene, the same way
      // C-153: the sea, gulls and far dogs at a place on the real map, rendered and measured
      renderOpenAir: (scene: OpenAirScene, seconds?: number) => renderOpenAirOffline(scene, (x, z) => getTerrainHeightAndSurface(x, z).surface, seconds),
      speechLog: () => audioRef.current.getQaSpeechLog(),
      clearSpeechLog: () => audioRef.current.clearQaSpeechLog(),
      assertRacePassengerExclusivity: () => {
        const raceWaitingIds = passengers.getWaitingMapPoints('race').map((w) => w.id);
        const nonSheepBlocked = PASSENGERS.filter((p) => !p.allowedInRace).map((p) => ({
          id: p.id,
          boardAcceptedInRace: passengers.boardPassenger(p, 'race'),
        }));
        const sheepSpec = getPassengerById('sheep');
        const onboard = passengers.getOnboardId();
        const onboardAllowedInRace = onboard === null || getPassengerById(onboard).allowedInRace;
        const ok =
          raceWaitingIds.length <= 1 &&
          raceWaitingIds.every((id) => id === 'sheep') &&
          nonSheepBlocked.every((r) => !r.boardAcceptedInRace) &&
          sheepSpec.allowedInRace &&
          (trialModeRef.current !== 'race' || onboardAllowedInRace);
        return {
          ok,
          currentMode: trialModeRef.current,
          currentOnboardId: onboard,
          raceWaitingIds,
          nonSheepBlocked,
        };
      },
    }));

    skipArthurTourRef.current = () => {
      if (!arthurTour.isActive()) return;
      arthurTour.skipToHandover(vehicleStateRef.current, controlsRef.current);
      audioRef.current.stopSpeech();
      audioRef.current.speakStreetLine(
        "Righto, she's all yours! I'll hop out onto the kerb—climb round into the driver's seat and enjoy Oamaru!",
        'Mechanic',
        true,
        0.98,
        { priority: 'demo', protectDemo: true }
      );
    };

    let lastOccupantModeInLoop: 'player-driver' | 'arthur-driver' | 'handover' = 'player-driver';
    let lastHandoverTInLoop = 0;

    const captureStateImpl = (): GameState => {
      const s = vehicleStateRef.current;
      const c = controlsRef.current;
      const env = envRef.current;
      const trafficSnap = traffic.captureState();
      const passengerSnap = passengers.captureState();
      const arthurSnap = arthurTour.captureState();
      const cal = get1914CalendarInfo(env.dayOfYear);
      const cel = computeCelestialLight(env.dayOfYear, env.timeHour);
      const hasFogDensityOverride = lightEnvOverrides.fogDensity !== null;

      return {
        schemaVersion: GAME_STATE_SCHEMA_VERSION,
        appVersion: GAME_STATE_APP_VERSION,
        seed: activeSeed,
        rngState: simRng.getState(),
        elapsed: Number(elapsed.toFixed(4)),
        mode: {
          trialMode: trialModeRef.current,
          startShieldOpen: Boolean(startShieldOpenRef.current),
          hasStartedOnce: Boolean(hasStartedOnceRef.current),
          racePhase,
          countdownSec: Number(countdownSec.toFixed(3)),
          goBannerSec: Number(goBannerSec.toFixed(3)),
        },
        car: {
          x: Number(s.x.toFixed(4)),
          y: Number(s.y.toFixed(4)),
          z: Number(s.z.toFixed(4)),
          vx: Number(s.vx.toFixed(4)),
          vy: Number(s.vy.toFixed(4)),
          vz: Number(s.vz.toFixed(4)),
          yaw: Number(s.yaw.toFixed(5)),
          pitch: Number(s.pitch.toFixed(5)),
          roll: Number(s.roll.toFixed(5)),
          yawRate: Number(s.yawRate.toFixed(5)),
          speedMps: Number(s.speedMps.toFixed(4)),
          speedMph: Number(s.speedMph.toFixed(4)),
          forwardSpeedMps: Number(s.forwardSpeedMps.toFixed(4)),
          ignitionOn: s.ignitionOn,
          engineRunning: s.engineRunning,
          crankingProgress: Number(s.crankingProgress.toFixed(3)),
          crankKickbackWarning: s.crankKickbackWarning,
          rpm: Math.round(s.rpm),
          engineTempC: Number(s.engineTempC.toFixed(2)),
          isOverheating: s.isOverheating,
          backfireTrigger: s.backfireTrigger,
          stallWarning: s.stallWarning,
          knocking: s.knocking,
          impactStrength: Number(s.impactStrength.toFixed(3)),
          mudAccumulation: Number(s.mudAccumulation.toFixed(3)),
          gear: s.gear,
          clutchEngagement: Number(s.clutchEngagement.toFixed(3)),
          handThrottle: Number(s.handThrottle.toFixed(3)),
          sparkAdvance: Number(s.sparkAdvance.toFixed(3)),
          handbrakePos: Number(s.handbrakePos.toFixed(3)),
          steerAngle: Number(s.steerAngle.toFixed(4)),
          lapCount: s.lapCount,
          nextSector: s.nextSector,
          currentLapSec: Number(s.currentLapSec.toFixed(3)),
          lastLapSec: s.lastLapSec !== null ? Number(s.lastLapSec.toFixed(3)) : null,
          bestLapSec: s.bestLapSec !== null ? Number(s.bestLapSec.toFixed(3)) : null,
          courtesyScore: Number(s.courtesyScore.toFixed(2)),
          distanceDrivenMiles: Number(s.distanceDrivenMiles.toFixed(4)),
          controls: {
            steer: Number(c.steer.toFixed(3)),
            horn: c.horn,
            throttleInput: Number(c.throttleInput.toFixed(3)),
            brakeInput: Number(c.brakeInput.toFixed(3)),
            reverseInput: c.reverseInput,
            handThrottle: Number(c.handThrottle.toFixed(3)),
            sparkAdvance: Number(c.sparkAdvance.toFixed(3)),
            lowPedal: c.lowPedal,
            reversePedal: c.reversePedal,
            brakePedal: c.brakePedal,
            handbrakePos: Number(c.handbrakePos.toFixed(3)),
          },
          fuel: carStatusExtras.fuel,
          water: carStatusExtras.water,
          tyres: [...carStatusExtras.tyres] as [number, number, number, number],
          damage: carStatusExtras.damage,
          dust: carStatusExtras.dust,
          faults: [...carStatusExtras.faults],
          hoodUp: carStatusExtras.hoodUp,
        },
        people: {
          company: [...company.boarded()],
          passengers: {
            onboardId: passengerSnap.onboardId,
            cooldowns: passengerSnap.cooldowns,
          },
          arthur: {
            hasMetArthur,
            lessonActive: tourActiveRef.current,
            lessonStep: tourStepIdxRef.current + 1,
            guidedTour: arthurSnap,
          },
          errands: { ...errandStateRef.current },
        },
        date: {
          dayOfYear: env.dayOfYear,
          year: 1914,
          month: cal.monthIndex + 1,
          day: cal.dayOfMonth,
          dateLabel: cal.dateLabel,
          weekday: cal.weekday,
          isoDate: cal.isoDate,
          isMarketDay: cal.weekday === 'Saturday',
          isSunday: cal.weekday === 'Sunday',
          datedEvent: lightEnvOverrides.datedEvent,
        },
        light: {
          timePreset: env.timePreset,
          timeHour: Number(env.timeHour.toFixed(4)),
          sunriseHour: Number(cel.sunriseHour.toFixed(3)),
          sunsetHour: Number(cel.sunsetHour.toFixed(3)),
          sunElevationDeg: cel.sunElevationDeg,
          sunAzimuthDeg: cel.sunAzimuthDeg,
          moonPhase: Number(((env.dayOfYear % 29.53) / 29.53).toFixed(3)),
          moonElevationDeg: cel.moonElevationDeg,
          moonAzimuthDeg: cel.moonAzimuthDeg,
          cloudCover:
            lightEnvOverrides.cloudCover !== null
              ? lightEnvOverrides.cloudCover
              : env.weather === 'rainy' || env.weather === 'snowy'
                ? 0.9
                : env.weather === 'cloudy'
                  ? 0.72
                  : env.weather === 'windy'
                    ? 0.35
                    : 0.12,
          gasStreetLampsLit: lightEnvOverrides.gasStreetLampsLit,
          windowLightsLit: lightEnvOverrides.windowLightsLit,
          carLampsLit: headlightsManualRef.current,
          fogDensity: hasFogDensityOverride ? lightEnvOverrides.fogDensity : Number(fog.density.toFixed(5)),
          visibilityMeters: Number(env.visibilityMeters.toFixed(1)),
        },
        weather: {
          weather: env.weather,
          autoWeather: env.autoWeather,
          autoWeatherTimer: Number(autoWeatherTimer.toFixed(3)),
          autoRollSeed,
          temperatureC: Number(env.temperatureC.toFixed(2)),
          rainIntensity: env.weather === 'rainy' ? 1 : 0,
          snowIntensity: env.weather === 'snowy' ? 1 : 0,
          frost: lightEnvOverrides.frost,
          windMps: Number(env.windMps.toFixed(3)),
          windDirectionDeg: lightEnvOverrides.windDirectionDeg,
          wetness: Number(env.wetness.toFixed(4)),
          mud: lightEnvOverrides.mud,
          snowCover: Number(env.snowCover.toFixed(4)),
        },
        world: {
          seasonName: (env.seasonName as GameState['world']['seasonName']),
          kiwiGrudgeActive: trafficSnap.kiwiGrudgeActive,
          arthurTourSuppressGrudge: trafficSnap.arthurTourSuppressGrudge,
          actors: 'explicit',
          traffic: trafficSnap,
          ...(contactWorld ? { contacts: contactWorld.capture() } : {}),
        },
        view: {
          cameraMode: cameraModeRef.current,
          recordCameraMode: recordCameraModeRef.current,
          headLook: {
            yaw: Number(headLookYaw.toFixed(4)),
            pitch: Number(headLookPitch.toFixed(4)),
            targetYaw: Number(headLookTargetYaw.toFixed(4)),
            targetPitch: Number(headLookTargetPitch.toFixed(4)),
            gyroEnabled: Boolean(headLookInputRef?.current.gyroEnabled),
          },
          controlMode: controlModeRef.current,
          qualityMode: qualityModeRef.current,
          showHUD: Boolean(showHUDRef.current),
          photoMode: Boolean(photoModeRef.current),
          wiperOn: Boolean(wiperOnRef.current),
          steerSensitivity: Number(steerSensitivityRef.current.toFixed(2)),
        },
      };
    };

    let suppressScenarioClearInApply = false;

    const applyStateImpl = (rawInput: unknown): ApplyStateResult => {
      const outcome = validateAndNormalizeGameState(rawInput);
      if (!outcome.ok) {
        return {
          ok: false,
          error: outcome.error,
          schemaVersion: outcome.schemaVersion,
          applied: [],
          defaulted: [],
        };
      }

      if (!suppressScenarioClearInApply) {
        onQaScenarioChangeRef.current?.(null);
      }

      const norm = outcome.state;

      // 1. RNG & sim clock (never wall clock)
      activeSeed = norm.seed;
      simRng.setState(norm.rngState);
      elapsed = norm.elapsed;
      simTicker.reset();
      railway.reset();
      if (activeMockSpeechAdvance) {
        audioRef.current.setSimClockMs(elapsed * 1000);
      }

      // 2. Clean speech break point BEFORE emitting any restored line
      audioRef.current.stopSpeech('applyState');
      audioRef.current.setPaused(norm.mode.startShieldOpen);
      if (!norm.mode.startShieldOpen) {
        try {
          audioRef.current.init();
        } catch {
          // AudioContext may defer until user gesture
        }
      }

      // 3. Mode & trigger synchronization (prevent useEffect / tick ref-edge re-triggers)
      trialModeRef.current = norm.mode.trialMode;
      startShieldOpenRef.current = norm.mode.startShieldOpen;
      hasStartedOnceRef.current = norm.mode.hasStartedOnce;
      racePhase = norm.mode.trialMode === 'race' ? norm.mode.racePhase : 'idle';
      countdownSec = norm.mode.countdownSec;
      lastCountdownInt = racePhase === 'countdown' ? Math.max(0, Math.ceil(countdownSec) - 1) : 0;
      goBannerSec = norm.mode.goBannerSec;
      lastRaceGridTrigger = raceGridTriggerRef?.current ?? lastRaceGridTrigger;
      lastArthurTourTrigger = arthurTourTriggerRef?.current ?? lastArthurTourTrigger;
      lastArthurTourCancel = arthurTourCancelTriggerRef?.current ?? lastArthurTourCancel;
      lastResetCount = resetTriggerRef?.current ?? lastResetCount;
      holdRSimSec = 0;
      lastReportedHoldRPct = 0;
      lastHoldRSessionNonce = holdRSessionNonceRef?.current ?? lastHoldRSessionNonce;
      lastHornCount = hornTriggerRef?.current ?? lastHornCount;
      hornForTraffic = false;
      // Nor does a crash in the last scene frighten the animals of this one.
      badDrivingMomentum = 0;
      badDrivingForTraffic = 0;
      lastPassengerActionCount = passengerActionTriggerRef?.current ?? lastPassengerActionCount;

      if (racePhase === 'countdown' && countdownSec > 0) {
        const countInt = Math.max(1, Math.min(3, Math.ceil(countdownSec))) as 1 | 2 | 3;
        setRaceCountdownBanner(String(countInt) as '3' | '2' | '1');
      } else if (racePhase === 'racing' && goBannerSec > 0) {
        setRaceCountdownBanner('GO!');
      } else {
        setRaceCountdownBanner(null);
      }
      setRaceFinishModal(null);

      // 4. Environment, date, weather & light
      const env = envRef.current;
      env.dayOfYear = norm.date.dayOfYear;
      env.seasonName = norm.world.seasonName;
      env.dateLabel = norm.date.dateLabel;
      env.sunriseHour = norm.light.sunriseHour;
      env.sunsetHour = norm.light.sunsetHour;
      env.timePreset = norm.light.timePreset;
      env.timeHour = norm.light.timeHour;
      env.weather = norm.weather.weather;
      env.autoWeather = norm.weather.autoWeather;
      env.temperatureC = norm.weather.temperatureC;
      env.windMps = norm.weather.windMps;
      env.wetness = norm.weather.wetness;
      env.snowCover = norm.weather.snowCover;
      env.visibilityMeters = norm.light.visibilityMeters;
      autoWeatherTimer = norm.weather.autoWeatherTimer;
      autoRollSeed = norm.weather.autoRollSeed;
      headlightsManualRef.current = norm.light.carLampsLit;
      lightEnvOverrides.cloudCover = norm.light.cloudCover;
      lightEnvOverrides.gasStreetLampsLit = norm.light.gasStreetLampsLit;
      lightEnvOverrides.windowLightsLit = norm.light.windowLightsLit;
      lightEnvOverrides.fogDensity = norm.light.fogDensity;
      lightEnvOverrides.windDirectionDeg = norm.weather.windDirectionDeg;
      lightEnvOverrides.frost = norm.weather.frost;
      lightEnvOverrides.mud = norm.weather.mud;
      lightEnvOverrides.datedEvent = norm.date.datedEvent;
      lightEnvOverrides.lastEnvManualRevision = envManualRevisionRef?.current ?? lightEnvOverrides.lastEnvManualRevision;
      if (norm.light.fogDensity !== null) {
        fog.density = norm.light.fogDensity;
      }
      envKey = '';

      // 5. Vehicle state & controls
      const s = vehicleStateRef.current;
      const groundAtCar = getTerrainHeightAndSurface(norm.car.x, norm.car.z);
      s.x = norm.car.x;
      s.y = norm.car.y;
      s.z = norm.car.z;
      s.vx = norm.car.vx;
      s.vy = norm.car.vy;
      s.vz = norm.car.vz;
      s.yaw = norm.car.yaw;
      s.pitch = norm.car.pitch;
      s.roll = norm.car.roll;
      // U-031: a restored car is never mid-plunge (GameState does not record one); the reactions clear the card and FX.
      s.plunge = null;
      s.yawRate = norm.car.yawRate;
      s.speedMps = norm.car.speedMps;
      s.speedMph = norm.car.speedMph;
      s.forwardSpeedMps = norm.car.forwardSpeedMps;
      s.ignitionOn = norm.car.ignitionOn;
      s.engineRunning = norm.car.engineRunning;
      s.crankingProgress = norm.car.crankingProgress;
      s.crankKickbackWarning = norm.car.crankKickbackWarning;
      s.rpm = norm.car.rpm;
      s.engineTempC = norm.car.engineTempC;
      s.isOverheating = norm.car.isOverheating;
      s.backfireTrigger = norm.car.backfireTrigger;
      s.stallWarning = norm.car.stallWarning;
      s.knocking = norm.car.knocking;
      s.impactStrength = norm.car.impactStrength;
      s.mudAccumulation = norm.car.mudAccumulation;
      s.gear = norm.car.gear;
      s.clutchEngagement = norm.car.clutchEngagement;
      s.handThrottle = norm.car.handThrottle;
      s.sparkAdvance = norm.car.sparkAdvance;
      s.handbrakePos = norm.car.handbrakePos;
      s.steerAngle = norm.car.steerAngle;
      s.currentSurface = groundAtCar.surface;
      s.lapCount = norm.car.lapCount;
      s.nextSector = norm.car.nextSector;
      s.currentLapSec = norm.car.currentLapSec;
      s.lastLapSec = norm.car.lastLapSec;
      s.bestLapSec = norm.car.bestLapSec;
      s.courtesyScore = norm.car.courtesyScore;
      s.distanceDrivenMiles = norm.car.distanceDrivenMiles;
      s.rearLockup = false;
      s.skidIntensity = 0;
      s.slideIntensity = 0;
      s.focusLandmark = null;
      {
        let closestLm = OAMARU_LANDMARKS[0];
        let bestLmDist = Infinity;
        for (const lm of OAMARU_LANDMARKS) {
          const d = Math.hypot(s.x - lm.x, s.z - lm.z);
          if (d < bestLmDist) {
            bestLmDist = d;
            closestLm = lm;
          }
        }
        s.nearestLandmark = bestLmDist <= closestLm.radius + 14 ? closestLm : null;
      }
      s.focusLandmark = null;
      {
        let closestLm = OAMARU_LANDMARKS[0];
        let bestLmDist = Infinity;
        for (const lm of OAMARU_LANDMARKS) {
          const d = Math.hypot(s.x - lm.x, s.z - lm.z);
          if (d < bestLmDist) {
            bestLmDist = d;
            closestLm = lm;
          }
        }
        s.nearestLandmark = bestLmDist <= closestLm.radius + 14 ? closestLm : null;
      }
      for (let wi = 0; wi < 4; wi++) {
        s.wheels[wi].compression = 0.45;
        s.wheels[wi].slipRatio = 0;
        s.wheels[wi].grounded = true;
        s.wheels[wi].surface = groundAtCar.surface;
        s.wheels[wi].steerAngle = wi < 2 ? norm.car.steerAngle : 0;
        s.wheels[wi].spinAngle = 0;
      }
      // Run one 0-dt ground/suspension settle when moving or explicit defaults
      prevRaceLapCount = s.lapCount;
      lastBackfireCount = s.backfireTrigger;
      prevKickbackWarning = s.crankKickbackWarning;
      carStatusExtras = {
        fuel: norm.car.fuel,
        water: norm.car.water,
        tyres: [...norm.car.tyres] as [number, number, number, number],
        damage: norm.car.damage,
        dust: norm.car.dust,
        faults: [...norm.car.faults],
        hoodUp: norm.car.hoodUp,
      };

      const c = controlsRef.current;
      c.steer = norm.car.controls.steer;
      c.horn = norm.car.controls.horn;
      c.throttleInput = norm.car.controls.throttleInput;
      c.brakeInput = norm.car.controls.brakeInput;
      c.reverseInput = norm.car.controls.reverseInput;
      c.handThrottle = norm.car.controls.handThrottle;
      c.sparkAdvance = norm.car.controls.sparkAdvance;
      c.lowPedal = norm.car.controls.lowPedal;
      c.reversePedal = norm.car.controls.reversePedal;
      c.brakePedal = norm.car.controls.brakePedal;
      c.handbrakePos = norm.car.controls.handbrakePos;

      // 6. Traffic & World characters
      const explicitTraffic = norm.world.actors === 'explicit' && norm.world.traffic;
      const hasFullTrafficArrays = Boolean(explicitTraffic && norm.world.traffic?.cars);
      contactWorld?.reset();
      traffic.clearShoves();
      traffic.applyState(
        {
          trialMode: norm.mode.trialMode,
          kiwiGrudgeActive: norm.world.kiwiGrudgeActive,
          arthurTourSuppressGrudge: norm.world.arthurTourSuppressGrudge,
          raceHeldOnGrid: norm.mode.trialMode === 'race' && norm.mode.racePhase === 'countdown',
          flagDropTarget: norm.mode.trialMode === 'race' && norm.mode.racePhase === 'racing' ? 1 : 0,
          flagDropSmooth: norm.mode.trialMode === 'race' && norm.mode.racePhase === 'racing' ? 1 : 0,
          raceElapsedSec: 0,
          challengerIds: [],
          challengerSurgeBias: 0,
          ...(explicitTraffic ? norm.world.traffic : {}),
        },
        { resetActors: !hasFullTrafficArrays, keepClear: [{ x: norm.car.x, z: norm.car.z }] }
      );
      if (contactWorld && norm.world.contacts) {
        contactWorld.beginTick(traffic.getObstacles(), { strikeActor: () => {} });
        contactWorld.restore(norm.world.contacts);
      }
      if (!explicitTraffic && norm.mode.trialMode === 'race' && (racePhase === 'countdown' || racePhase === 'racing')) {
        traffic.stageRaceGrid();
        traffic.setRaceCountdownHold(racePhase === 'countdown', racePhase === 'racing' ? 1 : 0);
      }

      // 7. Arthur tour, Passengers & Errands
      arthurTour.applyState(norm.people.arthur.guidedTour, touchControlsEnabledRef.current);
      const guidedTourActive = arthurTour.isActive();
      traffic.setArthurTourSuppressGrudge(guidedTourActive || norm.world.arthurTourSuppressGrudge);
      passengers.applyState(
        {
          onboardId: norm.people.passengers.onboardId,
          arthurTourDriving: guidedTourActive,
          cooldowns: norm.people.passengers.cooldowns,
        },
        norm.elapsed,
        s,
        norm.mode.trialMode
      );
      setHasMetArthur(norm.people.arthur.hasMetArthur);
      if (norm.people.arthur.hasMetArthur || guidedTourActive) {
        setStartupDismissed(true);
      }
      tourStepIdxRef.current = Math.max(0, Math.min(ARTHUR_LESSON_STEPS.length - 1, norm.people.arthur.lessonStep - 1));
      setTourStepIdx(tourStepIdxRef.current);
      const lessonShouldBeActive =
        !guidedTourActive && passengers.getOnboardId() === 'mechanic' && norm.people.arthur.lessonActive;
      tourActiveRef.current = lessonShouldBeActive;
      setTourActive(lessonShouldBeActive);

      errandStateRef.current = { ...norm.people.errands };
      onErrandUpdateRef.current({ ...norm.people.errands });

      // 8. Clear transient VFX & sim-clock speech/cooldown timers cleanly
      resetWeatherAndTransientVfx(norm.seed, s.x, s.z);
      const baseMs = norm.elapsed * 1000;
      lastScoldAt = baseMs - 10000;
      actorPenaltyCooldownAt = baseMs - 10000;
      lastChatAt = baseMs - 10000;
      lastPassengerBanterAt = baseMs - 10000;
      company.restore(norm.people.company);
      driverSpokeAt = baseMs;
      companySpokeAt = baseMs; // a loaded scene starts quiet
      lastFullCarLineAt = baseMs - 10000;
      lastImpactAt = baseMs - 10000;
      errandCooldownUntil = 0;
      dialogueExpireAt = 0;
      sheepSubtitleExpireAt = 0;
      passengerNotice = null;
      passengerNoticeUntil = 0;
      autoDropoffDwellSec = 0;
      liveFocusKey = null;
      liveFocusUntil = -1;
      prevCoachTipFocusKey = null;
      setDialogue(null);
      setSheepSubtitle(null);
      setKiwiGrudgeUi(norm.world.kiwiGrudgeActive);
      setLateRacePressureUi(false);

      // 9. View, camera, head-look
      cameraModeRef.current = norm.view.cameraMode;
      recordCameraModeRef.current = norm.view.recordCameraMode;
      controlModeRef.current = norm.view.controlMode;
      qualityModeRef.current = norm.view.qualityMode;
      showHUDRef.current = norm.view.showHUD;
      photoModeRef.current = norm.view.photoMode;
      wiperOnRef.current = norm.view.wiperOn;
      steerSensitivityRef.current = norm.view.steerSensitivity;
      headLookYaw = norm.view.headLook.yaw;
      headLookPitch = norm.view.headLook.pitch;
      headLookTargetYaw = norm.view.headLook.targetYaw;
      headLookTargetPitch = norm.view.headLook.targetPitch;
      if (headLookInputRef?.current) {
        headLookInputRef.current.gyroEnabled = norm.view.headLook.gyroEnabled;
        headLookInputRef.current.lookBackHeld = false;
        headLookInputRef.current.mouseLookLocked = false;
      }
      prevCamMode = norm.view.cameraMode;
      manualOrbitDragging = false;
      manualOrbitResumeAt = -1;
      orbitControls.enabled = norm.view.cameraMode === 'orbit';
      if (norm.view.cameraMode === 'orbit') {
        orbitControls.target.set(s.x, s.y + 0.95, s.z);
        _currentLookAt.set(s.x, s.y + 0.95, s.z);
        mainCinema.pickNextShot(s, elapsed);
        mainCinema.stepCamera(camera, _currentLookAt, s, elapsed, 0.016, true);
      }

      // Update Tour/Lesson speech cleanly from the start of the active step
      if (guidedTourActive) {
        const res0 = arthurTour.step(0, 0, s, c, touchControlsEnabledRef.current);
        prevArthurTourHudKey = res0.hud
          ? `${res0.hud.phase}|${res0.hud.chapterTitle}|${res0.hud.speakerLine}|${res0.hud.progressPct}`
          : '';
        setArthurTourHud(res0.hud);
        lastOccupantModeInLoop = res0.occupantMode;
        lastHandoverTInLoop = res0.handoverT;
        const lineToSpeak = norm.people.arthur.guidedTour.activeLine || res0.hud?.speakerLine || '';
        if (lineToSpeak && !norm.mode.startShieldOpen) {
          audioRef.current.speakStreetLine(lineToSpeak, 'Mechanic', false, 0.98, {
            priority: 'demo',
            protectDemo: true,
          });
        }
      } else {
        prevArthurTourHudKey = '';
        setArthurTourHud(null);
        lastOccupantModeInLoop = 'player-driver';
        lastHandoverTInLoop = 0;
        if (lessonShouldBeActive && !norm.mode.startShieldOpen) {
          prevTourActiveInLoop = true;
          prevTourStepInLoop = tourStepIdxRef.current;
          const stepObj = ARTHUR_LESSON_STEPS[tourStepIdxRef.current] ?? ARTHUR_LESSON_STEPS[0];
          audioRef.current.speakStreetLine(stepObj.instruction, 'Mechanic', true, 0.96, {
            priority: 'demo',
            protectDemo: true,
          });
        } else {
          prevTourActiveInLoop = false;
          prevTourStepInLoop = -1;
        }
      }

      // Snap camera & render frame 0 immediately
      if (norm.view.cameraMode !== 'orbit') {
        updateStandardCameraPose(
          camera,
          _currentLookAt,
          norm.view.cameraMode,
          s,
          0.016,
          true,
          lastOccupantModeInLoop,
          lastHandoverTInLoop,
          headLookYaw,
          headLookPitch
        );
      }
      stepSimulation(0, 0, true, true, performance.now());

      // Sync React parent UI (App.tsx)
      onSyncFromGameStateRef.current?.(norm);

      return {
        ok: true,
        schemaVersion: GAME_STATE_SCHEMA_VERSION,
        applied: outcome.applied,
        defaulted: outcome.defaulted,
      };
    };

    // ---------------------------------------------------------------------------------------------
    // U-031 harbour plunge: the viewport only reacts to state.plunge (harbourPlunge.ts owns the motion).
    // ---------------------------------------------------------------------------------------------

    /** Restart point for the card: the world as it was when the car went over, with the car back on the planks. */
    const buildHarbourRestartState = (plunge: HarbourPlungeState): GameState => {
      const gs = captureStateImpl();
      const pose = computeHarbourRestartPose(plunge);
      gs.car = {
        ...gs.car,
        x: pose.x,
        z: pose.z,
        y: getRenderedGroundHeight(pose.x, pose.z) + 0.036,
        yaw: pose.yaw,
        vx: 0,
        vy: 0,
        vz: 0,
        pitch: 0,
        roll: 0,
        yawRate: 0,
        speedMps: 0,
        speedMph: 0,
        forwardSpeedMps: 0,
        ignitionOn: false,
        engineRunning: false,
        crankingProgress: 0,
        rpm: 0,
        impactStrength: 0,
        handbrakePos: 1,
      };
      return gs;
    };

    const harbourSurfacer = (): HarbourSurfacer => {
      if (arthurTour.isActive()) return 'mechanic';
      return passengers.getOnboardId() ?? company.riding()[0] ?? 'alone';
    };

    const stepHarbourPlungeReactions = (
      plunge: HarbourPlungeState | null,
      dt: number,
      trialMode: TrialMode
    ) => {
      if (!plunge) {
        if (harbourWasPlunging) {
          harbourWasPlunging = false;
          harbourCardShown = false;
          harbourSplashHeard = 0;
          harbourBubbleDebt = 0;
          harbourFx.clear();
          setHarbourGameOver(null);
          setInHarbourUi(false);
        }
        return;
      }
      if (!harbourWasPlunging) {
        harbourWasPlunging = true;
        harbourCardShown = false;
        harbourSplashHeard = 0;
        harbourBubbleDebt = 0;
        harbourRestartState = buildHarbourRestartState(plunge);
        setInHarbourUi(true);
        // Witness camera: on the planks behind the edge, raised, a little to one side, so the car falls away below it.
        const sideX = -plunge.normalZ;
        const sideZ = plunge.normalX;
        harbourCamAnchor.set(
          plunge.edgeX - plunge.normalX * 3.5 + sideX * 6.5,
          WHARF_DECK_SPEC.topY + 3.4,
          plunge.edgeZ - plunge.normalZ * 3.5 + sideZ * 6.5
        );
        harbourCamTarget.set(plunge.edgeX + plunge.normalX * 3, HARBOUR_WATER_SURFACE_Y, plunge.edgeZ + plunge.normalZ * 3);
      }
      if (plunge.splashSeq !== harbourSplashHeard) {
        harbourSplashHeard = plunge.splashSeq;
        audioRef.current.playHarbourSplash(plunge.splashStrength);
      }
      harbourBubbleDebt += plunge.bubbleRate * 7 * dt;
      while (harbourBubbleDebt >= 1) {
        harbourBubbleDebt -= 1;
        audioRef.current.playHarbourBubble(plunge.bubbleRate);
      }
      if (!harbourCardShown && isHarbourGameOver(plunge)) {
        harbourCardShown = true;
        const isRace = trialMode === 'race';
        if (isRace) racePhase = 'finished';
        const text = harbourGameOverText(isRace);
        harbourLastLine = pickHarbourSurfacingLine(harbourSurfacer(), simRng.next(), harbourLastLine);
        const line = say(harbourLastLine, driverRef.current);
        setHarbourGameOver({ ...text, line, isRace });
      }
    };

    const stepHarbourWitnessCamera = (plunge: HarbourPlungeState, x: number, y: number, z: number, dt: number) => {
      // Follow the car down to the surface, never below it: the last shot is the empty water and the bubbles.
      harbourCamTarget.set(
        THREE.MathUtils.damp(harbourCamTarget.x, x, 3, dt),
        THREE.MathUtils.damp(harbourCamTarget.y, Math.max(y, HARBOUR_WATER_SURFACE_Y) + 0.2, 3, dt),
        THREE.MathUtils.damp(harbourCamTarget.z, z, 3, dt)
      );
      const lambda = plunge.totalT < 0.05 ? 50 : 2.2;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, harbourCamAnchor.x, lambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, harbourCamAnchor.y, lambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, harbourCamAnchor.z, lambda, dt);
      _currentLookAt.copy(harbourCamTarget);
      camera.lookAt(_currentLookAt);
      if (Math.abs(camera.fov - 50) > 0.1) {
        camera.fov = THREE.MathUtils.damp(camera.fov, 50, 3, dt);
        camera.updateProjectionMatrix();
      }
    };

    harbourRestartRef.current = () => {
      if (!harbourRestartState) return;
      const res = applyStateImpl(harbourRestartState);
      if (res.ok) {
        vehicleStateRef.current.plunge = null;
        stepHarbourPlungeReactions(null, 0, trialModeRef.current);
      }
    };

    const stepSimulation = (
      frameDt: number,
      rawWallDt: number,
      renderFrame: boolean,
      forcePushUi: boolean,
      wallNowMs = performance.now()
    ) => {
      if (disposed) return;
      elapsed += frameDt;
      if (activeMockSpeechAdvance) {
        audioRef.current.setSimClockMs(elapsed * 1000);
        activeMockSpeechAdvance(elapsed);
      }
      const simNowMs = elapsed * 1000;

      const curHoldRSessionNonce = holdRSessionNonceRef?.current ?? lastHoldRSessionNonce;
      if (curHoldRSessionNonce !== lastHoldRSessionNonce) {
        lastHoldRSessionNonce = curHoldRSessionNonce;
        holdRSimSec = 0;
        lastReportedHoldRPct = 0;
      }
      if (holdRHeldRef?.current) {
        if (frameDt > 0) {
          holdRSimSec += frameDt;
          const nextPct = Math.min(1, holdRSimSec / HOLD_R_RESET_SECONDS);
          if (holdRSimSec >= HOLD_R_RESET_SECONDS) {
            holdRSimSec = 0;
            holdRHeldRef.current = false;
            lastReportedHoldRPct = 0;
            onHoldRProgressRef.current?.(0);
            onHoldRTriggerResetRef.current?.();
          } else if (Math.abs(nextPct - lastReportedHoldRPct) >= 0.02 || forcePushUi) {
            lastReportedHoldRPct = nextPct;
            onHoldRProgressRef.current?.(nextPct);
          }
        }
      } else if (holdRSimSec > 0 || lastReportedHoldRPct > 0) {
        holdRSimSec = 0;
        lastReportedHoldRPct = 0;
        onHoldRProgressRef.current?.(0);
      }

      const state = vehicleStateRef.current;
      const controls = controlsRef.current;
      const mode = controlModeRef.current;
      const env = envRef.current;

      const curRev = envManualRevisionRef?.current ?? lightEnvOverrides.lastEnvManualRevision;
      if (curRev !== lightEnvOverrides.lastEnvManualRevision) {
        lightEnvOverrides.lastEnvManualRevision = curRev;
        lightEnvOverrides.gasStreetLampsLit = null;
        lightEnvOverrides.windowLightsLit = null;
        lightEnvOverrides.fogDensity = null;
        lightEnvOverrides.cloudCover = null;
      }

      if (frameDt > 0) {
        if (env.timePreset === 'auto') {
          env.timeHour = (env.timeHour + frameDt * 0.45) % 24;
        }

        if (env.autoWeather) {
          autoWeatherTimer += frameDt;
          if (autoWeatherTimer >= 36) {
            autoWeatherTimer = 0;
            autoRollSeed += 1;
            env.weather = pickLikelyWeather(env.dayOfYear, env.timeHour, autoRollSeed);
          }
        }
      }

      const seasonInfo = getSeasonClimateInfo(env.dayOfYear);
      env.seasonName = seasonInfo.seasonName;
      env.dateLabel = seasonInfo.dateLabel;
      env.sunriseHour = seasonInfo.sunriseHour;
      env.sunsetHour = seasonInfo.sunsetHour;
      env.temperatureC = computeAmbientTempC(env.dayOfYear, env.timeHour, env.weather);

      const targetWet =
        env.weather === 'rainy'
          ? 1.0
          : env.weather === 'cloudy'
            ? 0.14
            : env.weather === 'snowy'
              ? 0.16
              : 0.0;
      const targetSnow = env.weather === 'snowy' ? 1.0 : 0.0;

      if (frameDt > 0) {
        env.wetness = THREE.MathUtils.damp(env.wetness, targetWet, 2.2, frameDt);
        env.snowCover = THREE.MathUtils.damp(env.snowCover, targetSnow, 0.9, frameDt);
        env.windMps =
          env.weather === 'windy'
            ? 14.8 + Math.sin(elapsed * 0.85) * 3.8
            : env.weather === 'rainy'
              ? 7.8 + Math.sin(elapsed * 0.7) * 2.5
              : env.weather === 'snowy'
                ? 4.8 + Math.sin(elapsed * 0.5) * 1.4
                : env.weather === 'cloudy'
                  ? 3.2
                  : 1.8;
        env.visibilityMeters = defaultVisibilityForWeather(env.weather);
      }

      // Sync Pre-Race (open side streets) vs Race (sealed circuit + whole Start Grid & 3-2-1-GO)
      const activeTrialMode = trialModeRef.current;
      traffic.setTrialMode(activeTrialMode);
      world.setTrainRaceMode(activeTrialMode === 'race');

      // Handle Mechanic Arthur Pre-Race Guided Tour Start / Cancel triggers
      const curArthurStart = arthurTourTriggerRef?.current ?? 0;
      const curArthurCancel = arthurTourCancelTriggerRef?.current ?? 0;
      let snapCamForTourChange = false;
      if (curArthurCancel !== lastArthurTourCancel) {
        lastArthurTourCancel = curArthurCancel;
        if (arthurTour.isActive()) {
          arthurTour.cancelTour();
          audioRef.current.stopSpeech();
          passengers.setArthurTourActive(false);
          traffic.setArthurTourSuppressGrudge(false);
          prevArthurTourHudKey = '';
          setArthurTourHud(null);
          state.ignitionOn = true;
          state.engineRunning = true;
          state.rpm = Math.max(520, state.rpm);
          controls.handbrakePos = 0.5;
          snapCamForTourChange = true;
        }
      }
      if (curArthurStart !== lastArthurTourTrigger) {
        lastArthurTourTrigger = curArthurStart;
        if (activeTrialMode === 'pre-race') {
          passengers.resetAll();
          company.resetAll();
          audioRef.current.stopSpeech();
          arthurTour.startTour(state, controls);
          state.y = getRenderedGroundHeight(state.x, state.z) + 0.036;
          passengers.setArthurTourActive(true);
          traffic.setArthurTourSuppressGrudge(true);
          headLookTargetYaw = 0;
          headLookTargetPitch = 0;
          setHasMetArthur(true);
          setStartupDismissed(true);
          tourActiveRef.current = false;
          setTourActive(false);
          snapCamForTourChange = true;
        }
      }

      if (activeTrialMode !== 'race') {
        if (racePhase !== 'idle') {
          racePhase = 'idle';
          countdownSec = 0;
          lastCountdownInt = 0;
          goBannerSec = 0;
          traffic.setRaceCountdownHold(false, 1);
          setRaceCountdownBanner(null);
          setRaceFinishModal(null);
        }
      } else if (!startShieldOpenRef.current) {
        if (arthurTour.isActive()) {
          arthurTour.cancelTour();
          audioRef.current.stopSpeech();
          passengers.setArthurTourActive(false);
          traffic.setArthurTourSuppressGrudge(false);
          prevArthurTourHudKey = '';
          setArthurTourHud(null);
        }
        const curRaceTrigger = raceGridTriggerRef?.current ?? 0;
        if (curRaceTrigger !== lastRaceGridTrigger) {
          lastRaceGridTrigger = curRaceTrigger;
          // Snap Model T onto Row 2 of the Harbour Street Start Grid beside all competitors
          const gridX = -59.4;
          const gridZ = -1.35;
          const gridTerrainY = getRenderedGroundHeight(gridX, gridZ) + 0.036;
          state.x = gridX;
          state.z = gridZ;
          state.y = gridTerrainY;
          state.vx = 0;
          state.vy = 0;
          state.vz = 0;
          state.yaw = Math.PI / 2;
          state.yawRate = 0;
          state.pitch = 0;
          state.roll = 0;
          state.speedMps = 0;
          state.speedMph = 0;
          state.forwardSpeedMps = 0;
          state.ignitionOn = true;
          state.engineRunning = true;
          state.rpm = 560;
          controls.handbrakePos = 0.5;
          state.lapCount = 1;
          state.nextSector = 1;
          state.currentLapSec = 0;
          prevRaceLapCount = 1;

          contactWorld?.reset();
          traffic.stageRaceGrid();
          racePhase = 'countdown';
          countdownSec = 3.15;
          lastCountdownInt = 0;
          goBannerSec = 0;
          setRaceFinishModal(null);

          // Frame the entire whole start grid & Race Marshal above the compact dock in Orbit view
          if (cameraModeRef.current === 'orbit') {
            _currentLookAt.set(-59.8, gridTerrainY - 0.55, 0.25);
            orbitControls.target.copy(_currentLookAt);
            camera.position.set(-45.8, gridTerrainY + 5.2, -7.4);
            clampCameraOutsideBuildings(camera.position, _currentLookAt);
            camera.lookAt(_currentLookAt);
            manualOrbitResumeAt = elapsed + 4.8;
          }
        }

        if (racePhase === 'countdown') {
          countdownSec -= rawWallDt;
          const countInt = Math.ceil(countdownSec);
          if (countInt >= 1 && countInt <= 3 && countInt !== lastCountdownInt) {
            lastCountdownInt = countInt;
            audioRef.current.playRaceCountdownTick(countInt as 3 | 2 | 1);
            setRaceCountdownBanner(String(countInt) as '3' | '2' | '1');
          }
          traffic.setRaceCountdownHold(true, 0);
          if (countdownSec <= 0) {
            racePhase = 'racing';
            goBannerSec = 1.2;
            traffic.setRaceCountdownHold(false, 1);
            audioRef.current.playStarterPistolAndHorn();
            setRaceCountdownBanner('GO!');
          }
        } else if (racePhase === 'racing' && goBannerSec > 0) {
          goBannerSec -= rawWallDt;
          if (goBannerSec <= 0) {
            setRaceCountdownBanner(null);
          }
        }
      }

      // Step Mechanic Arthur's Pre-Race guided lap BEFORE vehicle physics so his real Model T inputs drive Lizzie
      const tourRes = arthurTour.step(
        frameDt,
        rawWallDt,
        state,
        controls,
        touchControlsEnabledRef.current,
        withClosedCrossing(traffic.getObstacles(), state)
      );
      if (tourRes.spokenLine && !startShieldOpenRef.current) {
        audioRef.current.speakStreetLine(tourRes.spokenLine.text, tourRes.spokenLine.speaker, false, 0.98, {
          priority: 'queue',
          protectDemo: true,
        });
      }
      if (tourRes.hornPulse) {
        audioRef.current.playHorn();
      }
      if (tourRes.justCompleted) {
        passengers.setArthurTourActive(false);
        traffic.setArthurTourSuppressGrudge(false);
        grantAchievement.current('arthurs-apprentice');
        passengerNotice =
          "You're in the driver's seat! Explore Oamaru freely or switch to Race when ready.";
        passengerNoticeUntil = simNowMs + 5200;
        snapCamForTourChange = true;
      }
      const nextTourHudKey = tourRes.hud
        ? `${tourRes.hud.phase}|${tourRes.hud.chapterTitle}|${tourRes.hud.speakerLine}|${tourRes.hud.progressPct}`
        : '';
      if (nextTourHudKey !== prevArthurTourHudKey) {
        prevArthurTourHudKey = nextTourHudKey;
        setArthurTourHud(tourRes.hud);
      }

      // Head-Look (Driver Cockpit, Chase & Bonnet): Mouse RMB/MMB drag or KeyG toggle, Gamepad right stick, Mobile 1-finger drag + opt-in gyro, KeyB look-back (±105°), KeyZ recentre
      const hl = headLookInputRef?.current;
      if (hl && hl.recentreNonce !== lastRecentreNonce) {
        lastRecentreNonce = hl.recentreNonce;
        headLookTargetYaw = 0;
        headLookTargetPitch = 0;
        gyroBaseAlpha = null;
        gyroBaseBeta = null;
        gyroYawOffset = 0;
        gyroPitchOffset = 0;
      }

      const lookCamAllowed = canFreeLookCamera();
      if (!lookCamAllowed) {
        if (mouseLookActive) releaseMouseLook(true);
        if (hl?.mouseLookLocked && cameraModeRef.current === 'orbit') {
          onMouseLookLockChangeRef.current?.(false);
        }
        touchLookPointerId = null;
      }

      gamepadLookActive = false;
      if (lookCamAllowed && typeof navigator.getGamepads === 'function') {
        const pads = navigator.getGamepads();
        for (let gpIdx = 0; gpIdx < pads.length; gpIdx++) {
          const gp = pads[gpIdx];
          if (gp && gp.connected && gp.axes.length >= 4) {
            const rx = gp.axes[2] ?? 0;
            const ry = gp.axes[3] ?? 0;
            if (Math.hypot(rx, ry) > 0.15) {
              gamepadLookActive = true;
              headLookTargetYaw = THREE.MathUtils.clamp(-rx * 1.83, -1.83, 1.83);
              headLookTargetPitch = THREE.MathUtils.clamp(
                -ry * HEAD_LOOK_MAX_PITCH,
                -HEAD_LOOK_MAX_PITCH,
                HEAD_LOOK_MAX_PITCH
              );
              if (Math.abs(headLookTargetYaw) > 0.08) {
                lastLookSideSign = headLookTargetYaw >= 0 ? 1 : -1;
              }
            }
            break;
          }
        }
      }

      if (lookCamAllowed && hl?.lookBackHeld) {
        headLookTargetYaw = (lastLookSideSign || 1) * 1.83;
        headLookTargetPitch = -0.04;
      } else if (!mouseLookActive && !hl?.mouseLookLocked && touchLookPointerId === null && !gamepadLookActive) {
        if (lookCamAllowed && hl?.gyroEnabled) {
          headLookTargetYaw = gyroYawOffset;
          headLookTargetPitch = gyroPitchOffset;
        } else {
          headLookTargetYaw = 0;
          headLookTargetPitch = 0;
        }
      }
      if (!hl?.mouseLookLocked && mouseLookFallbackHintTimerRef.current !== null) {
        window.clearTimeout(mouseLookFallbackHintTimerRef.current);
        mouseLookFallbackHintTimerRef.current = null;
        setMouseLookFallbackHintVisible(false);
      }
      headLookTargetYaw = THREE.MathUtils.clamp(headLookTargetYaw, -1.83, 1.83);
      headLookTargetPitch = THREE.MathUtils.clamp(
        headLookTargetPitch,
        -HEAD_LOOK_MAX_PITCH,
        HEAD_LOOK_MAX_PITCH
      );
      headLookYaw = THREE.MathUtils.damp(headLookYaw, headLookTargetYaw, 10.5, rawWallDt);
      headLookPitch = THREE.MathUtils.clamp(
        THREE.MathUtils.damp(headLookPitch, headLookTargetPitch, 10.5, rawWallDt),
        -HEAD_LOOK_MAX_PITCH,
        HEAD_LOOK_MAX_PITCH
      );

      const holdOnGrid = activeTrialMode === 'race' && racePhase === 'countdown';

      // Night factor and lamps for the traffic: the Kiwi and the street lighting follow the same sun.
      const earlyDaySpan = Math.max(6, env.sunsetHour - env.sunriseHour);
      const earlySunSin = Math.sin(((env.timeHour - env.sunriseHour) / earlyDaySpan) * Math.PI);
      const earlyNightFactor = THREE.MathUtils.clamp((-earlySunSin + 0.12) * 1.9, 0, 1);
      const lightsOnPreview =
        headlightsManualRef.current !== null
          ? headlightsManualRef.current
          : env.timeHour < env.sunriseHour ||
            env.timeHour > env.sunsetHour ||
            env.weather === 'rainy' ||
            env.weather === 'snowy';
      const weekday = get1914CalendarInfo(env.dayOfYear).weekday;
      const tickTraffic = (dt: number, tickTime: number) => {
        traffic.update(dt, tickTime, env.windMps, lightsOnPreview, {
          vehicle: state.vehicle,
          x: state.x,
          z: state.z,
          yaw: state.yaw,
          speedMps: state.speedMps,
          badDrivingIntensity: badDrivingForTraffic,
          hornJustFired: hornForTraffic,
          surface: state.currentSurface,
          trialMode: activeTrialMode,
          nightFactor: earlyNightFactor,
          lapCount: state.lapCount,
          crossings: railway.crossings,
        });
        hornForTraffic = false;
      };
      traffic.beginFrame();

      // Fixed 120 Hz ticks: the car, what it runs into, then the traffic around it (during Arthur's tour use standard gear logic so Low/High shifts cleanly in any control mode)
      state.vehicle = vehicleInPlay(vehicleChoiceRef.current, activeTrialMode, tourRes.active);
      vehicleRig.show(state.vehicle);
      const physicsMode: ControlMode = tourRes.active ? 'standard' : mode;
      if (frameDt > 0) {
        // U-059: the harbour shunter (loco and wagon) is solid too, met as two boxes that follow the curves.
        const asObstacle = (t: ReturnType<typeof world.getTrainObstacles>[number]): DynamicObstacle => ({
          x: t.x,
          z: t.z,
          radius: 3,
          kind: 'vehicle',
          restitution: 0.2,
          vx: t.vx,
          vz: t.vz,
          box: t.box,
          yaw: t.yaw,
        });
        // C-026: so is the train on the main line, which moves with every tick.
        const mainLine = railway.vehicles().map(asObstacle);
        const trainObstacles = [...world.getTrainObstacles(frameDt).map(asObstacle), ...mainLine];
        const dynObstacles = trainObstacles.length ? [...traffic.getObstacles(), ...trainObstacles] : traffic.getObstacles();
        simTicker.advance(frameDt, elapsed, (dt, tickTime) => {
          tickCarAndContacts(contactWorld, state, dynObstacles, {
            onTouch: (obs, obsIndex, inbound) => {
              contactLog.push({
                t: Number(tickTime.toFixed(2)),
                obsIndex,
                kind: obs.kind,
                actorType: obs.actorType ?? null,
                actorIdx: obs.actorIdx ?? null,
                x: Number(state.x.toFixed(2)),
                z: Number(state.z.toFixed(2)),
                speedMph: Number(state.speedMph.toFixed(2)),
                inbound: Number(inbound.toFixed(3)),
                tourActive: tourRes.active,
              });
              if (contactLog.length > 400) contactLog.shift();
            },
            strikeActor: traffic.notifyActorCollision,
            onLivingHit: (obs) => {
              if (tickTime * 1000 - actorPenaltyCooldownAt <= 2400) return;
              actorPenaltyCooldownAt = tickTime * 1000;
              state.courtesyScore = Math.max(0, state.courtesyScore - (obs.kind === 'animal' ? 7 : 9));
            },
          }, (mover) => {
            wandering = wander(driverRow(driverRef.current).drives.manner, tickTime, state.speedMps, { trialMode: activeTrialMode, lesson: tourRes.active || tourActiveRef.current });
            const steered = wandering ? { ...controls, steer: Math.max(-1, Math.min(1, controls.steer + wandering)) } : controls;
            stepVehiclePhysics(state, steered, physicsMode, env, dt, activeTrialMode, holdOnGrid, mover);
            // C-026: Rapier has just moved the car against the train where it stood, with its speed; now the train moves too.
            railway.step(dt, { hour: env.timeHour, weekday, car: state });
            railway.vehicles().forEach((v, i) => mainLine[i] && Object.assign(mainLine[i], asObstacle(v)));
          }, dropContactWorld);
          tickTraffic(dt, tickTime);
        });
      } else {
        // A still frame (a scene was just loaded): put the figures where the state says, move nothing.
        tickTraffic(0, elapsed);
      }
      // C-092: physics no longer writes localStorage; a finished lap is saved here, when lapCount rises.
      if (lapSaveState !== state || state.lapCount < lapSaveCount) {
        lapSaveState = state;
        lapSaveCount = state.lapCount;
      } else if (state.lapCount > lapSaveCount) {
        lapSaveCount = state.lapCount;
        const prevRec = loadTrialRecords();
        saveTrialRecords({
          bestLapSec: state.bestLapSec,
          bestCourtesy: Math.max(prevRec.bestCourtesy, Math.round(state.courtesyScore)),
          errandsCompleted: prevRec.errandsCompleted,
        });
      }
      stepHarbourPlungeReactions(state.plunge, frameDt, activeTrialMode);

      if (state.staticContactSeq !== lastStaticContactSeq) {
        lastStaticContactSeq = state.staticContactSeq;
        staticContactLog.push({
          t: Number(elapsed.toFixed(2)),
          label: state.staticContactLabel,
          x: Number(state.x.toFixed(2)),
          z: Number(state.z.toFixed(2)),
          speedLostMph: Number((state.staticContactSpeedLostMps * 2.23694).toFixed(2)),
          speedMph: Number(state.speedMph.toFixed(2)),
        });
        if (staticContactLog.length > 200) staticContactLog.shift();
      }

      if (state.backfireTrigger !== lastBackfireCount) {
        lastBackfireCount = state.backfireTrigger;
        audioRef.current.playBackfirePop();
      }
      if (state.crankKickbackWarning && !prevKickbackWarning) {
        audioRef.current.playCrankKickback();
      }
      prevKickbackWarning = state.crankKickbackWarning;

      const curHornCount = hornTriggerRef?.current ?? lastHornCount;
      const hornFired = curHornCount !== lastHornCount;
      lastHornCount = curHornCount;

      const isSpeeding = state.speedMph > 21;
      const isSpeedingForTraffic = activeTrialMode !== 'race' && isSpeeding;
      const isOffroadBad = isSoftSurface(state.currentSurface) && state.speedMps > SKID_MIN_SPEED_MPS;
      const isSkidding = isSliding(state.slideIntensity, state.speedMps);
      const instantBad =
        state.impactStrength > 0.24 || isSpeedingForTraffic || isOffroadBad || isSkidding || hornFired;

      if (instantBad) {
        const boost =
          state.impactStrength > 0.24
            ? 1.0
            : isSkidding || isOffroadBad
              ? 0.9
              : isSpeedingForTraffic
                ? 0.82
                : 0.75;
        badDrivingMomentum = Math.max(badDrivingMomentum, boost);
      } else {
        badDrivingMomentum = Math.max(0, badDrivingMomentum - frameDt * 0.42);
      }

      // The traffic hears about this frame's driving on its next tick.
      badDrivingForTraffic = badDrivingMomentum;
      if (hornFired) hornForTraffic = true;

      if (contactWorld) loosePropMeshes?.update(contactWorld.loosePropPoses());
      const runningTrain = railway.train();
      const mainVehicles = railway.vehicles();
      world.setMainLineTrain(mainVehicles, runningTrain?.dir ?? 1);
      world.update(elapsed, env.timeHour);
      // The nearer engine is the one heard and drawn on the map.
      const distTo = (p: { x: number; z: number }) => Math.hypot(p.x - state.x, p.z - state.z);
      const shunterPos = world.getTrainPos();
      const trainPos =
        mainVehicles.length && distTo(mainVehicles[0]) < distTo(shunterPos)
          ? { x: mainVehicles[0].x, z: mainVehicles[0].z }
          : shunterPos;
      const raceStandings = traffic.getRaceStandings(state.x, state.z, state.lapCount);
      state.racePosition = raceStandings.find((s) => s.isPlayer)?.rank ?? 1;
      state.raceTotalEntrants = raceStandings.length;

      if (activeTrialMode === 'race' && racePhase === 'racing' && state.lapCount > prevRaceLapCount) {
        const completedLap = prevRaceLapCount;
        prevRaceLapCount = state.lapCount;
        audioRef.current.playRaceFinishBell();
        setRaceFinishModal({
          standings: raceStandings,
          lapSec: state.lastLapSec ?? state.currentLapSec,
          courtesyScore: Math.round(state.courtesyScore),
          lapCompleted: completedLap,
        });
      }

      const spatialHints = traffic.getSpatialAudioHints(state.x, state.z, state.yaw, trainPos);
      audioRef.current.update(state, env, spatialHints);
      audioRef.current.stepSpeechQueue();

      // C-026: the engine whistles for the crossing; the keeper calls out to a car that comes up to his flag.
      if (runningTrain && !runningTrain.whistled && railway.crossings.some((c) => c.closed)) {
        runningTrain.whistled = true;
        audioRef.current.playCrossingWhistle(Math.max(0.15, 1 - distTo(mainVehicles[0]) / 220), spatialHints.trainPan);
      }
      const thamesCrossing = railway.crossings[0];
      if (!thamesCrossing.closed) {
        keeperSaid = 'none';
      } else if (keeperSaid !== 'ran' && !tourRes.active && Math.abs(state.x - thamesCrossing.x) < 9) {
        const dz = thamesCrossing.z - state.z;
        const towards = dz * Math.cos(state.yaw) > 0;
        const passedFlag = Math.abs(dz) < CROSSING_STOP_M - 1 && state.speedMps > 0.8 && towards;
        const say = passedFlag ? 'ran' : Math.abs(dz) < 42 && towards && keeperSaid === 'none' ? 'hold' : null;
        if (say && audioRef.current.canInterruptNow('crossing')) {
          keeperSaid = say;
          keeperCursor += 1;
          const text = pickCrossingKeeperLine(say, keeperCursor);
          dialogueId += 1;
          dialogueExpireAt = simNowMs + 4600;
          setDialogue({ id: dialogueId, speaker: 'Crossing keeper', location: 'Thames Street crossing', text, isScolding: say === 'ran' });
          audioRef.current.speakStreetLine(text, 'Dockworker', say === 'ran', 1.0, { category: 'crossing' });
        }
      }

      if (spatialHints.piperJustHit) {
        audioRef.current.playBagpipeDeflateCrash(spatialHints.piperPan);
        state.impactStrength = Math.max(state.impactStrength, 0.54);
        state.courtesyScore = Math.max(0, state.courtesyScore - 16);
        lastScoldAt = simNowMs;
        const entry = pickScoldingLine('piperHit', piperHitCursor);
        piperHitCursor += 1;
        dialogueId += 1;
        dialogueExpireAt = simNowMs + 5200;
        setDialogue({
          id: dialogueId,
          speaker: entry.role,
          location: spatialHints.nearestClusterLabel,
          text: entry.text,
          isScolding: true,
        });
        audioRef.current.speakStreetLine(entry.text, entry.role, true, 1.0);
      }

      if (spatialHints.kiwiEscapedJustNow) {
        audioRef.current.playKiwiCall(spatialHints.kiwiPan);
        state.courtesyScore = Math.max(0, state.courtesyScore - 15);
        lastScoldAt = simNowMs;
        scoldCursor += 1;
        const entry = pickScoldingLine('kiwiGrudge', scoldCursor);
        dialogueId += 1;
        dialogueExpireAt = simNowMs + 5600;
        setDialogue({
          id: dialogueId,
          speaker: entry.role,
          location: 'Oamaru Night Watch',
          text: entry.text,
          isScolding: true,
        });
        audioRef.current.speakStreetLine(entry.text, entry.role, true, 1.0);
      }

      if (spatialHints.grudgeShoutJustNow) {
        // C-089: the grudge is people shouting, not weapons; only a spoken line and its subtitle.
        // C-100: a shout never cuts off a live warning or another shout (category 'grudge', lowest rank).
        if (simNowMs - lastScoldAt > 4400 && audioRef.current.canInterruptNow('grudge')) {
          lastScoldAt = simNowMs;
          scoldCursor += 1;
          const entry = pickScoldingLine('grudgeShout', scoldCursor);
          dialogueId += 1;
          dialogueExpireAt = simNowMs + 4500;
          setDialogue({
            id: dialogueId,
            speaker: entry.role,
            location: spatialHints.nearestClusterLabel,
            text: entry.text,
            isScolding: true,
          });
          audioRef.current.speakStreetLine(entry.text, entry.role, true, 0.96, { category: 'grudge' });
        }
      }

      if (spatialHints.barrelHitJustNow) {
        audioRef.current.playBarrelThump(spatialHints.barrelPan);
        state.impactStrength = Math.max(state.impactStrength, 0.56);
        if (simNowMs - lastScoldAt > 3600) {
          lastScoldAt = simNowMs;
          scoldCursor += 1;
          const entry = pickScoldingLine('beerBarrel', scoldCursor);
          dialogueId += 1;
          dialogueExpireAt = simNowMs + 4600;
          setDialogue({
            id: dialogueId,
            speaker: entry.role,
            location: 'North Otago Brewery Dray',
            text: entry.text,
            isScolding: true,
          });
          audioRef.current.speakStreetLine(entry.text, entry.role, true, 0.96);
        }
      }

      // Constable Finch stop-to-clear check for the nocturnal Kiwi grudge
      if (spatialHints.kiwiGrudgeActive) {
        const distFinch = Math.hypot(
          state.x - SPEED_TRAP_ZONE.constableX,
          state.z - SPEED_TRAP_ZONE.constableZ
        );
        if (distFinch < 9.5 && state.speedMph < 2.5) {
          traffic.clearKiwiGrudge();
          state.courtesyScore = Math.max(0, state.courtesyScore - 12);
          lastScoldAt = simNowMs;
          scoldCursor += 1;
          const entry = pickScoldingLine('kiwiCleared', scoldCursor);
          dialogueId += 1;
          dialogueExpireAt = simNowMs + 5600;
          setDialogue({
            id: dialogueId,
            speaker: entry.role,
            location: 'Thames North Beat',
            text: entry.text,
            isScolding: true,
          });
          audioRef.current.speakStreetLine(entry.text, entry.role, true, 1.0);
          passengerNotice = 'Town grudge cleared by Constable Finch. He has your number in his notebook.';
          passengerNoticeUntil = simNowMs + 4200;
        }
      }

      // Errand progression check (Pre-Race only)
      const curErrand = errandStateRef.current;
      if (
        activeTrialMode !== 'race' &&
        simNowMs > errandCooldownUntil &&
        (curErrand.phase === 'to-pickup' || curErrand.phase === 'to-dropoff')
      ) {
        const job = OAMARU_ERRANDS[curErrand.errandIndex];
        const target = curErrand.phase === 'to-pickup' ? job.pickup : job.dropoff;
        const distToStop = Math.hypot(state.x - target.x, state.z - target.z);
        if (distToStop < 16 && state.speedMph < 10.5) {
          errandCooldownUntil = simNowMs + 2000;
          audioRef.current.playErrandChime();
          if (curErrand.phase === 'to-pickup') {
            onErrandUpdateRef.current((prev) => ({
              ...prev,
              phase: 'to-dropoff',
              statusMessage: `Collected from ${job.pickup.label}. Head to ${job.dropoff.label}.`,
            }));
          } else {
            const prevRec = loadTrialRecords();
            saveTrialRecords({
              bestLapSec: state.bestLapSec ?? prevRec.bestLapSec,
              bestCourtesy: Math.max(prevRec.bestCourtesy, Math.round(state.courtesyScore)),
              errandsCompleted: prevRec.errandsCompleted + 1,
            });
            grantAchievement.current('harbour-master');
            onErrandUpdateRef.current((prev) => ({
              ...prev,
              phase: 'completed',
              completedCount: prev.completedCount + 1,
              cleanStreak: state.courtesyScore >= 85 ? prev.cleanStreak + 1 : 0,
              statusMessage: job.rewardNote,
            }));
          }
        }
      }

      if ((resetTriggerRef?.current ?? 0) !== lastResetCount) {
        lastResetCount = resetTriggerRef?.current ?? 0;
        passengers.resetAll();
        company.resetAll();
        // Persistent nocturnal Kiwi grudge stays remembered across vehicle resets—only Constable Finch clears it!
        if (arthurTour.isActive()) {
          arthurTour.cancelTour();
          passengers.setArthurTourActive(false);
          traffic.setArthurTourSuppressGrudge(false);
          prevArthurTourHudKey = '';
          setArthurTourHud(null);
        }
        autoDropoffDwellSec = 0;
        passengerNotice = null;
        liveFocusKey = null;
        liveFocusUntil = -1;
        tourActiveRef.current = false;
        setTourActive(false);
        setTourStepIdx(0);
      }

      if (state.impactStrength > 0.35) {
        lastImpactAt = simNowMs;
      }

      if (driverRef.current !== shownDriver) {
        shownDriver = driverRef.current;
        modelT.setPlayer(driverRow(shownDriver).figure);
        company.setDriver(shownDriver);
      }
      const pUpdate = passengers.update(frameDt, elapsed, state, activeTrialMode);
      let curOnboardId = passengers.getOnboardId();

      // Race rules: only Baa-bara the Merino Sheep rides aboard during Race mode
      if (activeTrialMode === 'race' && curOnboardId && !getPassengerById(curOnboardId).allowedInRace) {
        const steppedOut = passengers.unloadPassenger(state.x, state.z, false);
        curOnboardId = null;
        autoDropoffDwellSec = 0;
        liveFocusKey = null;
        liveFocusUntil = -1;
        if (tourActiveRef.current) {
          tourActiveRef.current = false;
          setTourActive(false);
        }
        if (steppedOut) {
          passengerNotice = `Race Rules: ${steppedOut.shortName} stepped clear. Only Baa-bara rides in the Race!`;
          passengerNoticeUntil = simNowMs + 4200;
          speakPassengerDialogue(
            steppedOut.shortName,
            steppedOut.voiceRole,
            'Race Start Rules',
            steppedOut.raceDeclineLine,
            true
          );
        }
      }

      const curPassengerAction = passengerActionTriggerRef?.current ?? lastPassengerActionCount;
      const passengerActionTriggered = curPassengerAction !== lastPassengerActionCount;
      lastPassengerActionCount = curPassengerAction;

      const riding = company.waiting();
      // No seat left for a fare: the key sets the last friend down instead of offering a seat there is not.
      const waitingFare =
        curOnboardId === null && pUpdate.nearbyWaiting && company.roomForFare(asRider(pUpdate.nearbyWaiting.id)) ? pUpdate.nearbyWaiting : null;
      const nearest = waitingFare && pUpdate.nearbyDist <= (riding?.distM ?? Infinity) ? waitingFare.id : (riding?.row.id ?? null);
      const action = rideAction({
        fare: curOnboardId,
        fareArrived: pUpdate.atPreferredDropoff,
        waiting: nearest,
        aboard: company.boarded(),
      });
      const actionName = action && nameOfRider(action.id);

      if (passengerActionTriggered && action) {
        if (action.kind === 'unload' && state.speedMph > 16) {
          passengerNotice = 'Slow down under 16 mph to unload safely!';
          passengerNoticeUntil = simNowMs + 2600;
        } else if (action.kind === 'board' && state.speedMph > 14) {
          passengerNotice = `Slow below 14 mph to pick up ${actionName}!`;
          passengerNoticeUntil = simNowMs + 2600;
        } else if (isCompany(action.id)) {
          if (action.kind === 'board') boardCompany(action.id);
          else setDownCompany(action.id);
        } else if (action.kind === 'unload') {
          const unloaded = passengers.unloadPassenger(state.x, state.z, pUpdate.atPreferredDropoff);
          curOnboardId = null;
          autoDropoffDwellSec = 0;
          liveFocusKey = null;
          liveFocusUntil = -1;
          if (tourActiveRef.current) {
            tourActiveRef.current = false;
            setTourActive(false);
          }
          if (unloaded) {
            audioRef.current.playPassengerBell(false);
            if (pUpdate.atPreferredDropoff) {
              state.courtesyScore = Math.min(100, state.courtesyScore + 10);
              grantAchievement.current('harbour-master');
              passengerNotice = `Dropped off ${unloaded.shortName} at ${unloaded.dropoffLabel}!`;
              passengerNoticeUntil = simNowMs + 3500;
              speakPassengerDialogue(
                unloaded.shortName,
                unloaded.voiceRole,
                unloaded.dropoffLabel,
                unloaded.dropoffSuccessLine,
                true
              );
            } else {
              passengerNotice = `${unloaded.shortName} stepped out onto the kerb.`;
              passengerNoticeUntil = simNowMs + 2800;
              speakPassengerDialogue(
                unloaded.shortName,
                unloaded.voiceRole,
                spatialHints.nearestClusterLabel,
                unloaded.earlyUnloadLine,
                true
              );
            }
          }
        } else if (boardPassengerWithDialogue(getPassengerById(action.id), { startLesson: true, trialMode: activeTrialMode })) {
          curOnboardId = action.id;
        }
      }

      // Friendly auto-dropoff when stopped cleanly at a non-instructor passenger's preferred destination
      if (curOnboardId && curOnboardId !== 'mechanic' && pUpdate.atPreferredDropoff && state.speedMph < 2.8) {
        autoDropoffDwellSec += frameDt;
        if (autoDropoffDwellSec >= 1.1) {
          const unloaded = passengers.unloadPassenger(state.x, state.z, true);
          curOnboardId = null;
          autoDropoffDwellSec = 0;
          if (unloaded) {
            audioRef.current.playPassengerBell(false);
            state.courtesyScore = Math.min(100, state.courtesyScore + 10);
            grantAchievement.current('harbour-master');
            passengerNotice = `Arrived! ${unloaded.shortName} hopped out at ${unloaded.dropoffLabel}!`;
            passengerNoticeUntil = simNowMs + 3800;
            speakPassengerDialogue(
              unloaded.shortName,
              unloaded.voiceRole,
              unloaded.dropoffLabel,
              unloaded.dropoffSuccessLine,
              true
            );
          }
        }
      } else {
        autoDropoffDwellSec = 0;
      }

      // Evaluate continuous driving milestone achievements (only after leaving Start Shield)
      if (!startShieldOpenRef.current) {
        if (state.engineRunning) {
          grantAchievement.current('first-start', false);
        }
        if (Math.hypot(state.x - 42, state.z - 196) < 44 && state.speedMps > 0.25) {
          grantAchievement.current('wanbrow-climber');
        }
        if ((env.weather === 'rainy' || env.weather === 'snowy') && state.speedMps > 1.5) {
          grantAchievement.current('four-seasons');
        }
        if (state.lapCount >= 2 && state.courtesyScore >= 90 && !spatialHints.piperDown) {
          grantAchievement.current('oamaru-gentleman');
        }
      }

      company.update({
        dt: frameDt, elapsed, car: state, camera: camera.position, trialMode: activeTrialMode, pickUp: !tourRes.active,
        fare: curOnboardId ? asRider(curOnboardId) : null,
        lesson: tourRes.occupantMode === 'arthur-driver',
        seatSwap: tourRes.occupantMode === 'handover' ? tourRes.handoverT : null,
        dogInFront: dogInFrontRef.current,
      });
      const fareSeat = curOnboardId && company.seats()[curOnboardId];
      if (fareSeat) passengers.sit(seatIn(state.vehicle, fareSeat));

      if (passengerNotice && simNowMs > passengerNoticeUntil) {
        passengerNotice = null;
      }

      // Funny protest when slowing past another waving hitchhiker with a fare aboard (max 1!)
      if (
        !passengerActionTriggered &&
        curOnboardId &&
        pUpdate.nearbyWaiting &&
        pUpdate.nearbyWaiting.id !== curOnboardId &&
        state.speedMph < 12 &&
        simNowMs - lastFullCarLineAt > 8500 &&
        simNowMs - lastScoldAt > 3500
      ) {
        lastFullCarLineAt = simNowMs;
        const waver = pUpdate.nearbyWaiting;
        speakPassengerDialogue(
          waver.shortName,
          waver.voiceRole,
          'One Fare at a Time',
          waver.fullCarLine,
          false
        );
      }

      // U-061: one rule table (src/sim/badDriving.ts); a slide on grass or mud is 'offroad', never 'skid'.
      const badReason: BadDrivingReason | null = classifyBadDriving({
        impactStrength: state.impactStrength,
        trialMode: activeTrialMode,
        nearestCrowdDist: spatialHints.nearestCrowdDist,
        speedMph: state.speedMph,
        speedMps: state.speedMps,
        surface: state.currentSurface,
        tyreSlip: state.slideIntensity,
        hornFired,
        sheepPanicIntensity: spatialHints.sheepPanicIntensity,
        badDrivingMomentum,
      });

      const arthurLessonActive = curOnboardId === 'mechanic' && tourActiveRef.current;
      const demoSpeechLocked = arthurLessonActive || audioRef.current.isDemoSpeechActive();

      // What has just happened to whoever rides along.
      let rideEvt: PassengerRideEvent | null = null;
      if (state.impactStrength > 0.25) rideEvt = 'bump';
      else if (hornFired) rideEvt = 'horn';
      else if (isSkidding) rideEvt = 'skid';
      else if (spatialHints.lateRacePressure && curOnboardId === 'sheep') rideEvt = 'race_pressure';
      else if (isSpeeding) rideEvt = 'speeding';
      else if (spatialHints.piperProximity > 0.48 && !spatialHints.piperDown) rideEvt = 'near_piper';
      // Not kept for later: a call that comes while somebody speaks is not heard.
      const dogsCalled = traffic.takeDogCall();
      // Friends and dogs leave the talking to a fare, and say nothing while the car stands.
      const companyRemarkDue =
        company.riding().length > 0 &&
        curOnboardId === null &&
        frameDt > 0 &&
        (rideEvt !== null || state.speedMph > 4) &&
        !audioRef.current.isSpeechBusy() &&
        simNowMs - companySpokeAt > COMPANY_PAUSE_SEC[rideEvt ? 'event' : 'idle'] * 1000 &&
        simNowMs - lastScoldAt > 4200;

      // U-078: some drivers talk to themselves, and none of those lets the other one pass without a word.
      const atTheWheel = driverRow(driverRef.current);
      const { talks } = atTheWheel.drives;
      const passed = talks && company.inStreet().find(({ row }) => row.drives?.talks && row.drives.talks !== talks);
      const sinceScoldSec = (simNowMs - lastScoldAt) / 1000;
      const driverMaySpeak = !!talks && frameDt > 0 && sinceScoldSec > AFTER_SCOLD_SEC.other;
      const passes = !!passed && passWatch.due(passed.distM, state.speedMps) && frameDt > 0 && sinceScoldSec > AFTER_SCOLD_SEC.pass;
      const speaksOf =
        driverMaySpeak && !audioRef.current.isSpeechBusy()
          ? talkEvent({
              silentSec: (simNowMs - driverSpokeAt) / 1000,
              happened: rideEvt === 'race_pressure' ? null : rideEvt,
              wandered: hasWandered(atTheWheel.drives.manner, wandering),
              rolling: state.speedMph > 4,
            })
          : null;

      if (startShieldOpenRef.current || tourRes.active) {
        // Wait until the Start Shield modal or Arthur's Guided Tour finishes before triggering ambient street voices
        lastChatAt = simNowMs - 6000;
        if (dialogueExpireAt > 0) {
          dialogueExpireAt = 0;
          setDialogue(null);
        }
      } else if (demoSpeechLocked) {
        // Protect Mechanic Arthur's control demonstration speech from being interrupted by touching horn, pedals, or brakes
        lastChatAt = simNowMs - 4000;
      } else if (
        spatialHints.kiwiGrudgeActive &&
        spatialHints.nearestCrowdDist < 22 &&
        simNowMs - lastScoldAt > 11000 &&
        audioRef.current.canInterruptNow('grudge')
      ) {
        lastScoldAt = simNowMs;
        scoldCursor += 1;
        const entry = pickScoldingLine('kiwiGrudgeRemembered', scoldCursor, activeTrialMode);
        dialogueId += 1;
        dialogueExpireAt = simNowMs + 4800;
        setDialogue({
          id: dialogueId,
          speaker: entry.role,
          location: spatialHints.nearestClusterLabel,
          text: entry.text,
          isScolding: true,
        });
        audioRef.current.speakStreetLine(entry.text, entry.role, true, 0.96, { category: 'grudge' });
      } else if (badReason && simNowMs - lastScoldAt > 3800) {
        lastScoldAt = simNowMs;
        const penalty =
          badReason === 'impact' ? 14 : badReason === 'livestock' ? 6 : badReason === 'offroad' || badReason === 'skid' ? 4 : 3;
        state.courtesyScore = Math.max(0, state.courtesyScore - penalty);

        // C-100: the penalty always applies, but a warning is only spoken (and subtitled) when it would
        // not cut off a live warning of the same or a higher rank, and its own kind is past the cooldown.
        if (audioRef.current.canInterruptNow(badReason)) {
          scoldCursor += 1;
          const entry = pickScoldingLine(badReason, scoldCursor, activeTrialMode);
          dialogueId += 1;
          dialogueExpireAt = simNowMs + 4500;
          setDialogue({
            id: dialogueId,
            speaker: entry.role,
            location: spatialHints.nearestClusterLabel,
            text: entry.text,
            isScolding: true,
          });
          audioRef.current.speakStreetLine(entry.text, entry.role, true, 0.95, { category: badReason });
        }
      } else if (talks && passed && passed.row.id === answerFrom && !audioRef.current.isSpeechBusy() && simNowMs - driverSpokeAt > ANSWER_AFTER_SEC * 1000) {
        answerFrom = null;
        const line = passed.distM < ANSWER_WITHIN_M ? passingLine(passed.row.drives!.talks!, talks, driverTalkCursor++) : null;
        driverSpokeAt = companySpokeAt = lastPassengerBanterAt = simNowMs;
        if (line) speakPassengerDialogue(passed.row.name, passed.row.voiceRole, 'From the footpath', line, false, { priority: 'passenger', allowRepeat: true });
      } else if (talks && (passes || speaksOf)) {
        const n = driverTalkCursor++;
        const line = passes ? passingLine(talks, passed!.row.drives!.talks!, n) : drivingLine(talks, speaksOf!, n);
        if (passes) {
          passWatch.spoken();
          answerFrom = passed!.row.id as DriverId;
        }
        // Whoever rides along lets them finish, and answers or not at the usual pace.
        driverSpokeAt = companySpokeAt = lastPassengerBanterAt = simNowMs;
        if (line) speakPassengerDialogue(atTheWheel.name, atTheWheel.voiceRole, 'At the wheel', line, passes, { priority: 'passenger', allowRepeat: true });
      } else if (dogsCalled && !audioRef.current.isSpeechBusy()) {
        // The ball game on the green (dogPlay.ts): Gilles and Amanda take turns to call (dogCalls.ts).
        const { who, text } = dogCall(dogsCalled, dogCallCursor++);
        const row = companyRow(who);
        speakPassengerDialogue(row.name, row.voiceRole, 'To the dogs', text, false, { priority: 'passenger', allowRepeat: true });
      } else if (companyRemarkDue) {
        companySpokeAt = simNowMs;
        const remark = company.remark(rideEvt && rideEvt !== 'race_pressure' ? rideEvt : 'slow_cruise', companyCursor++);
        if (remark) {
          speakPassengerDialogue(remark.row.name, remark.row.voiceRole, remark.place, remark.text, false, {
            priority: 'passenger',
            allowRepeat: true,
          });
        }
      } else if (curOnboardId) {
        // Active passenger reacts dynamically to bumps, horn, skids, speeding, bagpiper, late-race barrels, or gives Ford T lessons!
        const cooldownMs = rideEvt ? 4800 : 9800;
        if (
          !audioRef.current.isSpeechBusy() &&
          simNowMs - lastPassengerBanterAt > cooldownMs &&
          simNowMs - lastScoldAt > 4200
        ) {
          lastPassengerBanterAt = simNowMs;
          passengerBanterCursor += 1;
          const spec = getPassengerById(curOnboardId);
          const line = pickPassengerRideLine(
            curOnboardId,
            rideEvt ?? 'slow_cruise',
            passengerBanterCursor,
            state,
            mode,
            activeTrialMode,
            touchControlsEnabledRef.current
          );
          speakPassengerDialogue(
            spec.shortName,
            spec.voiceRole,
            curOnboardId === 'mechanic' ? 'Ford T Lesson' : `En route: ${spec.dropoffLabel}`,
            line,
            rideEvt !== null,
            { priority: 'passenger', allowRepeat: true }
          );
        }
      } else if (
        frameDt > 0 &&
        !badReason &&
        !audioRef.current.isSpeechBusy() &&
        spatialHints.nearestCrowdDist < 17.5 &&
        (activeTrialMode === 'race' ? state.speedMph < 32 : state.speedMph < 18) &&
        simNowMs - lastChatAt > 9500 &&
        simNowMs - driverSpokeAt > CAPTION_SEC * 1000 &&
        simNowMs - lastScoldAt > 4600
      ) {
        lastChatAt = simNowMs;
        chatCursor += 1;
        const entry = pickCasualStreetLine(chatCursor, activeTrialMode);
        dialogueId += 1;
        dialogueExpireAt = simNowMs + 4600;
        const vol = Math.min(0.88, 0.45 + spatialHints.crowdProximity * 0.45);
        setDialogue({
          id: dialogueId,
          speaker: entry.role,
          location: spatialHints.nearestClusterLabel,
          text: entry.text,
          isScolding: false,
        });
        audioRef.current.speakStreetLine(entry.text, entry.role, false, vol);
      }

      if (dialogueExpireAt > 0 && simNowMs > dialogueExpireAt) {
        dialogueExpireAt = 0;
        setDialogue(null);
      }
      if (sheepSubtitleExpireAt > 0 && simNowMs > sheepSubtitleExpireAt) {
        sheepSubtitleExpireAt = 0;
        setSheepSubtitle(null);
      }

      // Seasonal Solar / Lunar Arc (using Oamaru 45.1°S sunriseHour & sunsetHour)
      const h = env.timeHour;
      const daySpan = Math.max(6, env.sunsetHour - env.sunriseHour);
      const sunAngle = ((h - env.sunriseHour) / daySpan) * Math.PI;
      const sunSin = Math.sin(sunAngle);
      const dayFactor = THREE.MathUtils.clamp((sunSin + 0.1) / 0.65, 0, 1);
      const duskFactor = THREE.MathUtils.clamp(1 - Math.abs(sunSin) * 2.8, 0, 1);
      const nightFactor = THREE.MathUtils.clamp((-sunSin + 0.12) * 1.9, 0, 1);

      sky.zenith.copy(_cNightSky).lerp(_cZenithDay, dayFactor);
      sky.horizon.copy(_cHorizonDay);
      if (duskFactor > 0.05) {
        sky.zenith.lerp(_cZenithDusk, duskFactor * 0.55);
        sky.horizon.lerp(_cDuskSky, duskFactor * 0.72);
        sky.horizon.lerp(_cHorizonApricot, duskFactor * 0.28);
      }
      sky.zenith.lerp(_cNightSky, nightFactor);
      sky.horizon.lerp(_cHorizonNight, nightFactor);
      sky.ground.copy(_cGroundDay).lerp(_cNightSky, nightFactor * 0.85);
      const weatherSky =
        env.weather === 'cloudy'
          ? _cCloudySky
          : env.weather === 'rainy'
            ? _cRainSky
            : env.weather === 'snowy'
              ? _cSnowSky
              : env.weather === 'windy'
                ? _cWindSky
                : null;
      if (weatherSky) {
        const pull = env.weather === 'windy' ? 0.35 : 0.62;
        sky.zenith.lerp(weatherSky, pull * (1 - nightFactor * 0.45));
        sky.horizon.lerp(weatherSky, pull * 0.72 * (1 - nightFactor * 0.45));
      }
      sky.night.value = nightFactor;
      _cSkyCurrent.copy(sky.horizon);

      bgColor.copy(sky.horizon);
      fog.color.copy(sky.horizon);

      if (lightEnvOverrides.fogDensity !== null) {
        fog.density = lightEnvOverrides.fogDensity;
      } else {
        const targetFogDensity =
          env.weather === 'snowy'
            ? 0.015
            : env.weather === 'rainy'
              ? 0.011
              : env.weather === 'cloudy'
                ? 0.0068
                : env.weather === 'windy'
                  ? 0.0058
                  : 0.0042 + duskFactor * 0.0015;
        fog.density = frameDt > 0 ? THREE.MathUtils.damp(fog.density, targetFogDensity, 3.0, frameDt) : targetFogDensity;
      }

      // C-116 part 2b: the sun's bearing and height come from astronomy on the 1914 NZ Mean Time clock
      // (render/lightingTable.ts), its colour and strength from the lighting table rows by elevation.
      const solar = solarPosition(env.dayOfYear, env.timeHour);
      const sunWorld = sunWorldDirection(solar);
      const shadowLead = 12;
      sunLight.position.set(state.x + sunWorld.x * SUN_LIGHT_DIST, sunWorld.y * SUN_LIGHT_DIST, state.z + sunWorld.z * SUN_LIGHT_DIST);
      sunLight.target.position.set(
        state.x + Math.sin(state.yaw) * shadowLead,
        state.y,
        state.z + Math.cos(state.yaw) * shadowLead
      );
      // Bias shadow ortho box ahead of the camera so cornice and car shadows
      // read sharper where the player is looking (Pass 1).
      camera.getWorldDirection(_shadowBiasVec);
      _shadowBiasVec.multiplyScalar(14); // half of d=28, shift frustum forward
      sunLight.position.add(_shadowBiasVec);
      sunLight.target.position.add(_shadowBiasVec);
      _sunDir.set(sunWorld.x, sunWorld.y, sunWorld.z).normalize();
      sky.sunDir.copy(_sunDir);

      const lightRow = sampleLighting(solar.elevationDeg);
      _cSunCurrent.setRGB(lightRow.sunColor.r, lightRow.sunColor.g, lightRow.sunColor.b, THREE.SRGBColorSpace);
      sunLight.color.copy(_cSunCurrent);

      const weatherDim =
        env.weather === 'rainy'
          ? 0.52
          : env.weather === 'snowy'
            ? 0.58
            : env.weather === 'cloudy'
              ? 0.64
              : env.weather === 'windy'
                ? 0.88
                : 1.0;
      const qFun = qualityModeRef.current === 'fun';
      sunLight.intensity = (qFun ? 2.28 : 2.1) * lightRow.sunScale * weatherDim;
      const shadowAt = sunLight.target.position;
      world.updateVegetation(
        env.dayOfYear,
        solar.elevationDeg > 0 ? _sunDir : NO_SUN,
        weatherDim,
        isSoftwareGl ? null : { x: shadowAt.x, y: shadowAt.y, z: shadowAt.z, half: SHADOW_HALF_M, toSun: SHADOW_TO_SUN_M, fromSun: SHADOW_FROM_SUN_M }
      );

      _cHemiSky.copy(_cSkyCurrent);
      _cHemiGround.setHex(GROUND_BOUNCE).lerp(_cNightSky, nightFactor * 0.8);
      hemiLight.color.copy(_cHemiSky);
      hemiLight.groundColor.copy(_cHemiGround);
      hemiLight.intensity = THREE.MathUtils.lerp(qFun ? 0.78 : 0.72, 0.28, nightFactor);

      renderer.toneMappingExposure = THREE.MathUtils.lerp(qFun ? 1.14 : 1.0, qFun ? 0.56 : 0.44, nightFactor);

      sky.sun.copy(_cSunCurrent);
      const timeBucket = nightFactor > 0.72 ? 'n' : duskFactor > 0.4 ? 'd' : dayFactor > 0.8 ? 'day' : 't';
      const nextEnvKey = `${env.weather}|${timeBucket}|${Math.round(sunAngle * 3)}`;
      if (nextEnvKey !== envKey && !(isSoftwareGl && envKey !== '')) {
        envKey = nextEnvKey;
        const nextEnv = pmremGenerator.fromScene(sky.captureScene, 0.04).texture;
        scene.environment = nextEnv;
        modelT.setSky(nextEnv);
        envTex.dispose();
        envTex = nextEnv;
      }

      world.setAtmosphereVisuals(env.wetness, env.snowCover, nightFactor, sky.horizon, _sunDir, _cSunCurrent, {
        gasStreetLampsLit: lightEnvOverrides.gasStreetLampsLit,
        windowLightsLit: lightEnvOverrides.windowLightsLit,
        dayOfYear: env.dayOfYear,
        sun: sunLight.intensity,
      });

      const autoLamps = nightFactor > 0.32 || env.weather === 'rainy' || env.weather === 'snowy';
      const lightsOn = headlightsManualRef.current !== null ? headlightsManualRef.current : autoLamps;

      // Rain Particle System
      if (env.weather === 'rainy') {
        rainMesh.visible = true;
        const rAttr = rainGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          const drop = rainDrops[i];
          drop[1] -= 22 * frameDt;
          drop[0] -= env.windMps * 0.35 * frameDt;
          if (drop[1] < 0) {
            drop[0] = (weatherFxRng.next() - 0.5) * 46;
            drop[1] = 16 + weatherFxRng.next() * 8;
            drop[2] = (weatherFxRng.next() - 0.5) * 46;
          }
          const wx = state.x + drop[0];
          const wy = state.y + drop[1];
          const wz = state.z + drop[2];
          rAttr.setXYZ(i * 2, wx, wy, wz);
          rAttr.setXYZ(i * 2 + 1, wx + 0.14, wy - 0.72, wz);
        }
        rAttr.needsUpdate = true;
      } else {
        rainMesh.visible = false;
      }

      // Snow Particle System
      if (env.weather === 'snowy') {
        snowPoints.visible = true;
        const sAttr = snowGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < snowCount; i++) {
          const fl = snowFlakes[i];
          fl[1] -= 3.2 * frameDt;
          fl[0] += (Math.sin(elapsed * 1.4 + fl[3]) * 0.8 - env.windMps * 0.22) * frameDt;
          fl[2] += Math.cos(elapsed * 1.1 + fl[3]) * 0.6 * frameDt;
          if (fl[1] < 0) {
            fl[0] = (weatherFxRng.next() - 0.5) * 48;
            fl[1] = 15 + weatherFxRng.next() * 7;
            fl[2] = (weatherFxRng.next() - 0.5) * 48;
          }
          sAttr.setXYZ(i, state.x + fl[0], state.y + fl[1], state.z + fl[2]);
        }
        sAttr.needsUpdate = true;
      } else {
        snowPoints.visible = false;
      }

      // Coastal Wind Gust Streaks
      if (env.weather === 'windy') {
        windMesh.visible = true;
        const wAttr = windGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < windStreakCount; i++) {
          const st = windStreaks[i];
          st[0] -= env.windMps * 1.25 * frameDt;
          st[1] += Math.sin(elapsed * 3.5 + i) * 0.45 * frameDt;
          if (st[0] < -26) {
            st[0] = 26;
            st[1] = 0.3 + weatherFxRng.next() * 9;
            st[2] = (weatherFxRng.next() - 0.5) * 52;
          }
          const wx = state.x + st[0];
          const wy = state.y + st[1];
          const wz = state.z + st[2];
          wAttr.setXYZ(i * 2, wx, wy, wz);
          wAttr.setXYZ(i * 2 + 1, wx + 1.35, wy + 0.05, wz);
        }
        wAttr.needsUpdate = true;
      } else {
        windMesh.visible = false;
      }

      // Update 3D Model T Transform & Sub-parts (subtle engine idle hum stays purely on visual chassisGroup, zero camera shake)
      modelT.root.position.set(state.x, state.y, state.z);
      _carEuler.set(state.pitch, state.yaw, state.roll, 'YXZ');
      modelT.root.quaternion.setFromEuler(_carEuler);
      modelT.chassisGroup.position.y = state.engineRunning
        ? Math.sin(elapsed * 38) * 0.0014 * (1 - THREE.MathUtils.clamp(state.speedMps / 4, 0, 1))
        : 0;

      modelT.frontKnuckles[0].rotation.y = state.wheels[0].steerAngle;
      modelT.frontKnuckles[1].rotation.y = state.wheels[1].steerAngle;
      modelT.steeringWheel.rotation.y = state.steerAngle * 2.2;

      const { wheelRadius, halfTrack } = VEHICLE_SPECS[state.vehicle].chassis;
      for (let i = 0; i < 4; i++) {
        const hub = modelT.wheelHubs[i].position;
        modelT.wheelSpinGroups[i].rotation.x = state.wheels[i].spinAngle;
        hub.y = hubHeight(state, wheelRadius, hub.x, hub.z, getRenderedGroundHeight);
        tyreShades[i].position.y = 0.022 - wheelRadius;
        tyreShades[i].visible = hub.y > wheelRadius - WHEEL_CONTACT.droop; // not under a wheel that hangs in the air
      }

      const plan = VEHICLE_SPECS[state.vehicle].footprint;
      contactShadowPlane.scale.set(plan.halfWidth * 2.94, (plan.front + plan.rear) * 1.09, 1);
      contactShadowPlane.position.z = (plan.front - plan.rear) / 2;

      const flHubY = modelT.wheelHubs[0].position.y;
      const frHubY = modelT.wheelHubs[1].position.y;
      modelT.frontAxle.position.y = (flHubY + frHubY) * 0.5;
      modelT.frontAxle.rotation.z = Math.atan2(flHubY - frHubY, 2 * halfTrack);

      const rlHubY = modelT.wheelHubs[2].position.y;
      const rrHubY = modelT.wheelHubs[3].position.y;
      const rearAxleMidY = (rlHubY + rrHubY) * 0.5;
      modelT.rearAxle.position.y = rearAxleMidY;
      modelT.rearAxle.rotation.z = Math.atan2(rlHubY - rrHubY, 2 * halfTrack);
      modelT.diffMesh.position.y = rearAxleMidY;

      // Keep driver seated cleanly above the floorpan even under heavy suspension compression
      const avgCompression = state.wheels.reduce((sum, w) => sum + w.compression, 0) / 4;
      const compressionOffset = (avgCompression - 0.45) * 0.04;
      modelT.driverRig.root.position.y = 0.64 - compressionOffset;

      modelT.handCrank.rotation.z = state.crankingProgress > 0 ? state.crankingProgress * Math.PI * 6 : 0;
      modelT.handbrakeLever.rotation.x = -(state.handbrakePos - 0.5) * 0.65;
      modelT.sparkLeverPivot.rotation.y = (state.sparkAdvance - 0.5) * 1.1;
      modelT.throttleLeverPivot.rotation.y = -(state.handThrottle - 0.5) * 1.1;
      modelT.pedals.low.position.z = controls.lowPedal || state.gear === 'LOW' ? 0.13 : 0.06;
      modelT.pedals.reverse.position.z = controls.reversePedal || state.gear === 'REV' ? 0.13 : 0.06;
      modelT.pedals.brake.position.z = controls.brakePedal || controls.brakeInput > 0.1 ? 0.13 : 0.06;
      // C-131 G12: canvas top up in rain and snow, folded in fine weather.
      modelT.setTopUp(envRef.current.weather === 'rainy' || envRef.current.weather === 'snowy');

      // Cockpit working speedometer, magneto ammeter, windscreen wiper & muddy fender tint
      const targetSpeedoAngle = -Math.PI * 0.75 + Math.min(1, state.speedMph / 45) * Math.PI * 1.5;
      modelT.speedometerNeedle.rotation.z = THREE.MathUtils.damp(
        modelT.speedometerNeedle.rotation.z,
        targetSpeedoAngle,
        9,
        frameDt
      );

      const targetAmmAngle = !state.ignitionOn
        ? 0
        : !state.engineRunning
          ? -0.32
          : 0.14 + Math.min(0.62, (state.rpm / 2200) * 0.62);
      modelT.ammeterNeedle.rotation.z = THREE.MathUtils.damp(
        modelT.ammeterNeedle.rotation.z,
        targetAmmAngle,
        8,
        frameDt
      );

      const targetWiperAngle = wiperOnRef.current ? Math.sin(elapsed * 3.8) * 0.85 : 0.78;
      modelT.wiperPivot.rotation.z = THREE.MathUtils.damp(
        modelT.wiperPivot.rotation.z,
        targetWiperAngle,
        12,
        frameDt
      );

      modelT.fenderMud.value = state.mudAccumulation;

      // Gas and kerosene flames: no magneto, so the same at any engine speed (H-083, C-131 G8)
      modelT.setLamps({ lit: lightsOn, night: nightFactor });

      // Stamp tire track decals on mud, grass, gravel & skidding roads
      const stampDist = Math.hypot(state.x - lastTrackStampX, state.z - lastTrackStampZ);
      const isSkidMark = state.skidIntensity > 0.30;
      const stampStep = isSkidMark ? 0.26 : 0.5;
      const leavesARut =
        state.currentSurface === 'mud' ||
        state.currentSurface === 'grass' ||
        state.currentSurface === 'gravel' ||
        state.currentSurface === 'macadam' ||
        state.currentSurface === 'cobbles' ||
        env.snowCover > 0.22;
      if (state.speedMps > 1.2 && stampDist >= stampStep && leavesARut) {
        lastTrackStampX = state.x;
        lastTrackStampZ = state.z;
        if (isSkidMark) {
          if (state.currentSurface === 'mud') _trackTint.setHex(0x291f14);
          else if (state.currentSurface === 'gravel') _trackTint.setHex(0x594d3b);
          else if (state.currentSurface === 'grass') _trackTint.setHex(0x323d24);
          else _trackTint.setHex(0x171411);
        } else {
          if (env.snowCover > 0.35) _trackTint.setHex(0x626b73);
          else if (state.currentSurface === 'cobbles') _trackTint.setHex(env.wetness > 0.45 ? 0x1c1916 : 0x3a342e);
          else if (state.currentSurface === 'mud') _trackTint.setHex(0x3b3022);
          else if (state.currentSurface === 'grass') _trackTint.setHex(0x3e4a30);
          else if (state.currentSurface === 'gravel') _trackTint.setHex(0x86785f);
          else if (env.wetness > 0.45) _trackTint.setHex(0x4a4034);
          else _trackTint.setHex(0xc6b394);
        }
        const stretch = THREE.MathUtils.clamp(stampDist / stampStep, 1.15, 2.8);
        const { wheelbase } = VEHICLE_SPECS[state.vehicle].chassis;
        [-halfTrack, halfTrack].forEach((lx) => {
          _rearWheelPos.set(lx, 0, -wheelbase / 2).applyQuaternion(modelT.root.quaternion);
          _trackDummy.position.set(state.x + _rearWheelPos.x, state.y + 0.028, state.z + _rearWheelPos.z);
          _trackDummy.rotation.set(0, state.yaw, 0);
          _trackDummy.scale.set(isSkidMark ? 1.35 : 1, 1, stretch);
          _trackDummy.updateMatrix();
          const slot = trackCursor % trackCount;
          trackInst.setMatrixAt(slot, _trackDummy.matrix);
          trackInst.setColorAt(slot, _trackTint);
          trackCursor++;
        });
        trackInst.instanceMatrix.needsUpdate = true;
        if (trackInst.instanceColor) trackInst.instanceColor.needsUpdate = true;
      }

      // Radiator boiling steam puffs
      if (state.isOverheating || state.engineTempC > 98) {
        _radCapPos.copy(vehicleRig.body().radiatorCap).applyQuaternion(modelT.root.quaternion);
        if (weatherFxRng.next() < (state.isOverheating ? 0.85 : 0.4)) {
          const idx = steamCursor % steamCount;
          steamPositions[idx * 3] = state.x + _radCapPos.x + (weatherFxRng.next() - 0.5) * 0.08;
          steamPositions[idx * 3 + 1] = state.y + _radCapPos.y;
          steamPositions[idx * 3 + 2] = state.z + _radCapPos.z + (weatherFxRng.next() - 0.5) * 0.08;
          steamVel[idx][0] = state.vx * 0.35 + (weatherFxRng.next() - 0.5) * 0.4;
          steamVel[idx][1] = 1.2 + weatherFxRng.next() * 0.7;
          steamVel[idx][2] = state.vz * 0.35 + (weatherFxRng.next() - 0.5) * 0.4;
          steamLife[idx] = 1.0;
          steamCursor++;
        }
      }
      for (let i = 0; i < steamCount; i++) {
        if (steamLife[i] > 0) {
          steamLife[i] -= frameDt * 1.2;
          steamPositions[i * 3] += steamVel[i][0] * frameDt;
          steamPositions[i * 3 + 1] += steamVel[i][1] * frameDt;
          steamPositions[i * 3 + 2] += steamVel[i][2] * frameDt;
          if (steamLife[i] <= 0) steamPositions[i * 3 + 1] = -50;
        }
      }
      steamGeo.attributes.position.needsUpdate = true;

      harbourFx.update(state.plunge, state.x, state.z, frameDt);

      // Arthur Lesson Instrument Camera Choreography + Live Contextual Control Focus
      const liveTipInfo =
        curOnboardId === 'mechanic'
          ? getMechanicLiveTipWithFocus(
              state,
              mode,
              (simNowMs - lastImpactAt) / 1000,
              touchControlsEnabledRef.current
            )
          : null;

      if (curOnboardId === 'mechanic' && tourActiveRef.current) {
        prevCoachTipFocusKey = liveTipInfo?.focusKey ?? null;
        if (!prevTourActiveInLoop || tourStepIdxRef.current !== prevTourStepInLoop) {
          const wasAlreadyInLesson = prevTourActiveInLoop;
          prevTourStepInLoop = tourStepIdxRef.current;
          const stepObj = ARTHUR_LESSON_STEPS[tourStepIdxRef.current] ?? ARTHUR_LESSON_STEPS[0];
          // On initial boarding, greetingLine queues Step 0 cleanly; when clicking Lesson Tour or Next/Prev, speak the selected step immediately
          if (wasAlreadyInLesson || tourStepIdxRef.current > 0 || !audioRef.current.isDemoSpeechActive()) {
            dialogueExpireAt = 0;
            setDialogue(null);
            audioRef.current.speakStreetLine(stepObj.instruction, 'Mechanic', true, 0.96, {
              priority: 'demo',
              protectDemo: true,
              subtitleShown: true,
            });
          }
        }
        prevTourActiveInLoop = true;
        // Driving briskly naturally exits the parked guided tour back to road camera (allow gentle pedal tests without closing lesson)
        if (state.speedMph > 14.5) {
          tourActiveRef.current = false;
          setTourActive(false);
          liveFocusCooldownUntil = elapsed + 4.5;
        }
      } else {
        if (prevTourActiveInLoop) {
          prevTourActiveInLoop = false;
          prevTourStepInLoop = -1;
          liveFocusCooldownUntil = elapsed + 5.0;
        }
        const userActivelyDriving =
          Math.abs(controls.steer) > 0.1 ||
          controls.throttleInput > 0.1 ||
          controls.brakeInput > 0.1;
        if (
          curOnboardId === 'mechanic' &&
          liveTipInfo?.focusKey &&
          elapsed > liveFocusCooldownUntil &&
          !userActivelyDriving
        ) {
          if (liveTipInfo.focusKey !== prevCoachTipFocusKey && state.speedMph < 7.5) {
            liveFocusKey = liveTipInfo.focusKey;
            liveFocusUntil = elapsed + 3.4;
          }
          prevCoachTipFocusKey = liveTipInfo.focusKey;
        } else if (!liveTipInfo?.focusKey) {
          prevCoachTipFocusKey = null;
        }
      }

      if (
        state.speedMph > 8.5 ||
        manualOrbitDragging ||
        Math.abs(controls.steer) > 0.15 ||
        controls.throttleInput > 0.15
      ) {
        liveFocusKey = null;
        liveFocusUntil = -1;
      }

      const activeInstrumentStep =
        curOnboardId === 'mechanic' && tourActiveRef.current
          ? ARTHUR_LESSON_STEPS[tourStepIdxRef.current] ?? ARTHUR_LESSON_STEPS[0]
          : curOnboardId === 'mechanic' && liveFocusKey && elapsed < liveFocusUntil
            ? ARTHUR_LESSON_STEPS.find((s) => s.key === liveFocusKey) ?? null
            : null;

      modelT.setHighlightedInstrument(
        tourRes.highlightKey ?? (activeInstrumentStep ? activeInstrumentStep.key : null),
        elapsed
      );

      // Camera Choreography & Occupant Rig IK (Driver / Passenger / Handover + Free Head-Look)
      const camMode = cameraModeRef.current;
      const camModeJustChanged = camMode !== prevCamMode || snapCamForTourChange;
      if (camMode !== prevCamMode) {
        orbitControls.enabled = camMode === 'orbit' && !activeInstrumentStep;
        if (camMode === 'orbit') {
          manualOrbitDragging = false;
          manualOrbitResumeAt = -1;
          orbitControls.target.set(state.x, state.y + 0.95, state.z);
          _currentLookAt.set(state.x, state.y + 0.95, state.z);
          mainCinema.pickNextShot(state, elapsed);
        }
        prevCamMode = camMode;
      }

      if (activeInstrumentStep) {
        orbitControls.enabled = false;
      } else if (prevFocusStepActive) {
        orbitControls.enabled = camMode === 'orbit';
        if (camMode === 'orbit') {
          manualOrbitDragging = false;
          manualOrbitResumeAt = -1;
          mainCinema.pickNextShot(state, elapsed);
        }
      }
      prevFocusStepActive = activeInstrumentStep !== null;

      lastOccupantModeInLoop = tourRes.occupantMode;
      lastHandoverTInLoop = tourRes.handoverT;
      const mainFirstPerson =
        !state.plunge && (camMode === 'cockpit' || (activeInstrumentStep?.interiorShot ?? false));
      modelT.setOccupantMode(tourRes.occupantMode, mainFirstPerson);
      modelT.updateOccupants(
        state.speedMps,
        state.roll,
        state.steerAngle,
        elapsed,
        headLookYaw,
        headLookPitch,
        tourRes.handoverT
      );

      if (state.plunge) {
        // U-031: witness camera. Stands back on the wharf above the edge and looks down at the water where the car went in.
        stepHarbourWitnessCamera(state.plunge, state.x, state.y, state.z, frameDt);
      } else if (activeInstrumentStep) {
        _carQuat.copy(modelT.root.quaternion);
        _offsetVec
          .set(
            activeInstrumentStep.camOffset[0],
            activeInstrumentStep.camOffset[1],
            activeInstrumentStep.camOffset[2]
          )
          .applyQuaternion(_carQuat);
        _lookOffsetVec
          .set(
            activeInstrumentStep.lookOffset[0],
            activeInstrumentStep.lookOffset[1],
            activeInstrumentStep.lookOffset[2]
          )
          .applyQuaternion(_carQuat);

        _desiredCamPos.set(
          state.x + _offsetVec.x,
          state.y + _offsetVec.y,
          state.z + _offsetVec.z
        );
        _desiredLookAt.set(
          state.x + _lookOffsetVec.x,
          state.y + _lookOffsetVec.y,
          state.z + _lookOffsetVec.z
        );

        if (!activeInstrumentStep.interiorShot) {
          clampCameraOutsideBuildings(_desiredCamPos, _desiredLookAt);
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 8.5, frameDt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 8.5, frameDt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 8.5, frameDt);
        _currentLookAt.x = THREE.MathUtils.damp(_currentLookAt.x, _desiredLookAt.x, 10, frameDt);
        _currentLookAt.y = THREE.MathUtils.damp(_currentLookAt.y, _desiredLookAt.y, 10, frameDt);
        _currentLookAt.z = THREE.MathUtils.damp(_currentLookAt.z, _desiredLookAt.z, 10, frameDt);
        camera.lookAt(_currentLookAt);

        if (Math.abs(camera.fov - activeInstrumentStep.fov) > 0.08) {
          camera.fov = THREE.MathUtils.damp(camera.fov, activeInstrumentStep.fov, 7, frameDt);
          camera.updateProjectionMatrix();
        }
      } else if (camMode === 'orbit') {
        const underManualOrbit = manualOrbitDragging || elapsed < manualOrbitResumeAt;

        if (underManualOrbit) {
          orbitControls.target.set(
            THREE.MathUtils.damp(orbitControls.target.x, state.x, 8, frameDt),
            THREE.MathUtils.damp(orbitControls.target.y, state.y + 0.95, 8, frameDt),
            THREE.MathUtils.damp(orbitControls.target.z, state.z, 8, frameDt)
          );
          orbitControls.update();
          clampCameraOutsideBuildings(camera.position, orbitControls.target);
          camera.lookAt(orbitControls.target);
          if (Math.abs(camera.fov - 46) > 0.1) {
            camera.fov = THREE.MathUtils.damp(camera.fov, 46, 4, frameDt);
            camera.updateProjectionMatrix();
          }
        } else {
          mainCinema.stepCamera(camera, _currentLookAt, state, elapsed, frameDt, camModeJustChanged);
          orbitControls.target.copy(_currentLookAt);
        }
      } else {
        updateStandardCameraPose(
          camera,
          _currentLookAt,
          camMode,
          state,
          frameDt,
          camModeJustChanged,
          tourRes.occupantMode,
          tourRes.handoverT,
          headLookYaw,
          headLookPitch
        );
      }

      airborne.update({
        dt: frameDt,
        env,
        player: state.plunge
          ? null
          : { x: state.x, z: state.z, yaw: state.yaw, vx: state.vx, vz: state.vz, sliding: state.skidIntensity > 0.32 },
        traffic: traffic.getObstacles(),
        pipe: passengers.pipeSmoke(_pipeAt),
        camera,
        drivingView: camMode !== 'orbit',
        sun: sunLight,
        fill: hemiLight,
        horizon: sky.horizon,
      });

      if (renderFrame) {
        traffic.drawFrame(camera, env);
        distanceTiers.update(camera);
        // Independent Multi-Angle Recording Pass (captures selected angle even if viewing another camera)
        if (isRecordingActive && recCtx) {
          syncRecCanvasSize();
          const recMode = recordCameraModeRef.current;
          activeRecAngle = recMode;
          const recSwitched = lastRecModeInLoop !== recMode;
          if (recSwitched && recMode === 'orbit') {
            recCinema.pickNextShot(state, elapsed);
          }
          lastRecModeInLoop = recMode;

          const sameAsMain =
            recMode === camMode &&
            !activeInstrumentStep &&
            !(camMode === 'orbit' && (manualOrbitDragging || elapsed < manualOrbitResumeAt));

          if (sameAsMain) {
            sky.dome.position.copy(camera.position);
            renderer.render(scene, camera);
            recCtx.drawImage(canvas, 0, 0, recCanvas.width, recCanvas.height);
          } else {
            recCamera.aspect = camera.aspect;
            recCamera.updateProjectionMatrix();
            if (recMode === 'orbit') {
              recCinema.stepCamera(recCamera, _recLookAt, state, elapsed, frameDt, recSwitched);
            } else {
              updateStandardCameraPose(
                recCamera,
                _recLookAt,
                recMode,
                state,
                frameDt,
                recSwitched,
                tourRes.occupantMode,
                tourRes.handoverT,
                headLookYaw,
                headLookPitch
              );
            }
            modelT.setOccupantMode(tourRes.occupantMode, recMode === 'cockpit');
            sky.dome.position.copy(recCamera.position);
            distanceTiers.update(recCamera);
            renderer.render(scene, recCamera);
            recCtx.drawImage(canvas, 0, 0, recCanvas.width, recCanvas.height);

            modelT.setOccupantMode(tourRes.occupantMode, mainFirstPerson);
            distanceTiers.update(camera);
            sky.dome.position.copy(camera.position);
            renderer.render(scene, camera);
          }

          if (wallNowMs - lastRecUiPush > 240) {
            lastRecUiPush = wallNowMs;
            setIsRecordingUi(true);
            onRecordingStateRef.current({
              isRecording: true,
              elapsedSec: Math.floor((wallNowMs - recordingStartedAtMs) / 1000),
              recordedMode: recMode,
              error: null,
              lastSavedFilename,
            });
          }
        } else {
          setIsRecordingUi(false);
          sky.dome.position.copy(camera.position);
          renderer.render(scene, camera);
        }
        if (vignetteRef.current) {
          vignetteRef.current.style.opacity = camMode === 'cockpit' ? '1' : '0';
        }
      }

      if (forcePushUi) {
        const snapshot: VehicleState = {
          ...state,
          wheels: [
            { ...state.wheels[0] },
            { ...state.wheels[1] },
            { ...state.wheels[2] },
            { ...state.wheels[3] },
          ],
        };
        setMinimapTelemetry(snapshot);
        const onboardSpec = curOnboardId ? getPassengerById(curOnboardId) : null;
        const waitingPts = passengers.getWaitingMapPoints(activeTrialMode);
        if (activeTrialMode !== 'race') {
          for (const { row, x, z } of company.inStreet()) {
            waitingPts.push({
              id: row.id, x, z, color: '#8fe2aa', name: row.name, initial: row.mapInitial,
              roleLabel: briefOf(row.id), pickupLabel: row.street.label, isInstructor: false,
            });
          }
        }
        const boarding = action?.kind === 'board' ? action.id : null;
        const nextMeta = {
          rivals: traffic.getRivalMapPoints(),
          trainPos,
          piperPos: traffic.getPiperMapPoint(),
          waitingPassengers: waitingPts,
          passengerTarget: onboardSpec
            ? {
                x: onboardSpec.dropoffX,
                z: onboardSpec.dropoffZ,
                label: onboardSpec.dropoffLabel,
                name: onboardSpec.shortName,
              }
            : null,
        };
        setMinimapMeta(nextMeta);
        const curErr = errandStateRef.current;
        const curErrTarget =
          activeTrialMode !== 'race' && (curErr.phase === 'to-pickup' || curErr.phase === 'to-dropoff')
            ? (() => {
                const job = OAMARU_ERRANDS[curErr.errandIndex];
                const isDropoff = curErr.phase === 'to-dropoff';
                const stop = isDropoff ? job.dropoff : job.pickup;
                return { x: stop.x, z: stop.z, label: stop.label, isDropoff };
              })()
            : null;
        onMinimapDataRef.current?.({
          telemetry: snapshot,
          trialMode: activeTrialMode,
          ...nextMeta,
          errandTarget: curErrTarget,
          hasStartedOnce: hasStartedOnceRef.current,
        });
        onPassengerHudRef.current({
          onboardId: curOnboardId,
          onboardName: onboardSpec ? onboardSpec.shortName : null,
          onboardRole: onboardSpec ? onboardSpec.roleLabel : null,
          dropoffLabel: onboardSpec ? onboardSpec.dropoffLabel : null,
          dropoffX: onboardSpec ? onboardSpec.dropoffX : null,
          dropoffZ: onboardSpec ? onboardSpec.dropoffZ : null,
          nearbyWaitingId: boarding,
          nearbyWaitingName: boarding ? actionName : null,
          nearbyWaitingRole: boarding ? (isCompany(boarding) ? briefOf(boarding) : getPassengerById(boarding).roleLabel) : null,
          nearbyWaitingDist: boarding ? Math.round(isCompany(boarding) ? riding!.distM : pUpdate.nearbyDist) : null,
          companyAboard: [...company.boarded()],
          waitingPoints: waitingPts,
          coachTip: liveTipInfo ? liveTipInfo.text : null,
          coachFocusKey: activeInstrumentStep ? activeInstrumentStep.key : null,
          noticeText: passengerNotice,
        });
        if (spatialHints.kiwiGrudgeActive !== prevKiwiGrudgeUi) {
          prevKiwiGrudgeUi = spatialHints.kiwiGrudgeActive;
          setKiwiGrudgeUi(spatialHints.kiwiGrudgeActive);
        }
        if (spatialHints.lateRacePressure !== prevLateRaceUi) {
          prevLateRaceUi = spatialHints.lateRacePressure;
          setLateRacePressureUi(spatialHints.lateRacePressure);
        }
        if (
          !shownDriverLookHintRef.current &&
          !touchControlsEnabledRef.current &&
          cameraModeRef.current === 'cockpit' &&
          !startShieldOpenRef.current &&
          !gamePausedRef.current &&
          tourRes.occupantMode === 'player-driver' &&
          state.speedMph >= 1.2
        ) {
          shownDriverLookHintRef.current = true;
          setDriverLookHintVisible(true);
          if (driverLookHintTimerRef.current !== null) window.clearTimeout(driverLookHintTimerRef.current);
          driverLookHintTimerRef.current = window.setTimeout(() => {
            setDriverLookHintVisible(false);
            driverLookHintTimerRef.current = null;
          }, 6000);
        }
        onTelemetryRef.current(snapshot, { ...env });
      }
    };

    const stepSimImpl = (steps: number, stepDt = 1 / 60) => {
      if (disposed) return null;
      const n = Math.max(0, Math.min(20000, Math.round(steps)));
      const dt = Math.max(1 / 240, Math.min(0.1, stepDt));
      lastPausedRenderKey = '';
      audioRef.current.setPaused(Boolean(startShieldOpenRef.current));
      if (n === 0) {
        stepSimulation(0, 0, true, true, performance.now());
      } else {
        for (let i = 0; i < n; i++) {
          const isFinal = i === n - 1;
          stepSimulation(dt, dt, isFinal, isFinal, performance.now());
        }
      }
      return {
        ok: true,
        steps: n,
        dt,
        elapsed: Number(elapsed.toFixed(4)),
        x: vehicleStateRef.current.x,
        y: vehicleStateRef.current.y,
        z: vehicleStateRef.current.z,
        speedMph: vehicleStateRef.current.speedMph,
      };
    };

    const listScenariosImpl = async () => {
      if (!isQaModeEnabled()) return [];
      const mod = await import('../qa/scenarios/index');
      return mod.listQaScenarios();
    };

    const loadScenarioImpl = async (idOrState: unknown) => {
      if (!isQaModeEnabled()) {
        return { ok: false, error: 'QA scenarios are available only in dev or ?qa=1 mode.' };
      }
      if (typeof idOrState === 'string') {
        const mod = await import('../qa/scenarios/index');
        const scenario = mod.getQaScenarioById(idOrState);
        if (!scenario) {
          return { ok: false, error: `Unknown QA scenario: ${idOrState}` };
        }
        suppressScenarioClearInApply = true;
        let res: ApplyStateResult;
        try {
          res = applyStateImpl(scenario.state);
        } finally {
          suppressScenarioClearInApply = false;
        }
        if (res.ok) {
          onQaScenarioChangeRef.current?.(scenario.id);
          if (scenario.initialSpeech) {
            const sp = scenario.initialSpeech;
            const voiceRole = sp.role ?? 'Townsperson';
            dialogueId += 1;
            lastChatAt = elapsed * 1000;
            dialogueExpireAt = elapsed * 1000 + 5400;
            setDialogue({
              id: dialogueId,
              speaker: sp.speaker ?? voiceRole,
              location: sp.location ?? 'Harbour Street',
              text: sp.text,
              isScolding: Boolean(sp.isScolding),
            });
            audioRef.current.speakStreetLine(sp.text, voiceRole, Boolean(sp.isScolding), 0.9, {
              priority: sp.priority ?? 'ambient',
            });
          }
        }
        return {
          ...res,
          scenarioId: scenario.id,
          reachableInPlay: scenario.reachableInPlay,
          checks: scenario.checks,
        };
      }
      const res = applyStateImpl(idOrState);
      if (res.ok) {
        onQaScenarioChangeRef.current?.(null);
      }
      return res;
    };

    const speechAuditImpl = async (opts?: { scenario?: string; repeats?: number }) => {
      if (!isQaModeEnabled()) {
        return { ok: false, error: 'speechAudit is available only in dev or ?qa=1 mode.' };
      }
      const scenarioId = opts?.scenario ?? 'passengers-busy-street';
      const repeats = Math.max(1, Math.min(10, Math.round(opts?.repeats ?? 3)));
      const hadOwnSynth = Object.prototype.hasOwnProperty.call(window, 'speechSynthesis');
      const origSynthDesc = hadOwnSynth ? Object.getOwnPropertyDescriptor(window, 'speechSynthesis') : undefined;
      const hadOwnUtt = Object.prototype.hasOwnProperty.call(window, 'SpeechSynthesisUtterance');
      const origUttDesc = hadOwnUtt ? Object.getOwnPropertyDescriptor(window, 'SpeechSynthesisUtterance') : undefined;

      const realSynth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined;
      let realVoices: SpeechSynthesisVoice[] = [];
      try {
        realVoices = realSynth ? [...realSynth.getVoices()] : [];
      } catch {
        realVoices = [];
      }
      const fallbackLinuxHeadlessVoices = [
        { name: 'Karen', lang: 'en-AU', localService: true, default: false, voiceURI: 'headless-fallback-karen' },
        { name: 'Kate', lang: 'en-GB', localService: true, default: false, voiceURI: 'headless-fallback-kate' },
        { name: 'Daniel', lang: 'en-GB', localService: true, default: true, voiceURI: 'headless-fallback-daniel' },
      ] as unknown as SpeechSynthesisVoice[];
      const auditVoices = realVoices.length > 0 ? realVoices : fallbackLinuxHeadlessVoices;

      class MockSpeechSynthesisUtterance {
        text: string;
        lang = '';
        pitch = 1;
        rate = 1;
        volume = 1;
        voice: SpeechSynthesisVoice | null = null;
        onstart: ((this: SpeechSynthesisUtterance, ev: SpeechSynthesisEvent) => unknown) | null = null;
        onend: ((this: SpeechSynthesisUtterance, ev: SpeechSynthesisEvent) => unknown) | null = null;
        onerror: ((this: SpeechSynthesisUtterance, ev: SpeechSynthesisErrorEvent) => unknown) | null = null;
        constructor(text = '') {
          this.text = text;
        }
      }

      let activeUtt: SpeechSynthesisUtterance | null = null;
      let activeEndSec = Infinity;
      const uttQueue: SpeechSynthesisUtterance[] = [];
      let mockPaused = false;
      const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();

      const startMockUtt = (utt: SpeechSynthesisUtterance) => {
        activeUtt = utt;
        const rate = typeof utt.rate === 'number' && utt.rate > 0 ? utt.rate : 1;
        const textLen = (utt.text ?? '').length;
        const durSec = Math.max(0.8, Math.min(8.0, textLen / 16 / rate));
        activeEndSec = elapsed + durSec;
        try {
          utt.onstart?.(new Event('start') as SpeechSynthesisEvent);
        } catch {
          // ignore listener callback exceptions in audit mock
        }
      };

      const mockSynth = {
        get speaking() {
          return activeUtt !== null && !mockPaused;
        },
        get pending() {
          return uttQueue.length > 0;
        },
        get paused() {
          return mockPaused;
        },
        get onvoiceschanged() {
          return null;
        },
        set onvoiceschanged(_fn: unknown) {
          // no-op
        },
        getVoices: () => auditVoices,
        speak: (utt: SpeechSynthesisUtterance) => {
          if (!activeUtt && !mockPaused) {
            startMockUtt(utt);
          } else {
            uttQueue.push(utt);
          }
        },
        cancel: () => {
          uttQueue.length = 0;
          if (activeUtt) {
            const cancelled = activeUtt;
            activeUtt = null;
            activeEndSec = Infinity;
            try {
              cancelled.onerror?.({ error: 'canceled' } as unknown as SpeechSynthesisErrorEvent);
            } catch {
              // ignore listener exceptions
            }
          }
        },
        pause: () => {
          mockPaused = true;
        },
        resume: () => {
          mockPaused = false;
          if (!activeUtt && uttQueue.length > 0) {
            startMockUtt(uttQueue.shift()!);
          }
        },
        addEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
          let set = listeners.get(type);
          if (!set) {
            set = new Set();
            listeners.set(type, set);
          }
          set.add(fn);
        },
        removeEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
          listeners.get(type)?.delete(fn);
        },
        dispatchEvent: () => true,
      } as unknown as SpeechSynthesis;

      const advanceMockClock = (elapsedSec: number) => {
        let guard = 0;
        while (!mockPaused && activeUtt && elapsedSec >= activeEndSec && guard < 16) {
          guard += 1;
          const finished = activeUtt;
          activeUtt = null;
          activeEndSec = Infinity;
          try {
            finished.onend?.(new Event('end') as SpeechSynthesisEvent);
          } catch {
            // ignore listener exceptions
          }
          if (!activeUtt && uttQueue.length > 0) {
            startMockUtt(uttQueue.shift()!);
          }
        }
      };

      const flushUiTask = () =>
        new Promise<void>((resolve) => {
          if (typeof MessageChannel !== 'undefined') {
            const ch = new MessageChannel();
            ch.port1.onmessage = () => resolve();
            ch.port2.postMessage(null);
          } else {
            window.setTimeout(resolve, 0);
          }
        });

      const auditLines: Array<{
        who: string;
        text: string;
        priority: string;
        status: string;
        cancelReason: string | null;
        subtitleShown: boolean;
        voiceName: string | null;
        pitch: number | null;
        rate: number | null;
      }> = [];
      const engineIdleSamples: number[] = [];
      const engineSpeechSamples: number[] = [];
      let missingSubtitles = 0;

      try {
        speechAuditActive = true;
        Object.defineProperty(window, 'SpeechSynthesisUtterance', {
          configurable: true,
          writable: true,
          value: MockSpeechSynthesisUtterance,
        });
        Object.defineProperty(window, 'speechSynthesis', {
          configurable: true,
          writable: true,
          value: mockSynth,
        });
        audioRef.current.resetSpeechVoicesCache();
        activeMockSpeechAdvance = advanceMockClock;
        audioRef.current.stopSpeech('audit-reset');
        audioRef.current.clearQaSpeechLog();
        audioRef.current.setSimClockMs(elapsed * 1000);

        const loadRes = (await loadScenarioImpl(scenarioId)) as { ok?: boolean; error?: string };
        if (!loadRes?.ok) {
          return {
            ok: false,
            error: loadRes?.error ?? `Failed to load scenario: ${scenarioId}`,
          };
        }
        stepSimulation(1 / 60, 1 / 60, false, true, performance.now());

        const unloadForAudit = () => {
          if (audioRef.current.isSpeechBusy()) {
            audioRef.current.stopSpeech('audit-unload');
          }
          const s = vehicleStateRef.current;
          passengers.unloadPassenger(s.x, s.z, false);
          autoDropoffDwellSec = 0;
          liveFocusKey = null;
          liveFocusUntil = -1;
          if (tourActiveRef.current) {
            tourActiveRef.current = false;
            setTourActive(false);
          }
          dialogueExpireAt = 0;
          sheepSubtitleExpireAt = 0;
          passengerNotice = null;
          passengerNoticeUntil = 0;
          setDialogue(null);
          setSheepSubtitle(null);
        };

        for (let r = 0; r < repeats; r++) {
          for (let pi = 0; pi < PASSENGERS.length; pi++) {
            const spec = PASSENGERS[pi];
            if (!audioRef.current.isSpeechBusy()) {
              audioRef.current.speakStreetLine(
                "My word, Mr. Ford's touring car runs far quieter than the traction engine!",
                'Lady',
                false,
                0.9,
                { priority: 'ambient', allowRepeat: true, subtitleShown: true }
              );
              stepSimulation(1 / 60, 1 / 60, false, false, performance.now());
            }

            const prevLen = audioRef.current.getQaSpeechLog().length;
            boardPassengerWithDialogue(spec, { startLesson: false, trialMode: trialModeRef.current });

            await flushUiTask();
            await flushUiTask();
            const capEl = document.querySelector('[data-testid="caption-line"]');
            const domCaption = capEl?.textContent?.trim() ?? '';
            const expectedSpeaker = spec.id === 'sheep' ? 'Baa-bara' : spec.shortName;
            const domHasSubtitle = domCaption.includes(expectedSpeaker) && domCaption.length > expectedSpeaker.length + 2;

            // Step sim clock synchronously (no WebGL render per tick so hidden/SwiftShader runs < 2s)
            const maxSteps = 55;
            for (let sIdx = 0; sIdx < maxSteps; sIdx++) {
              const snapNow = audioRef.current.getQaAudioSnapshot();
              if (snapNow.speechBusy) {
                engineSpeechSamples.push(snapNow.gains.engine);
              } else {
                engineIdleSamples.push(snapNow.gains.engine);
              }
              stepSimulation(0.25, 0.25, false, false, performance.now());
              if (!audioRef.current.isSpeechBusy() && (spec.id !== 'sheep' || sIdx >= 3)) {
                break;
              }
            }
            const postIdleSnap = audioRef.current.getQaAudioSnapshot();
            if (!postIdleSnap.speechBusy) {
              engineIdleSamples.push(postIdleSnap.gains.engine);
            }

            const logsAfter = audioRef.current.getQaSpeechLog();
            const newEntries = logsAfter.slice(prevLen);
            const matchEntry =
              newEntries.find((e) => e.who.toLowerCase() === spec.voiceRole.toLowerCase()) ??
              newEntries[newEntries.length - 1] ??
              null;

            const subtitleShown = Boolean((matchEntry?.subtitleShown ?? false) && domHasSubtitle);
            if (!subtitleShown) {
              missingSubtitles += 1;
            }
            if (matchEntry) {
              auditLines.push({
                who: matchEntry.who,
                text: matchEntry.text.slice(0, 80),
                priority: matchEntry.priority,
                status: matchEntry.status,
                cancelReason: matchEntry.cancelReason,
                subtitleShown,
                voiceName: matchEntry.voice,
                pitch: matchEntry.pitch ?? null,
                rate: matchEntry.rate ?? null,
              });
            } else {
              auditLines.push({
                who: spec.voiceRole,
                text: spec.greetingLine.slice(0, 80),
                priority: 'passenger',
                status: 'skipped',
                cancelReason: 'no-log-entry',
                subtitleShown,
                voiceName: null,
                pitch: null,
                rate: null,
              });
            }

            unloadForAudit();
            stepSimulation(1 / 60, 1 / 60, false, true, performance.now());
          }
        }

        const totalExpected = PASSENGERS.length * repeats;
        const spokenCount = auditLines.filter(
          (l) => l.status === 'ended' || l.status === 'speaking' || l.status === 'synthesized'
        ).length;
        const dropped = auditLines.filter((l) => l.status === 'skipped' || l.status === 'error').length;
        const cutLines = auditLines.filter((l) => l.status === 'cancelled').length;

        // Overlap check across all spoken lines logged during the audit
        const fullLog = audioRef.current.getQaSpeechLog();
        let overlaps = 0;
        const spokenIntervals = fullLog.filter((e) => e.startAtMs !== null);
        for (let i = 0; i < spokenIntervals.length; i++) {
          const a = spokenIntervals[i];
          const aStart = a.startAtMs!;
          const aEnd = a.cancelAtMs ?? a.endAtMs ?? Infinity;
          for (let j = i + 1; j < spokenIntervals.length; j++) {
            const b = spokenIntervals[j];
            const bStart = b.startAtMs!;
            const bEnd = b.cancelAtMs ?? b.endAtMs ?? Infinity;
            if (Math.min(aEnd, bEnd) - Math.max(aStart, bStart) > 1) {
              overlaps += 1;
            }
          }
        }

        // Shared voices check (e.g. Mechanic vs Captain, C-046 telemetry)
        const roleProfiles = new Map<string, { voiceName: string; pitch: number; rate: number }>();
        for (const l of auditLines) {
          if (l.who.toLowerCase() === 'sheep' || !l.voiceName) continue;
          if (!roleProfiles.has(l.who)) {
            roleProfiles.set(l.who, {
              voiceName: l.voiceName,
              pitch: l.pitch ?? 1,
              rate: l.rate ?? 1,
            });
          }
        }
        const sharedVoices: string[] = [];
        const rolesArr = Array.from(roleProfiles.entries());
        for (let i = 0; i < rolesArr.length; i++) {
          for (let j = i + 1; j < rolesArr.length; j++) {
            const [rA, pA] = rolesArr[i];
            const [rB, pB] = rolesArr[j];
            if (pA.voiceName === pB.voiceName) {
              sharedVoices.push(`${rA} & ${rB} share ${pA.voiceName} (pitch ${pA.pitch}/${pB.pitch}, rate ${pA.rate}/${pB.rate})`);
            }
          }
        }

        const avg = (arr: number[]) =>
          arr.length > 0 ? arr.reduce((acc, v) => acc + v, 0) / arr.length : 0;
        const idleEng = avg(engineIdleSamples);
        const speechEng = avg(engineSpeechSamples);
        const duckDb =
          idleEng > 0.0001 && speechEng > 0.0001 ? Number((20 * Math.log10(speechEng / idleEng)).toFixed(1)) : 0;
        const hasDucking = duckDb < -0.2;

        const ok =
          dropped === 0 &&
          cutLines === 0 &&
          overlaps === 0 &&
          missingSubtitles === 0 &&
          spokenCount === totalExpected &&
          sharedVoices.length === 0 &&
          hasDucking;

        const voiceDesc = sharedVoices.length === 0 ? 'voices distinct' : `${sharedVoices.length} shared voice(s)`;
        const duckDesc = hasDucking ? `engine duck ${duckDb} dB` : `engine duck ${duckDb} dB (no ducking)`;
        const summary = `${spokenCount}/${totalExpected} boarding lines spoken, ${dropped} dropped, ${overlaps} overlaps, ${missingSubtitles} missing subtitles, ${voiceDesc}, ${duckDesc}`;

        stepSimulation(0, 0, true, true, performance.now());

        return {
          ok,
          scenarioId,
          repeats,
          totalExpected,
          spokenCount,
          voiceSource: realVoices.length > 0 ? 'browser-voices' : 'headless-fallback',
          browserVoiceCount: realVoices.length,
          lines: auditLines,
          dropped,
          cutLines,
          overlaps,
          missingSubtitles,
          sharedVoices,
          duckDb,
          summary,
        };
      } finally {
        speechAuditActive = false;
        lastTime = performance.now();
        activeMockSpeechAdvance = null;
        audioRef.current.stopSpeech('audit-done');
        audioRef.current.setSimClockMs(null);
        if (hadOwnSynth && origSynthDesc) {
          Object.defineProperty(window, 'speechSynthesis', origSynthDesc);
        } else {
          delete (window as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
        }
        if (hadOwnUtt && origUttDesc) {
          Object.defineProperty(window, 'SpeechSynthesisUtterance', origUttDesc);
        } else {
          delete (window as unknown as { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance })
            .SpeechSynthesisUtterance;
        }
        audioRef.current.resetSpeechVoicesCache();
      }
    };

    if (gameStateHandleRef) {
      gameStateHandleRef.current = {
        captureState: captureStateImpl,
        applyState: applyStateImpl,
      };
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();

      if (speechAuditActive || clockHeld) {
        lastTime = now;
        frameId = isSoftwareGl ? window.setTimeout(tick, 40) : requestAnimationFrame(tick);
        return;
      }

      if (gamePausedRef.current) {
        lastTime = now;
        simTicker.reset();
        frameStats.reset();
        prevFrameAt = now;
        audioRef.current.setPaused(true);
        if (mouseLookActive) releaseMouseLook();
        touchLookPointerId = null;
        gamepadLookActive = false;

        const pState = vehicleStateRef.current;
        pState.vehicle = vehicleInPlay(vehicleChoiceRef.current, trialModeRef.current, arthurTour.isActive());
        vehicleRig.show(pState.vehicle);
        const pEnv = envRef.current;
        const pCam = cameraModeRef.current;
        const pPhoto = photoModeRef.current ? 1 : 0;
        const pausedKey = `${pState.vehicle}|${pState.x.toFixed(2)}|${pState.z.toFixed(2)}|${pEnv.weather}|${pEnv.timeHour.toFixed(2)}|${pEnv.dayOfYear}|${qualityModeRef.current}|${pCam}|${pPhoto}`;
        if (pausedKey !== lastPausedRenderKey) {
          lastPausedRenderKey = pausedKey;
          modelT.root.position.set(pState.x, pState.y, pState.z);
          _carEuler.set(pState.pitch, pState.yaw, pState.roll, 'YXZ');
          modelT.root.quaternion.setFromEuler(_carEuler);
          const pOccupantMode = arthurTour.isActive() ? lastOccupantModeInLoop : 'player-driver';
          modelT.setOccupantMode(pOccupantMode, pCam === 'cockpit');
          orbitControls.enabled = pCam === 'orbit';
          if (pCam === 'orbit') {
            if (elapsed === 0 && camera.position.lengthSq() < 0.01) {
              camera.position.set(pState.x - 5.8, pState.y + 2.4, pState.z - 4.4);
              _currentLookAt.set(pState.x, pState.y + 0.9, pState.z);
              camera.lookAt(_currentLookAt);
            } else if (prevCamMode !== 'orbit') {
              orbitControls.target.set(pState.x, pState.y + 1.02, pState.z);
              _currentLookAt.set(pState.x, pState.y + 1.02, pState.z);
              mainCinema.pickNextShot(pState, elapsed);
              mainCinema.stepCamera(camera, _currentLookAt, pState, elapsed, 0.016, true);
            }
            if (Math.abs(camera.fov - 46) > 0.05) {
              camera.fov = 46;
              camera.updateProjectionMatrix();
            }
          } else {
            updateStandardCameraPose(
              camera,
              _currentLookAt,
              pCam,
              pState,
              0.016,
              true,
              pOccupantMode,
              lastHandoverTInLoop,
              headLookYaw,
              headLookPitch
            );
          }
          prevCamMode = pCam;
          if (vignetteRef.current) {
            vignetteRef.current.style.opacity = pCam === 'cockpit' ? '1' : '0';
          }
          traffic.drawFrame(camera, envRef.current);
          distanceTiers.update(camera);
          sky.dome.position.copy(camera.position);
          renderer.render(scene, camera);
        }

        if (now - lastUiPush > 180) {
          lastUiPush = now;
          const snapshot: VehicleState = {
            ...pState,
            wheels: [
              { ...pState.wheels[0] },
              { ...pState.wheels[1] },
              { ...pState.wheels[2] },
              { ...pState.wheels[3] },
            ],
          };
          setMinimapTelemetry(snapshot);
          onTelemetryRef.current(snapshot, { ...pEnv });
        }

        frameId = window.setTimeout(tick, isSoftwareGl ? 90 : 60);
        return;
      }
      lastPausedRenderKey = '';

      audioRef.current.setPaused(false);
      const rawWallDt = Math.min(0.45, Math.max(0.001, (now - lastTime) / 1000));
      const frameDt = Math.min(0.08, rawWallDt);
      lastTime = now;
      const pushUiNow = now - lastUiPush > 50;
      if (pushUiNow) lastUiPush = now;
      stepSimulation(frameDt, rawWallDt, true, pushUiNow, now);
      // Slow frames count (a weak machine must read 'below-floor'); a hidden tab is handled by the
      // visibilitychange listener, and a gap over 5 s is a stall, not play (rawWallDt is capped, so use now).
      const intervalMs = now - prevFrameAt;
      prevFrameAt = now;
      if (intervalMs <= 5000) frameStats.push(intervalMs, performance.now() - now);
      else frameStats.reset();
      if (fpsOverlayRef.current && now - lastFpsOverlayPush > 500) {
        lastFpsOverlayPush = now;
        fpsOverlayRef.current.textContent = formatFrameStats(frameStats.summary());
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 16);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      recorderControlRef.current = null;
      document.removeEventListener('visibilitychange', onFrameStatsVisibility);
      if (gameStateHandleRef) {
        gameStateHandleRef.current = null;
      }
      stopRecordingInternal();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (snapshotTimerRef.current !== null) window.clearTimeout(snapshotTimerRef.current);
      if (driverLookHintTimerRef.current !== null) window.clearTimeout(driverLookHintTimerRef.current);
      if (mouseLookFallbackHintTimerRef.current !== null) {
        window.clearTimeout(mouseLookFallbackHintTimerRef.current);
      }
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      canvas.removeEventListener('contextmenu', handleHeadContextMenu);
      canvas.removeEventListener('mousedown', handleHeadMouseDown);
      window.removeEventListener('mousemove', handleHeadMouseMove);
      window.removeEventListener('mouseup', handleHeadMouseUp);
      window.removeEventListener('blur', handleHeadLookBlur);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      document.removeEventListener('pointerlockerror', handlePointerLockError);
      window.removeEventListener('oamaru-pointerlock-refused', handlePointerLockRefused);
      canvas.removeEventListener('pointerdown', handleTouchLookDown);
      canvas.removeEventListener('pointermove', handleTouchLookMove);
      canvas.removeEventListener('pointerup', handleTouchLookUp);
      canvas.removeEventListener('pointercancel', handleTouchLookUp);
      window.removeEventListener('deviceorientation', handleDeviceOrientation);
      contactWorld?.dispose();
      contactWorld = null;
      releaseMouseLook();
      canvas.removeEventListener('pointerdown', focusCanvasOnPointer);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      orbitControls.removeEventListener('start', onOrbitDragStart);
      orbitControls.removeEventListener('end', onOrbitDragEnd);
      orbitControls.dispose();
      trackGeo.dispose();
      trackMat.dispose();
      steamGeo.dispose();
      steamMat.dispose();
      harbourFx.dispose();
      harbourRestartRef.current = null;
      airborne.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      softParticleSpriteTex.dispose();
      windGeo.dispose();
      windMat.dispose();
      contactShadowPlane.geometry.dispose();
      tyreShadeGeo.dispose();
      contactShadowMat.dispose();
      envTex.dispose();
      pmremGenerator.dispose();
      sky.dispose();
      passengers.dispose();
      company.dispose();
      distanceTiers.dispose();
      traffic.dispose();
      modelT.dispose();
      vehicleRig.dispose();
      world.dispose();
      textures.dispose();
      rendererRef.current = null;
      renderer.dispose();
      cleanupOamaruQa();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [
    vehicleStateRef,
    controlsRef,
    envRef,
    cameraModeRef,
    recordCameraModeRef,
    controlModeRef,
    trialModeRef,
    headlightsManualRef,
    wiperOnRef,
    audioRef,
    hornTriggerRef,
    passengerActionTriggerRef,
    resetTriggerRef,
    holdRHeldRef,
    holdRSessionNonceRef,
    raceGridTriggerRef,
    arthurTourTriggerRef,
    arthurTourCancelTriggerRef,
    headLookInputRef,
    recorderControlRef,
    errandStateRef,
  ]);

  const activeErrandTarget =
    trialMode !== 'race' && (errandState.phase === 'to-pickup' || errandState.phase === 'to-dropoff')
      ? (() => {
          const job = OAMARU_ERRANDS[errandState.errandIndex];
          const isDropoff = errandState.phase === 'to-dropoff';
          const stop = isDropoff ? job.dropoff : job.pickup;
          return { x: stop.x, z: stop.z, label: stop.label, isDropoff };
        })()
      : null;

  const arthurSpec = PASSENGERS[0];
  const distToArthurM = Math.max(
    0,
    Math.round(Math.hypot(arthurSpec.pickupX - minimapTelemetry.x, arthurSpec.pickupZ - minimapTelemetry.z))
  );
  const showArthurTourCard = !startShieldOpen && !arthurTourHud && tourActive && passengerHud.onboardId === 'mechanic';
  const showStartupPrompt =
    !startShieldOpen &&
    !arthurTourHud &&
    trialMode === 'pre-race' &&
    !hasMetArthur &&
    !startupDismissed &&
    passengerHud.onboardId === null &&
    passengerHud.nearbyWaitingId === null &&
    passengerHud.noticeText === null;
  const activeLessonSteps = getArthurLessonSteps(touchControlsEnabled);
  const currentTourStep = activeLessonSteps[tourStepIdx] ?? activeLessonSteps[0];

  const isInPhotoMode =
    !startShieldOpen &&
    (photoMode || (isRecordingUi && recordCameraModeRef.current === 'orbit'));

  // Layer 3: ObjectiveChip (rendered top-right beside compass on landscape phone, below minimap otherwise)
  const objectiveChipWidthClass =
    touchControlsEnabled && !isPortrait
      ? 'max-w-[152px] min-[900px]:max-w-[235px]'
      : 'max-w-[min(198px,calc(100vw-168px))] sm:max-w-[240px]';

  const objectiveChipNode = (() => {
    if (!showHUD || startShieldOpen || gamePaused || isInPhotoMode) return null;

    if (arthurTourHud) {
      return (
        <div
          data-testid="objective-chip"
          className={`pointer-events-auto flex ${objectiveChipWidthClass} items-center justify-between gap-2 rounded-xl border border-[#D4A656]/55 bg-[#161411]/92 px-3 py-1.5 text-xs text-[#F4EFE6] shadow-xl`}
        >
          <span className="truncate font-medium">
            Arthur Tour <span className="font-mono-tabular text-[#E8C073]">· {arthurTourHud.progressPct}%</span>
          </span>
          {arthurTourHud.phase !== 'handover' && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                skipArthurTourRef.current?.();
                rendererRef.current?.domElement.focus({ preventScroll: true });
              }}
              className="rounded-md bg-[#D4A656] px-2 py-0.5 text-[11px] font-semibold text-[#17130E] hover:bg-[#e1b76a] shrink-0 cursor-pointer"
            >
              Take Wheel
            </button>
          )}
        </div>
      );
    }

    if (showArthurTourCard) {
      return (
        <div
          data-testid="objective-chip"
          className={`pointer-events-auto flex ${objectiveChipWidthClass} flex-col gap-1.5 rounded-xl border border-[#D4A656]/55 bg-[#161411]/92 px-3 py-2 text-xs text-[#F4EFE6] shadow-xl`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold text-[#E8C073]">
              Lesson {tourStepIdx + 1}/{activeLessonSteps.length} · {currentTourStep.title}
            </span>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              disabled={tourStepIdx === 0}
              onClick={(e) => {
                e.currentTarget.blur();
                setTourStepIdx((i) => Math.max(0, i - 1));
                rendererRef.current?.domElement.focus({ preventScroll: true });
              }}
              className="rounded border border-white/15 bg-white/8 px-2 py-0.5 text-[11px] disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            {tourStepIdx < activeLessonSteps.length - 1 ? (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTourStepIdx((i) => Math.min(activeLessonSteps.length - 1, i + 1));
                  rendererRef.current?.domElement.focus({ preventScroll: true });
                }}
                className="rounded bg-[#D4A656] px-2 py-0.5 text-[11px] font-semibold text-[#17130E] cursor-pointer"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTourActive(false);
                  grantAchievement.current('arthurs-apprentice');
                  rendererRef.current?.domElement.focus({ preventScroll: true });
                }}
                className="rounded bg-[#73c991] px-2 py-0.5 text-[11px] font-semibold text-[#0e1f14] cursor-pointer"
              >
                Finish
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onPassengerAction();
                rendererRef.current?.domElement.focus({ preventScroll: true });
              }}
              className="rounded border border-white/15 bg-white/8 px-2 py-0.5 text-[11px] text-[#CFC5B4] cursor-pointer"
            >
              Unload
            </button>
          </div>
        </div>
      );
    }

    if (passengerHud.nearbyWaitingId !== null) {
      return (
        <div
          data-testid="objective-chip"
          className={`pointer-events-auto flex ${objectiveChipWidthClass} items-center justify-between gap-2 rounded-xl border border-[#73c991]/55 bg-[#141b16]/94 px-3 py-1.5 text-xs text-[#eef8f0] shadow-xl`}
        >
          <span className="truncate">
            <strong className="text-[#8fe2aa]">{passengerHud.nearbyWaitingName}</strong> ·{' '}
            {passengerHud.nearbyWaitingDist} m
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onPassengerAction();
              rendererRef.current?.domElement.focus({ preventScroll: true });
            }}
            className="rounded bg-[#73c991] px-2 py-0.5 text-[11px] font-semibold text-[#0e1f14] shrink-0 cursor-pointer"
          >
            Board
          </button>
        </div>
      );
    }

    if (passengerHud.onboardId !== null) {
      const dropDist =
        passengerHud.dropoffX !== null && passengerHud.dropoffZ !== null
          ? Math.round(
              Math.hypot(passengerHud.dropoffX - minimapTelemetry.x, passengerHud.dropoffZ - minimapTelemetry.z)
            )
          : null;
      return (
        <div
          data-testid="objective-chip"
          className={`pointer-events-auto flex ${objectiveChipWidthClass} items-center justify-between gap-2 rounded-xl border border-[#5ec2e6]/50 bg-[#14191e]/94 px-3 py-1.5 text-xs text-[#eef6fa] shadow-xl`}
        >
          <span className="truncate">
            <strong className="text-[#7bd3f4]">{passengerHud.onboardName}</strong>
            {passengerHud.dropoffLabel ? ` → ${passengerHud.dropoffLabel}` : ''}
            {dropDist !== null ? ` (${dropDist} m)` : ''}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {passengerHud.onboardId === 'mechanic' && minimapTelemetry.vehicle === 'model-t' && (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTourStepIdx(0);
                  setTourActive(true);
                  rendererRef.current?.domElement.focus({ preventScroll: true });
                }}
                className="rounded bg-[#D4A656]/25 px-2 py-0.5 text-[11px] font-semibold text-[#E8C073] cursor-pointer"
              >
                Lesson
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onPassengerAction();
                rendererRef.current?.domElement.focus({ preventScroll: true });
              }}
              className="rounded bg-[#5ec2e6] px-2 py-0.5 text-[11px] font-semibold text-[#0d1921] cursor-pointer"
            >
              Unload
            </button>
          </div>
        </div>
      );
    }

    if (activeErrandTarget) {
      const eDist = Math.round(
        Math.hypot(activeErrandTarget.x - minimapTelemetry.x, activeErrandTarget.z - minimapTelemetry.z)
      );
      return (
        <div
          data-testid="objective-chip"
          className={`pointer-events-none flex ${objectiveChipWidthClass} items-center justify-between gap-2 rounded-xl border border-[#D4A656]/45 bg-[#161411]/92 px-3 py-1.5 text-xs text-[#F4EFE6] shadow-xl`}
        >
          <span className="truncate">
            {OAMARU_ERRANDS[errandState.errandIndex].title} · <span className="font-mono-tabular text-[#E8C073]">{eDist} m</span>
          </span>
        </div>
      );
    }

    if (showStartupPrompt) {
      return (
        <div
          data-testid="objective-chip"
          className={`pointer-events-auto flex ${objectiveChipWidthClass} items-center justify-between gap-1.5 rounded-xl border border-[#D4A656]/45 bg-[#161411]/92 text-xs text-[#F4EFE6] shadow-xl ${
            touchControlsEnabled ? 'py-0.5 pl-3 pr-0.5' : 'px-3 py-1.5 gap-2'
          }`}
        >
          <span className="font-medium truncate">
            Arthur <span className="font-mono-tabular text-[#E8C073]">· {distToArthurM} m</span>
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setStartupDismissed(true);
              rendererRef.current?.domElement.focus({ preventScroll: true });
            }}
            aria-label="Dismiss Arthur distance objective"
            className={
              touchControlsEnabled
                ? 'min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-sm font-semibold text-[#CFC5B4] hover:bg-white/10 hover:text-white cursor-pointer shrink-0 touch-manipulation'
                : 'rounded px-1 text-[11px] text-[#9E9280] hover:text-white cursor-pointer shrink-0'
            }
          >
            ×
          </button>
        </div>
      );
    }

    if (passengerHud.companyAboard.length > 0) {
      const names = passengerHud.companyAboard.map((id) => companyRow(id).name);
      return (
        <div
          data-testid="objective-chip"
          className={`pointer-events-auto flex ${objectiveChipWidthClass} items-center justify-between gap-2 rounded-xl border border-[#73c991]/55 bg-[#141b16]/94 px-3 py-1.5 text-xs text-[#eef8f0] shadow-xl`}
        >
          <span className="truncate">
            Along for the ride: <strong className="text-[#8fe2aa]">{names.join(', ')}</strong>
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onPassengerAction();
              rendererRef.current?.domElement.focus({ preventScroll: true });
            }}
            className="rounded bg-[#5ec2e6] px-2 py-0.5 text-[11px] font-semibold text-[#0d1921] shrink-0 cursor-pointer"
          >
            Unload {names.length > 1 ? names[names.length - 1] : ''}
          </button>
        </div>
      );
    }

    return null;
  })();

  // Layer 3: Strictly 1 CaptionLine resolved by priority (Arthur > Prompt > Chatter / Baa-bara)
  const resolvedCaption: { tone: 'arthur' | 'warn' | 'notice' | 'sheep' | 'chatter'; text: string } | null = (() => {
    if (startShieldOpen || gamePaused) return null;

    if (holdRProgress > 0) {
      return {
        tone: 'warn',
        text: `Hold R to reset car… (${Math.round(holdRProgress * 100)}%)`,
      };
    }

    if (snapshotToast) {
      return { tone: 'notice', text: snapshotToast };
    }

    if (isInPhotoMode || !showHUD) {
      return null;
    }

    // 1. Arthur tour voice
    if (arthurTourHud?.speakerLine) {
      return { tone: 'arthur', text: `Arthur: “${arthurTourHud.speakerLine}”` };
    }

    // 2. Active passenger spoken subtitle (must never be masked by pickup notices or prompts)
    if (sheepSubtitle) {
      return { tone: 'sheep', text: `Baa-bara: “${sheepSubtitle.text}”` };
    }
    if (dialogue?.isPassengerLine) {
      return {
        tone: dialogue.speaker.includes('Arthur') ? 'arthur' : 'chatter',
        text: `${dialogue.speaker}: “${dialogue.text}”`,
      };
    }

    // 3. Arthur curbside lesson step & coach tip
    if (showArthurTourCard) {
      return {
        tone: 'arthur',
        text: `Arthur (${currentTourStep.controlHint}): “${currentTourStep.instruction}”`,
      };
    }
    if (passengerHud.coachTip) {
      return { tone: 'arthur', text: `Arthur: ${passengerHud.coachTip}` };
    }

    // 4. Prompt / Warning
    if (minimapTelemetry.crankKickbackWarning) {
      return { tone: 'warn', text: 'Kickback! Retard spark (Q) before cranking.' };
    }
    if (kiwiGrudgeUi && trialMode === 'pre-race') {
      return {
        tone: 'warn',
        text: 'Kiwi grudge! Stop beside Constable Finch on Thames North to clear.',
      };
    }
    if (lateRacePressureUi && trialMode === 'race') {
      return {
        tone: 'warn',
        text: 'Pack closing in — watch for Brewery oak casks on Thames North!',
      };
    }
    if (passengerHud.noticeText) {
      return { tone: 'notice', text: passengerHud.noticeText };
    }
    if (inHarbourUi) {
      // U-031: no crank-start prompt while the car is going down.
      return { tone: 'warn', text: 'Overboard at Sumpter Wharf!' };
    }
    if (!minimapTelemetry.engineRunning) {
      return {
        tone: 'notice',
        text: touchControlsEnabled
          ? minimapTelemetry.ignitionOn
            ? 'Tap Crank to start the Model T engine.'
            : 'Tap Ignition, then Crank to start the Model T.'
          : minimapTelemetry.ignitionOn
            ? 'Press C to hand-crank the engine.'
            : 'Press I for Ignition, then C to hand-crank.',
      };
    }

    if (mouseLookFallbackHintVisible && !touchControlsEnabled) {
      return {
        tone: 'notice',
        text: 'Mouse look on — Click to look · Esc to stop',
      };
    }

    if (driverLookHintVisible && !touchControlsEnabled && cameraModeRef.current === 'cockpit') {
      return {
        tone: 'notice',
        text: 'Right-drag or Option-drag (or G) to look around · Z recentres · B looks back',
      };
    }

    // 5. Ambient Chatter
    if (dialogue) {
      return { tone: 'chatter', text: `${dialogue.speaker}: “${dialogue.text}”` };
    }

    return null;
  })();

  return (
    <div className="relative h-full w-full bg-[#1a1815] touch-none">
      <div ref={mountRef} className="absolute inset-0 h-full w-full touch-none" />
      <div
        ref={vignetteRef}
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          opacity: 0,
          background:
            'radial-gradient(ellipse at center, transparent 46%, rgba(16, 12, 8, 0.5) 100%)',
        }}
      />
      {showFpsOverlay && (
        <div
          ref={fpsOverlayRef}
          data-testid="fps-overlay"
          className="pointer-events-none absolute left-2 top-2 z-40 rounded bg-black/60 px-2 py-1 font-mono text-[11px] text-amber-100"
        >
          fps —
        </div>
      )}

      {/* Named Photo Mode Badge (Amendment #3) */}
      {isInPhotoMode && !gamePaused && (
        <div
          data-testid="photo-mode-badge"
          className="fixed top-[max(12px,env(safe-area-inset-top))] left-[calc(max(12px,env(safe-area-inset-left))+52px)] sm:top-[max(16px,env(safe-area-inset-top))] sm:left-[calc(max(16px,env(safe-area-inset-left))+102px)] z-[35] flex items-center gap-2 rounded-xl border border-[#D4A656]/60 bg-[#161411]/92 px-3 py-1.5 text-xs text-[#F4EFE6] shadow-xl"
        >
          {isRecordingUi && <span className="h-2 w-2 rounded-full bg-[#e6544f] animate-pulse" />}
          <span className="font-mono-tabular font-semibold tracking-wider text-[#E8C073]">
            {isRecordingUi ? 'REC · PHOTO MODE' : 'PHOTO MODE'}
          </span>
          {onCaptureSnapshot && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onCaptureSnapshot();
                rendererRef.current?.domElement.focus({ preventScroll: true });
              }}
              className="rounded border border-white/15 bg-white/8 px-2 py-0.5 text-[11px] hover:bg-white/15 cursor-pointer"
            >
              Postcard (F2)
            </button>
          )}
          {onExitPhotoMode && !isRecordingUi && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onExitPhotoMode();
                rendererRef.current?.domElement.focus({ preventScroll: true });
              }}
              className="rounded bg-[#D4A656] px-2 py-0.5 text-[11px] font-semibold text-[#17130E] cursor-pointer"
            >
              Exit
            </button>
          )}
        </div>
      )}

      {/* Strictly 1 Bottom-Centre CaptionLine inside viewport container (C-018, C-023) */}
      {resolvedCaption && (
        <div
          data-testid="caption-line"
          role="status"
          aria-live="polite"
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-[35] rounded-xl border px-4 py-2 text-center text-sm leading-snug shadow-xl backdrop-blur-[2px] ${
            touchControlsEnabled
              ? isPortrait
                ? 'bottom-2.5 w-max max-w-[min(440px,calc(100%-24px))]'
                : 'bottom-[136px] w-max max-w-[min(420px,calc(100%-24px))] min-[780px]:bottom-[max(10px,env(safe-area-inset-bottom))] min-[780px]:max-w-[min(268px,calc(100%-560px))]'
              : 'bottom-[max(16px,env(safe-area-inset-bottom))] w-max max-w-[min(560px,calc(100%-24px))] md:max-w-[min(620px,calc(100%-440px))] md:text-[17px] md:px-5'
          } ${
            resolvedCaption.tone === 'warn'
              ? 'border-[#d96b52]/70 bg-[#261613]/94 text-[#fbeae6]'
              : resolvedCaption.tone === 'arthur' || resolvedCaption.tone === 'sheep'
                ? 'border-[#D4A656]/55 bg-[#15120e]/94 text-[#F6F1E7]'
                : 'border-white/15 bg-[#161411]/92 text-[#DFD5C5]'
          }`}
        >
          <span className={resolvedCaption.tone === 'sheep' ? 'font-display italic font-medium tracking-[0.01em]' : ''}>
            {resolvedCaption.text}
          </span>
        </div>
      )}

      {/* Milestone Toast (docked clear of CaptionLine, MobileTouchControls, and top-centre 40%) */}
      {showHUD && !startShieldOpen && !gamePaused && !isInPhotoMode && achievementToast && (
        <div
          data-testid="milestone-toast"
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed z-[35] rounded-xl border border-[#D4A656]/70 bg-[#18140F]/95 px-3 text-[#F6F1E7] shadow-2xl ${
            touchControlsEnabled
              ? isPortrait
                ? 'py-2 top-[calc(max(12px,env(safe-area-inset-top))+142px)] left-[max(12px,env(safe-area-inset-left))] sm:top-[calc(max(16px,env(safe-area-inset-top))+142px)] sm:left-[max(16px,env(safe-area-inset-left))] w-[min(214px,calc(100vw-24px))]'
                : controlsHintVisible
                  ? 'py-1.5 top-[calc(max(12px,env(safe-area-inset-top))+164px)] right-[max(12px,env(safe-area-inset-right))] sm:top-[calc(max(16px,env(safe-area-inset-top))+162px)] sm:right-[max(16px,env(safe-area-inset-right))] w-[min(238px,calc(100vw-24px))]'
                  : 'py-2 top-[calc(max(12px,env(safe-area-inset-top))+86px)] right-[max(12px,env(safe-area-inset-right))] sm:top-[calc(max(16px,env(safe-area-inset-top))+84px)] sm:right-[max(16px,env(safe-area-inset-right))] w-[min(220px,calc(100vw-24px))]'
              : 'py-2 bottom-[max(80px,calc(env(safe-area-inset-bottom)+64px))] right-[max(16px,env(safe-area-inset-right))] w-[min(280px,calc(100vw-24px))]'
          }`}
        >
          <p className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#E8C073]">
            Milestone Unlocked
          </p>
          <p className="mt-0.5 font-display text-sm font-semibold leading-tight text-[#F6F1E7]">
            {achievementToast.title}
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-[#CFC5B4] line-clamp-2">
            {achievementToast.subtitle}
          </p>
        </div>
      )}

      {/* Race Countdown Banner (inside viewport container, clear of touch corners & top-centre 40%) */}
      {showHUD && raceCountdownBanner && trialMode === 'race' && !startShieldOpen && !gamePaused && (
        <div
          role="status"
          aria-live="assertive"
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-[36] flex justify-center ${
            touchControlsEnabled
              ? isPortrait
                ? 'bottom-16 max-w-[calc(100%-24px)]'
                : 'bottom-[175px] max-w-[calc(100%-24px)] min-[780px]:bottom-16 min-[780px]:max-w-[min(268px,calc(100%-560px))]'
              : 'bottom-16 max-w-[calc(100%-24px)]'
          }`}
        >
          <div className="flex items-center gap-3 rounded-xl border border-[#D4A656]/75 bg-[#15120e]/94 px-4 py-1.5 text-center shadow-2xl">
            <span
              className={`font-display text-2xl sm:text-3xl font-bold leading-none ${
                raceCountdownBanner === 'GO!' ? 'text-[#7ce09e]' : 'text-[#F6F1E7]'
              }`}
            >
              {raceCountdownBanner}
            </span>
            <span className="text-[11px] text-[#DFD5C5]">
              {raceCountdownBanner === 'GO!'
                ? 'Flag dropped — beat ten rivals!'
                : '1914 Trial · Hold for GO!'}
            </span>
          </div>
        </div>
      )}

      {raceFinishModal && trialMode === 'race' && !startShieldOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="1914 Official Trial Standings"
          className="fixed inset-0 z-[45] flex items-center justify-center bg-black/55 p-3 sm:p-6 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md max-h-[86vh] flex flex-col rounded-2xl border border-[#D4A656]/60 bg-[#171410]/96 text-[#F4EFE6] shadow-2xl overflow-hidden">
            <div className="border-b border-white/10 px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[#E8C073]">
                  Oamaru 1914 · Official Lap {raceFinishModal.lapCompleted} Classification
                </p>
                <h2 className="font-display text-lg font-semibold text-[#F6F1E7]">
                  Finished{' '}
                  {(() => {
                    const r = raceFinishModal.standings.find((s) => s.isPlayer)?.rank ?? 1;
                    const suf = r === 1 ? 'st' : r === 2 ? 'nd' : r === 3 ? 'rd' : 'th';
                    return `${r}${suf} of ${raceFinishModal.standings.length}`;
                  })()}
                </h2>
              </div>
              <div className="text-right font-mono-tabular text-xs text-[#CFC5B4]">
                <div>
                  Lap {Math.floor(raceFinishModal.lapSec / 60)}:
                  {(raceFinishModal.lapSec % 60).toFixed(1).padStart(4, '0')}
                </div>
                <div className="text-[11px] text-[#9ee0af]">
                  Courtesy {raceFinishModal.courtesyScore}%
                </div>
              </div>
            </div>

            <div className="overflow-y-auto px-3 py-2 divide-y divide-white/8">
              {raceFinishModal.standings.map((row) => (
                <div
                  key={row.id}
                  className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs ${
                    row.isPlayer
                      ? 'bg-[#D4A656]/22 text-[#fff5df] font-semibold'
                      : 'text-[#DFD5C5]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-tabular w-6 text-right text-[#E8C073] shrink-0">
                      #{row.rank}
                    </span>
                    <span className="truncate">{row.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] uppercase tracking-wide text-[#9E9280]">
                      {row.category === 'player'
                        ? 'Model T'
                        : row.category === 'van'
                          ? 'Cask Van'
                          : row.category}
                    </span>
                    <span className="font-mono-tabular w-12 text-right text-[11px] text-[#CFC5B4]">
                      {row.rank === 1 ? 'Leader' : `-${row.gapMeters}m`}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-white/10 px-4 py-3 flex items-center justify-end gap-2">
              {onRestartRaceGrid && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setRaceFinishModal(null);
                    onRestartRaceGrid();
                    rendererRef.current?.domElement.focus({ preventScroll: true });
                  }}
                  className="rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-[#EAE2D3] hover:bg-white/15 transition-colors cursor-pointer"
                >
                  Restart Grid
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setRaceFinishModal(null);
                  rendererRef.current?.domElement.focus({ preventScroll: true });
                }}
                className="rounded-lg bg-[#D4A656] px-3.5 py-1.5 text-xs font-semibold text-[#17130E] hover:bg-[#e1b76a] transition-colors cursor-pointer"
              >
                Keep Racing
              </button>
            </div>
          </div>
        </div>
      )}

      {harbourGameOver && !startShieldOpen && (
        <HarbourGameOverCard
          info={harbourGameOver}
          onRestartHere={() => {
            harbourRestartRef.current?.();
            rendererRef.current?.domElement.focus({ preventScroll: true });
          }}
          onRestartGrid={
            onRestartRaceGrid
              ? () => {
                  setHarbourGameOver(null);
                  onRestartRaceGrid();
                  rendererRef.current?.domElement.focus({ preventScroll: true });
                }
              : undefined
          }
          onMainMenu={
            onReturnToMainMenu
              ? () => {
                  // Leave the car on the planks, not on the seabed, for whatever the player picks next.
                  harbourRestartRef.current?.();
                  onReturnToMainMenu();
                }
              : undefined
          }
        />
      )}

      {!startShieldOpen && !gamePaused && !isInPhotoMode && (
        <MinimapOverlay
          telemetry={minimapTelemetry}
          trialMode={trialMode}
          rivals={minimapMeta.rivals}
          trainPos={minimapMeta.trainPos}
          piperPos={minimapMeta.piperPos}
          waitingPassengers={minimapMeta.waitingPassengers}
          passengerTarget={minimapMeta.passengerTarget}
          errandTarget={activeErrandTarget}
          hasStartedOnce={hasStartedOnce}
          showMapWidget={showHUD}
          onOpenFullMap={onOpenMapSheet}
          objectiveSlot={objectiveChipNode}
        />
      )}

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#181512] text-[#F4EFE6]">
          <div className="max-w-md border border-white/15 bg-[#221e19] p-6 text-center">
            <h2 className="font-display text-xl font-semibold">Graphics Context Paused</h2>
            <p className="mt-2 text-sm text-[#cfc6b6]">
              The WebGL rendering context was interrupted. Reload the page to resume the Oamaru 1914 Model T simulation.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
