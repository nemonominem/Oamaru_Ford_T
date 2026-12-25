/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlsHintOverlay, InputDeviceKind } from './components/ControlsHintOverlay';
import { InstrumentPill } from './components/InstrumentPill';
import { LiveHandsStrip } from './components/LiveHandsStrip';
import { MinimapSharedData } from './components/MinimapOverlay';
import { MobileTouchControls, TouchDrivingState, TouchSteerMode } from './components/MobileTouchControls';
import {
  GameStateHandle,
  OamaruViewport,
  RecorderControlHandle,
  RecordingStatusState,
} from './components/OamaruViewport';
import { StartShieldModal } from './components/StartShieldModal';
import { validDriver, type DriverId } from './sim/roster';
import { PauseButton, WorkshopSheet, WorkshopTab } from './components/WorkshopSheet';
import { HelpOverlay } from './help/HelpOverlay';
import { UnlockedAchievementsMap, loadUnlockedAchievements } from './sim/achievements';
import { ModelTAudioEngine } from './sim/audio';
import { computeAmbientTempC, getSeasonClimateInfo, pickLikelyWeather } from './sim/climate';
import {
  ActiveErrandState,
  OAMARU_ERRANDS,
  cancelErrandState,
  loadErrandCompletionCounts,
  loadTrialRecords,
  saveErrandCompletionCounts,
  startOrAdvanceErrandState,
} from './sim/errands';
import type { GameState } from './sim/gameState';
import { validVehicle, type VehicleId } from './sim/vehicles/vehicleSpecs';
import { createInitialVehicleState, toggleIgnition, triggerHandCrank } from './sim/physics';
import { PassengerHudState } from './sim/passengers';
import { exitPointerLockSafe, requestPointerLockSafe } from './sim/pointerLock';
import { isQaModeEnabled } from './qa/qaGate';
import { getRenderedGroundHeight } from './sim/terrain';
import {
  CameraMode,
  ControlMode,
  EnvironmentState,
  HeadLookInput,
  HistoricalBuilding,
  Landmark,
  TimeOfDayPreset,
  TrialMode,
  VehicleControls,
  VehicleState,
  WeatherType,
} from './sim/types';

function buildInitialEnv(): EnvironmentState {
  const dayOfYear = 45; // 14 Feb (Oamaru Summer)
  const timeHour = 14.0;
  const info = getSeasonClimateInfo(dayOfYear);
  const weather = pickLikelyWeather(dayOfYear, timeHour, 0);
  const temperatureC = computeAmbientTempC(dayOfYear, timeHour, weather);

  return {
    weather,
    autoWeather: true,
    dayOfYear,
    seasonName: info.seasonName,
    dateLabel: info.dateLabel,
    temperatureC,
    sunriseHour: info.sunriseHour,
    sunsetHour: info.sunsetHour,
    timePreset: 'day',
    timeHour,
    windMps: weather === 'windy' ? 14.8 : weather === 'rainy' ? 7.8 : 1.8,
    wetness: weather === 'rainy' ? 1.0 : 0,
    snowCover: weather === 'snowy' ? 1.0 : 0,
    visibilityMeters: weather === 'snowy' ? 85 : weather === 'rainy' ? 110 : 300,
  };
}

const CONTROLS_OVERLAY_PREF_KEY = 'oamaru_1914_controls_overlay_pref_v1';
const CONTROLS_OVERLAY_SEEN_KEY = 'oamaru_1914_controls_overlay_seen_v1';
const TOUCH_STEER_MODE_KEY = 'oamaru_1914_touch_steer_mode_v1';
const MOUSE_LOOK_PREF_KEY = 'oamaru_1914_mouse_look_pref_v1';
const DRIVER_KEY = 'oamaru_1914_driver_v1';
const VEHICLE_KEY = 'oamaru_1914_vehicle_v1';

/** Who drove last time, or the roster's first driver. */
function loadDriver(): DriverId {
  try {
    return validDriver(window.localStorage.getItem(DRIVER_KEY));
  } catch {
    return validDriver(null); // no storage access
  }
}

/** What was driven last time, or the Ford. */
function loadVehicle(): VehicleId {
  try {
    return validVehicle(window.localStorage.getItem(VEHICLE_KEY));
  } catch {
    return validVehicle(null); // no storage access
  }
}

/**
 * Mouse-look preference (Gilles, 19 Dec 2026: "mouse turn head on by default").
 * Saved choice wins; otherwise ON for a fine pointer (mouse or trackpad) and OFF for touch-only screens,
 * where pointer lock means nothing and the 1-finger drag / gyro paths already turn the head.
 * The preference is separate from the live engaged state (`mouseLookLocked`): Esc frees the pointer for
 * this stint only, and every return to driving re-engages it while the preference is on.
 */
function loadMouseLookPref(): boolean {
  try {
    const raw = window.localStorage.getItem(MOUSE_LOOK_PREF_KEY);
    if (raw === 'on') return true;
    if (raw === 'off') return false;
  } catch {
    // ignore storage access issues
  }
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(any-pointer: fine)').matches;
}

function loadTouchSteerMode(): TouchSteerMode {
  try {
    const raw = window.localStorage.getItem(TOUCH_STEER_MODE_KEY);
    if (raw === 'buttons' || raw === 'pad') return raw;
  } catch {
    // ignore storage access issues
  }
  return 'pad';
}

function loadControlsOverlayPref(): 'auto' | 'on' | 'off' {
  try {
    const raw = window.localStorage.getItem(CONTROLS_OVERLAY_PREF_KEY);
    if (raw === 'on' || raw === 'off') return raw;
  } catch {
    // ignore storage access issues
  }
  return 'auto';
}

function loadControlsOverlaySeen(): boolean {
  try {
    return window.localStorage.getItem(CONTROLS_OVERLAY_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const vehicleStateRef = useRef<VehicleState>(createInitialVehicleState(loadTrialRecords()));
  const controlsRef = useRef<VehicleControls>({
    steer: 0,
    horn: false,
    throttleInput: 0,
    brakeInput: 0,
    reverseInput: false,
    handThrottle: 0.16,
    sparkAdvance: 0.4,
    lowPedal: false,
    reversePedal: false,
    brakePedal: false,
    handbrakePos: 0.5,
  });

  const envRef = useRef<EnvironmentState>(buildInitialEnv());

  const cameraModeRef = useRef<CameraMode>('orbit');
  const userPickedCameraRef = useRef<boolean>(false);
  const recordCameraModeRef = useRef<CameraMode>('orbit');
  const controlModeRef = useRef<ControlMode>('standard');
  const trialModeRef = useRef<TrialMode>('pre-race');
  const headlightsManualRef = useRef<boolean | null>(null);
  const wiperOnRef = useRef<boolean>(false);
  const audioRef = useRef<ModelTAudioEngine>(new ModelTAudioEngine());
  const hornTriggerRef = useRef<number>(0);
  const passengerActionTriggerRef = useRef<number>(0);
  const resetTriggerRef = useRef<number>(0);
  const raceGridTriggerRef = useRef<number>(0);
  const arthurTourTriggerRef = useRef<number>(0);
  const arthurTourCancelTriggerRef = useRef<number>(0);
  const headLookInputRef = useRef<HeadLookInput>({
    lookBackHeld: false,
    recentreNonce: 0,
    gyroEnabled: false,
    mouseLookLocked: false,
  });
  const recorderControlRef = useRef<RecorderControlHandle | null>(null);
  const gameStateHandleRef = useRef<GameStateHandle | null>(null);
  const envManualRevisionRef = useRef<number>(0);

  const [qaScenarioId, setQaScenarioId] = useState<string | null>(null);

  const [startShieldOpen, setStartShieldOpen] = useState<boolean>(true);
  const [driver, setDriver] = useState<DriverId>(loadDriver);
  const handleDriverChange = useCallback((next: DriverId) => {
    setDriver(next);
    try {
      window.localStorage.setItem(DRIVER_KEY, next);
    } catch {
      // the choice then lasts for this visit
    }
  }, []);
  const [dogInFront, setDogInFront] = useState(false);
  const [vehicle, setVehicle] = useState<VehicleId>(loadVehicle);
  const handleVehicleChange = useCallback((next: VehicleId) => {
    setVehicle(next);
    try {
      window.localStorage.setItem(VEHICLE_KEY, next);
    } catch {
      // the choice then lasts for this visit
    }
  }, []);
  const startShieldOpenRef = useRef<boolean>(true);
  startShieldOpenRef.current = startShieldOpen;

  const [activeSheet, setActiveSheet] = useState<'none' | WorkshopTab>('none');
  const activeSheetRef = useRef<'none' | WorkshopTab>('none');
  activeSheetRef.current = activeSheet;
  const returnToStartShieldRef = useRef<boolean>(false);

  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const helpOpenRef = useRef<boolean>(false);
  helpOpenRef.current = helpOpen;
  const [helpAnchor, setHelpAnchor] = useState<string | null>(null);

  const [raceFinishModalOpen, setRaceFinishModalOpen] = useState<boolean>(false);
  const raceFinishModalOpenRef = useRef<boolean>(false);
  raceFinishModalOpenRef.current = raceFinishModalOpen;

  const [hasStartedOnce, setHasStartedOnce] = useState<boolean>(false);
  const [arthurTourActive, setArthurTourActive] = useState<boolean>(false);
  const [photoMode, setPhotoMode] = useState<boolean>(false);
  const [steerSensitivity, setSteerSensitivity] = useState<number>(1.0);
  const steerSensitivityRef = useRef<number>(1.0);
  steerSensitivityRef.current = steerSensitivity;

  const [holdRProgress, setHoldRProgress] = useState<number>(0);
  const [heldResetNonce, setHeldResetNonce] = useState<number>(0);
  const holdRHeldRef = useRef<boolean>(false);
  const holdRSessionNonceRef = useRef<number>(0);

  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  const [telemetry, setTelemetry] = useState<VehicleState>(() => ({
    ...vehicleStateRef.current,
    wheels: [...vehicleStateRef.current.wheels] as VehicleState['wheels'],
  }));
  const [envState, setEnvState] = useState<EnvironmentState>(() => ({ ...envRef.current }));
  const [minimapData, setMinimapData] = useState<MinimapSharedData | null>(null);

  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [recordCameraMode, setRecordCameraMode] = useState<CameraMode>('orbit');
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatusState>({
    isRecording: false,
    elapsedSec: 0,
    recordedMode: 'orbit',
    error: null,
    lastSavedFilename: null,
  });
  const [controlMode, setControlMode] = useState<ControlMode>('standard');
  const [trialMode, setTrialMode] = useState<TrialMode>('pre-race');
  const [qualityMode, setQualityMode] = useState<'fun' | 'realistic'>('fun');
  const [showHUD, setShowHUD] = useState(true);
  const [muted, setMuted] = useState<boolean>(false);
  const [headlightsOn, setHeadlightsOn] = useState<boolean>(false);
  const [wiperOn, setWiperOn] = useState<boolean>(false);
  const [unlockedAchievements, setUnlockedAchievements] = useState<UnlockedAchievementsMap>(() =>
    loadUnlockedAchievements()
  );
  const [passengerHud, setPassengerHud] = useState<PassengerHudState>({
    onboardId: null,
    onboardName: null,
    onboardRole: null,
    dropoffLabel: null,
    dropoffX: null,
    dropoffZ: null,
    nearbyWaitingId: null,
    nearbyWaitingName: null,
    nearbyWaitingRole: null,
    nearbyWaitingDist: null,
    waitingPoints: [],
    companyAboard: [],
    coachTip: null,
    coachFocusKey: null,
    noticeText: null,
  });

  const [errandState, setErrandState] = useState<ActiveErrandState>(() => ({
    errandIndex: 0,
    phase: 'idle',
    completedCount: loadTrialRecords().errandsCompleted,
    cleanStreak: 0,
    statusMessage: null,
  }));
  const errandStateRef = useRef<ActiveErrandState>(errandState);
  errandStateRef.current = errandState;

  const [errandCompletionCounts, setErrandCompletionCounts] = useState<Record<string, number>>(() =>
    loadErrandCompletionCounts()
  );
  const prevErrandPhaseRef = useRef<ActiveErrandState['phase']>(errandState.phase);
  useEffect(() => {
    const prevPhase = prevErrandPhaseRef.current;
    prevErrandPhaseRef.current = errandState.phase;
    if (prevPhase !== 'completed' && errandState.phase === 'completed') {
      const finishedJob = OAMARU_ERRANDS[errandState.errandIndex];
      if (finishedJob) {
        setErrandCompletionCounts((prevCounts) => {
          const nextCounts = {
            ...prevCounts,
            [finishedJob.id]: (prevCounts[finishedJob.id] ?? 0) + 1,
          };
          saveErrandCompletionCounts(nextCounts);
          return nextCounts;
        });
      }
    }
  }, [errandState.phase, errandState.errandIndex]);

  const [gyroLookEnabled, setGyroLookEnabled] = useState<boolean>(false);
  const [mouseLookLocked, setMouseLookLocked] = useState<boolean>(false);
  const [mouseLookPref, setMouseLookPref] = useState<boolean>(() => loadMouseLookPref());
  const mouseLookPrefRef = useRef<boolean>(mouseLookPref);
  const justUnlockedMouseLookAtRef = useRef<number>(-10000);
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return coarse || window.innerWidth < 900 || navigator.maxTouchPoints > 0;
  });
  const [lastInputDevice, setLastInputDevice] = useState<InputDeviceKind>(() => {
    if (typeof window === 'undefined') return 'keyboard';
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return coarse || window.innerWidth < 900 || navigator.maxTouchPoints > 0 ? 'touch' : 'keyboard';
  });
  const [controlsOverlayPref, setControlsOverlayPref] = useState<'auto' | 'on' | 'off'>(() =>
    loadControlsOverlayPref()
  );
  const controlsOverlayPrefRef = useRef<'auto' | 'on' | 'off'>(controlsOverlayPref);
  controlsOverlayPrefRef.current = controlsOverlayPref;
  const [controlsOverlayAutoActive, setControlsOverlayAutoActive] = useState<boolean>(
    () => !loadControlsOverlaySeen()
  );
  const controlsOverlayAutoActiveRef = useRef<boolean>(controlsOverlayAutoActive);
  controlsOverlayAutoActiveRef.current = controlsOverlayAutoActive;
  const [controlsOverlayFading, setControlsOverlayFading] = useState<boolean>(false);
  const firstDriveElapsedMsRef = useRef<number>(0);
  const autoFadeTimerRef = useRef<number | null>(null);
  const autoFadeStartedRef = useRef<boolean>(false);

  const controlsOverlayEnabled =
    controlsOverlayPref === 'on'
      ? true
      : controlsOverlayPref === 'off'
        ? false
        : controlsOverlayAutoActive;

  const [touchSteerMode, setTouchSteerMode] = useState<TouchSteerMode>(() => loadTouchSteerMode());

  const gamePaused = startShieldOpen || raceFinishModalOpen || activeSheet !== 'none' || helpOpen;
  const gamePausedRef = useRef<boolean>(gamePaused);
  gamePausedRef.current = gamePaused;

  const pressedKeysRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<TouchDrivingState>({
    steerLeft: false,
    steerRight: false,
    steerAnalog: 0,
    drive: false,
    brake: false,
    reverse: false,
  });

  const clearHoldResetTimer = useCallback(() => {
    holdRHeldRef.current = false;
    holdRSessionNonceRef.current += 1;
    setHoldRProgress(0);
  }, []);

  const clearTouchInputs = useCallback(() => {
    touchInputRef.current = {
      steerLeft: false,
      steerRight: false,
      steerAnalog: 0,
      drive: false,
      brake: false,
      reverse: false,
    };
  }, []);

  const focusGameCanvas = useCallback(() => {
    window.requestAnimationFrame(() => {
      if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
        document.activeElement.blur();
      }
      const canvasEl = document.querySelector('main canvas');
      if (canvasEl instanceof HTMLElement) {
        canvasEl.focus({ preventScroll: true });
      }
    });
  }, []);

  const syncKeysToControls = useCallback(() => {
    const keys = pressedKeysRef.current;
    const touch = touchInputRef.current;
    const ctrl = controlsRef.current;

    const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const arrowLeft = keys.has('ArrowLeft');
    const arrowRight = keys.has('ArrowRight');
    const arrowUp = keys.has('ArrowUp');
    const arrowDown = keys.has('ArrowDown');

    const left = keys.has('KeyA') || arrowLeft;
    const right = keys.has('KeyD') || arrowRight;
    const keySteer = (right ? 1 : 0) - (left ? 1 : 0);
    const btnTouchSteer = (touch.steerRight ? 1 : 0) - (touch.steerLeft ? 1 : 0);
    const rawTouchSteer = touch.steerAnalog !== 0 ? touch.steerAnalog : btnTouchSteer;
    const rawSteer = keySteer !== 0 ? keySteer : rawTouchSteer;
    ctrl.steer = Math.max(-1, Math.min(1, rawSteer * steerSensitivityRef.current));

    const fwd = keys.has('KeyW') || arrowUp || touch.drive;
    const back = keys.has('KeyS') || arrowDown || touch.brake;
    const rev = keys.has('KeyX') || touch.reverse;

    if (controlModeRef.current === 'standard') {
      ctrl.throttleInput = fwd ? 1 : 0;
      ctrl.brakeInput = back ? 1 : 0;
      ctrl.reverseInput = rev;
      // Preserve Space Park-Brake latch unless Space is actively held in WASD mode
      if (keys.has('Space')) {
        ctrl.handbrakePos = 1.0;
      } else if (ctrl.handbrakePos > 0.7 && !gamePausedRef.current) {
        // Leave manual Park latch unchanged if engaged via Space/UI only when released below;
        // in WASD, Space acts as momentary handbrake while held
        ctrl.handbrakePos = 0.5;
      }
    } else {
      ctrl.lowPedal = shiftHeld || touch.drive;
      ctrl.reversePedal = rev;
      ctrl.brakePedal = back;
      if (keys.has('KeyW') || arrowUp) {
        ctrl.handThrottle = Math.min(1, ctrl.handThrottle + 0.02);
      }
    }
  }, []);

  const releaseAllHeldInputs = useCallback(() => {
    clearHoldResetTimer();
    headLookInputRef.current.lookBackHeld = false;
    pressedKeysRef.current.clear();
    clearTouchInputs();

    const ctrl = controlsRef.current;
    ctrl.steer = 0;
    ctrl.horn = false;
    ctrl.throttleInput = 0;
    ctrl.brakeInput = 0;
    ctrl.reverseInput = false;
    ctrl.lowPedal = false;
    ctrl.reversePedal = false;
    ctrl.brakePedal = false;
    // Note: handbrakePos, handThrottle, sparkAdvance, and gear are latches and never altered by input release/pause.

    setHeldResetNonce((n) => n + 1);
  }, [clearHoldResetTimer, clearTouchInputs]);

  // Filled once engageMouseLookIfPreferred exists (it depends on callbacks declared below).
  const engageMouseLookIfPreferredRef = useRef<() => void>(() => {});

  const requestMouseLookPointerLock = useCallback(() => {
    if (
      !headLookInputRef.current.mouseLookLocked ||
      gamePausedRef.current ||
      startShieldOpenRef.current ||
      raceFinishModalOpenRef.current ||
      cameraModeRef.current === 'orbit'
    ) {
      return;
    }
    const canvasEl = document.querySelector('main canvas');
    if (canvasEl instanceof HTMLElement && document.pointerLockElement !== canvasEl) {
      void requestPointerLockSafe(canvasEl, () => {
        if (
          headLookInputRef.current.mouseLookLocked &&
          !gamePausedRef.current &&
          !startShieldOpenRef.current
        ) {
          window.dispatchEvent(new Event('oamaru-pointerlock-refused'));
        }
      });
    }
  }, []);

  const openPauseSheet = useCallback((tab: WorkshopTab = 'journal') => {
    activeSheetRef.current = tab;
    gamePausedRef.current = true;
    setActiveSheet(tab);
    if (document.pointerLockElement) {
      void exitPointerLockSafe();
    }
  }, []);

  const openSettingsFromStartShield = useCallback(() => {
    returnToStartShieldRef.current = true;
    startShieldOpenRef.current = false;
    activeSheetRef.current = 'settings';
    gamePausedRef.current = true;
    setStartShieldOpen(false);
    setActiveSheet('settings');
  }, []);

  const openHelpOverlay = useCallback((anchor?: string) => {
    setHelpAnchor(anchor ?? 'getting-started');
    helpOpenRef.current = true;
    gamePausedRef.current = true;
    setHelpOpen(true);
    if (document.pointerLockElement) {
      void exitPointerLockSafe();
    }
  }, []);

  const closeHelpOverlay = useCallback(() => {
    helpOpenRef.current = false;
    setHelpOpen(false);
    const stillPaused = Boolean(
      startShieldOpenRef.current || raceFinishModalOpenRef.current || activeSheetRef.current !== 'none'
    );
    gamePausedRef.current = stillPaused;
    if (!stillPaused) {
      focusGameCanvas();
      engageMouseLookIfPreferredRef.current();
    }
  }, [focusGameCanvas]);

  const resumeFromPause = useCallback(() => {
    if (returnToStartShieldRef.current) {
      returnToStartShieldRef.current = false;
      activeSheetRef.current = 'none';
      startShieldOpenRef.current = true;
      gamePausedRef.current = true;
      setActiveSheet('none');
      setStartShieldOpen(true);
      return;
    }
    activeSheetRef.current = 'none';
    gamePausedRef.current = Boolean(
      startShieldOpenRef.current || raceFinishModalOpenRef.current || helpOpenRef.current
    );
    setActiveSheet('none');
    focusGameCanvas();
    engageMouseLookIfPreferredRef.current();
  }, [focusGameCanvas]);

  const setMouseLookLockedSynced = useCallback(
    (next: boolean, fromPointerLockExit = false) => {
      if (fromPointerLockExit) {
        justUnlockedMouseLookAtRef.current = performance.now();
      }
      headLookInputRef.current.mouseLookLocked = next;
      setMouseLookLocked(next);
      if (next && !gamePausedRef.current && !startShieldOpenRef.current && cameraModeRef.current !== 'orbit') {
        const canvasEl = document.querySelector('main canvas');
        if (canvasEl instanceof HTMLElement) {
          canvasEl.focus({ preventScroll: true });
          requestMouseLookPointerLock();
        }
      } else if (!next && document.pointerLockElement) {
        void exitPointerLockSafe();
      }
    },
    [requestMouseLookPointerLock]
  );

  /** Re-engage hold-free mouse look on every return to driving while the preference is on. */
  const engageMouseLookIfPreferred = useCallback(() => {
    if (!mouseLookPrefRef.current || cameraModeRef.current === 'orbit') return;
    if (headLookInputRef.current.mouseLookLocked) {
      requestMouseLookPointerLock();
      return;
    }
    setMouseLookLockedSynced(true);
  }, [requestMouseLookPointerLock, setMouseLookLockedSynced]);
  engageMouseLookIfPreferredRef.current = engageMouseLookIfPreferred;

  useEffect(() => {
    audioRef.current.setPaused(gamePaused);
    if (gamePaused) {
      releaseAllHeldInputs();
    }
  }, [gamePaused, releaseAllHeldInputs]);

  useEffect(() => {
    const onResize = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    const onOrientationChange = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
      releaseAllHeldInputs();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        releaseAllHeldInputs();
        setMouseLookLockedSynced(false);
      }
    };
    const onPageHide = () => {
      releaseAllHeldInputs();
      setMouseLookLockedSynced(false);
    };
    const onPointerCancel = () => releaseAllHeldInputs();

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrientationChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pointercancel', onPointerCancel);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrientationChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, [releaseAllHeldInputs, setMouseLookLockedSynced]);

  const handleResetVehicle = useCallback(() => {
    const fresh = createInitialVehicleState(loadTrialRecords());
    vehicleStateRef.current = fresh;
    controlsRef.current.handThrottle = fresh.handThrottle;
    controlsRef.current.sparkAdvance = fresh.sparkAdvance;
    controlsRef.current.handbrakePos = 0.5;
    resetTriggerRef.current += 1;
  }, []);

  const handleJumpToBuilding = useCallback(
    (building: HistoricalBuilding) => {
      returnToStartShieldRef.current = false;
      setHasStartedOnce(true);
      const groundH = getRenderedGroundHeight(building.approachX, building.approachZ);
      const v = vehicleStateRef.current;
      v.x = building.approachX;
      v.z = building.approachZ;
      v.y = groundH;
      v.vx = 0;
      v.vy = 0;
      v.vz = 0;
      v.yaw = building.approachYaw;
      v.yawRate = 0;
      v.pitch = 0;
      v.roll = 0;
      v.gear = 'N';
      const focusLm: Landmark = {
        id: building.id,
        name: building.name,
        subtitle: building.streetLocation,
        x: building.x,
        z: building.z,
        radius: 26,
      };
      v.focusLandmark = {
        landmark: focusLm,
        originX: building.approachX,
        originZ: building.approachZ,
        yearBuilt: building.yearBuilt,
      };
      v.nearestLandmark = focusLm;
      setTelemetry({
        ...v,
        wheels: [...v.wheels] as VehicleState['wheels'],
      });
      setPhotoMode(false);
      setActiveSheet('none');
      focusGameCanvas();
    },
    [focusGameCanvas]
  );

  const handleDriveTo = useCallback(
    (to: { x: number; z: number; yaw: number }) => {
      returnToStartShieldRef.current = false;
      setHasStartedOnce(true);
      const groundH = getRenderedGroundHeight(to.x, to.z);
      const v = vehicleStateRef.current;
      v.x = to.x;
      v.z = to.z;
      v.y = groundH;
      v.vx = 0;
      v.vy = 0;
      v.vz = 0;
      v.yaw = to.yaw;
      v.yawRate = 0;
      v.pitch = 0;
      v.roll = 0;
      v.gear = 'N';
      v.focusLandmark = null;
      setPhotoMode(false);
      setActiveSheet('none');
      focusGameCanvas();
    },
    [focusGameCanvas]
  );

  const applySeasonWeatherForDateTime = useCallback((dayOfYear: number, timeHour: number, forcePick: boolean) => {
    const env = envRef.current;
    const info = getSeasonClimateInfo(dayOfYear);
    env.dayOfYear = dayOfYear;
    env.seasonName = info.seasonName;
    env.dateLabel = info.dateLabel;
    env.sunriseHour = info.sunriseHour;
    env.sunsetHour = info.sunsetHour;
    env.timeHour = timeHour;

    if (env.autoWeather || forcePick) {
      env.weather = pickLikelyWeather(dayOfYear, timeHour, 0);
    }
    env.temperatureC = computeAmbientTempC(dayOfYear, timeHour, env.weather);
    setEnvState({ ...env });
  }, []);

  const handleWeatherChange = useCallback((weather: WeatherType) => {
    audioRef.current.init();
    envManualRevisionRef.current += 1;
    envRef.current.weather = weather;
    envRef.current.autoWeather = false;
    envRef.current.temperatureC = computeAmbientTempC(
      envRef.current.dayOfYear,
      envRef.current.timeHour,
      weather
    );
    setEnvState({ ...envRef.current });
  }, []);

  const handleAutoWeatherToggle = useCallback(() => {
    audioRef.current.init();
    envManualRevisionRef.current += 1;
    const env = envRef.current;
    env.autoWeather = !env.autoWeather;
    if (env.autoWeather) {
      env.weather = pickLikelyWeather(env.dayOfYear, env.timeHour, 0);
      env.temperatureC = computeAmbientTempC(env.dayOfYear, env.timeHour, env.weather);
    }
    setEnvState({ ...env });
  }, []);

  const handleDayOfYearChange = useCallback(
    (dayOfYear: number) => {
      audioRef.current.init();
      envManualRevisionRef.current += 1;
      applySeasonWeatherForDateTime(dayOfYear, envRef.current.timeHour, envRef.current.autoWeather);
    },
    [applySeasonWeatherForDateTime]
  );

  const handleTimeHourChange = useCallback(
    (hour: number) => {
      audioRef.current.init();
      envManualRevisionRef.current += 1;
      const env = envRef.current;
      env.timePreset = 'day';
      if (hour >= env.sunsetHour - 0.8 && hour <= env.sunsetHour + 0.8) env.timePreset = 'dusk';
      else if (hour > env.sunsetHour + 0.8 || hour < env.sunriseHour - 0.5) env.timePreset = 'night';

      applySeasonWeatherForDateTime(env.dayOfYear, hour, env.autoWeather);
      headlightsManualRef.current = null;
    },
    [applySeasonWeatherForDateTime]
  );

  const handleTimePresetChange = useCallback(
    (preset: TimeOfDayPreset) => {
      audioRef.current.init();
      envManualRevisionRef.current += 1;
      const env = envRef.current;
      env.timePreset = preset;
      let targetHour = env.timeHour;
      if (preset === 'day') targetHour = 13.5;
      else if (preset === 'dusk') targetHour = Math.round((env.sunsetHour - 0.15) * 4) / 4;
      else if (preset === 'night') targetHour = 22.5;

      applySeasonWeatherForDateTime(env.dayOfYear, targetHour, env.autoWeather);
      headlightsManualRef.current = null;
      const isDark = targetHour >= env.sunsetHour - 0.2 || targetHour <= env.sunriseHour;
      setHeadlightsOn(isDark || env.weather === 'rainy' || env.weather === 'snowy');
    },
    [applySeasonWeatherForDateTime]
  );

  const handleCrankEngine = useCallback(() => {
    audioRef.current.init();
    triggerHandCrank(vehicleStateRef.current, controlModeRef.current, controlsRef.current.sparkAdvance);
  }, []);

  const handleToggleIgnition = useCallback(() => {
    audioRef.current.init();
    toggleIgnition(vehicleStateRef.current, controlModeRef.current, controlsRef.current.sparkAdvance);
    setTelemetry({
      ...vehicleStateRef.current,
      wheels: [...vehicleStateRef.current.wheels] as VehicleState['wheels'],
    });
  }, []);

  const handleHorn = useCallback(() => {
    hornTriggerRef.current += 1;
    audioRef.current.playHorn();
  }, []);

  const handlePassengerAction = useCallback(() => {
    audioRef.current.init();
    passengerActionTriggerRef.current += 1;
  }, []);

  const handleToggleMute = useCallback(() => {
    audioRef.current.init();
    setMuted((prev) => {
      const next = !prev;
      audioRef.current.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleHeadlights = useCallback(() => {
    setHeadlightsOn((prev) => {
      const next = !prev;
      headlightsManualRef.current = next;
      return next;
    });
  }, []);

  const handleToggleWiper = useCallback(() => {
    setWiperOn((prev) => {
      const next = !prev;
      wiperOnRef.current = next;
      return next;
    });
  }, []);

  const handleQualityChange = useCallback(() => {
    setQualityMode((prev) => (prev === 'fun' ? 'realistic' : 'fun'));
  }, []);

  const handleToggleHUD = useCallback(() => {
    setShowHUD((prev) => !prev);
  }, []);

  const handleToggleControlsOverlay = useCallback(() => {
    if (autoFadeTimerRef.current !== null) {
      window.clearTimeout(autoFadeTimerRef.current);
      autoFadeTimerRef.current = null;
    }
    autoFadeStartedRef.current = false;
    setControlsOverlayFading(false);
    const currentVisible =
      controlsOverlayPrefRef.current === 'on'
        ? true
        : controlsOverlayPrefRef.current === 'off'
          ? false
          : controlsOverlayAutoActiveRef.current;
    const nextPref: 'on' | 'off' = currentVisible ? 'off' : 'on';
    controlsOverlayPrefRef.current = nextPref;
    setControlsOverlayPref(nextPref);
    try {
      window.localStorage.setItem(CONTROLS_OVERLAY_PREF_KEY, nextPref);
      if (nextPref === 'off') {
        window.localStorage.setItem(CONTROLS_OVERLAY_SEEN_KEY, '1');
        setControlsOverlayAutoActive(false);
      }
    } catch {
      // ignore storage failures
    }
  }, []);

  const handleStartOrAdvanceErrand = useCallback((targetIndex?: number) => {
    if (trialModeRef.current === 'race') return;
    audioRef.current.init();
    setErrandState((prev) => startOrAdvanceErrandState(prev, targetIndex));
  }, []);

  const handleCancelErrand = useCallback(() => {
    setErrandState((prev) => cancelErrandState(prev));
  }, []);

  const handleCameraChange = useCallback(
    (mode: CameraMode) => {
      userPickedCameraRef.current = true;
      cameraModeRef.current = mode;
      setCameraMode(mode);
      if (mode !== 'orbit') {
        setPhotoMode(false);
      } else {
        setMouseLookLockedSynced(false);
      }
      if (!gamePausedRef.current) {
        focusGameCanvas();
        if (mode !== 'orbit') engageMouseLookIfPreferredRef.current();
      }
    },
    [focusGameCanvas, setMouseLookLockedSynced]
  );

  const handleRecordCameraChange = useCallback((mode: CameraMode) => {
    recordCameraModeRef.current = mode;
    setRecordCameraMode(mode);
  }, []);

  const handleToggleRecording = useCallback(() => {
    audioRef.current.init();
    if (recordingStatus.isRecording) {
      recorderControlRef.current?.stop();
    } else {
      recorderControlRef.current?.start();
    }
  }, [recordingStatus.isRecording]);

  const handleCaptureSnapshot = useCallback(() => {
    audioRef.current.init();
    recorderControlRef.current?.captureSnapshot();
  }, []);

  const handleRestartRaceGrid = useCallback(() => {
    audioRef.current.init();
    returnToStartShieldRef.current = false;
    arthurTourCancelTriggerRef.current += 1;
    trialModeRef.current = 'race';
    setTrialMode('race');
    setErrandState((prev) => (prev.phase === 'idle' ? prev : { ...prev, phase: 'idle', statusMessage: null }));
    raceGridTriggerRef.current += 1;
    if (!userPickedCameraRef.current || cameraModeRef.current === 'orbit') {
      cameraModeRef.current = 'chase';
      setCameraMode('chase');
    }
    setPhotoMode(false);
    setHasStartedOnce(true);
    setActiveSheet('none');
    focusGameCanvas();
  }, [focusGameCanvas]);

  const handleLaunchPreRaceOption = useCallback(
    (withArthurTour: boolean) => {
      audioRef.current.init();
      returnToStartShieldRef.current = false;
      trialModeRef.current = 'pre-race';
      setTrialMode('pre-race');
      if (withArthurTour) {
        setVehicle('model-t'); // the lesson ends on the road, still in the Ford
        cameraModeRef.current = 'cockpit';
        setCameraMode('cockpit');
        arthurTourTriggerRef.current += 1;
      } else {
        arthurTourCancelTriggerRef.current += 1;
        if (!userPickedCameraRef.current || cameraModeRef.current === 'orbit') {
          cameraModeRef.current = 'chase';
          setCameraMode('chase');
        }
      }
      setPhotoMode(false);
      setHasStartedOnce(true);
      setStartShieldOpen(false);
      setActiveSheet('none');
      focusGameCanvas();
      // The launch click is the user gesture pointer lock needs, so engage mouse look now.
      startShieldOpenRef.current = false;
      activeSheetRef.current = 'none';
      gamePausedRef.current = Boolean(raceFinishModalOpenRef.current || helpOpenRef.current);
      engageMouseLookIfPreferredRef.current();
    },
    [focusGameCanvas]
  );

  const handleTrialModeChange = useCallback(
    (mode: TrialMode) => {
      audioRef.current.init();
      returnToStartShieldRef.current = false;
      if (mode === 'race') {
        arthurTourCancelTriggerRef.current += 1;
        trialModeRef.current = 'race';
        setTrialMode('race');
        setErrandState((prev) => (prev.phase === 'idle' ? prev : { ...prev, phase: 'idle', statusMessage: null }));
        raceGridTriggerRef.current += 1;
        if (!userPickedCameraRef.current || cameraModeRef.current === 'orbit') {
          cameraModeRef.current = 'chase';
          setCameraMode('chase');
        }
        setPhotoMode(false);
        setHasStartedOnce(true);
        setActiveSheet('none');
        focusGameCanvas();
      } else {
        handleLaunchPreRaceOption(false);
      }
    },
    [focusGameCanvas, handleLaunchPreRaceOption]
  );

  const handleStartFromShield = useCallback(
    (mode?: TrialMode, options?: { startArthurTour?: boolean }) => {
      audioRef.current.init();
      returnToStartShieldRef.current = false;
      if (mode === 'race') {
        arthurTourCancelTriggerRef.current += 1;
        trialModeRef.current = 'race';
        setTrialMode('race');
        setErrandState((prev) => (prev.phase === 'idle' ? prev : { ...prev, phase: 'idle', statusMessage: null }));
        raceGridTriggerRef.current += 1;
        if (!userPickedCameraRef.current || cameraModeRef.current === 'orbit') {
          cameraModeRef.current = 'chase';
          setCameraMode('chase');
        }
      } else if (mode === 'pre-race') {
        trialModeRef.current = 'pre-race';
        setTrialMode('pre-race');
        if (options?.startArthurTour) {
          setVehicle('model-t');
          cameraModeRef.current = 'cockpit';
          setCameraMode('cockpit');
          arthurTourTriggerRef.current += 1;
        } else {
          arthurTourCancelTriggerRef.current += 1;
          if (!userPickedCameraRef.current || cameraModeRef.current === 'orbit') {
            cameraModeRef.current = 'chase';
            setCameraMode('chase');
          }
        }
      } else if (!userPickedCameraRef.current || cameraModeRef.current === 'orbit') {
        cameraModeRef.current = 'chase';
        setCameraMode('chase');
      }
      setPhotoMode(false);
      setHasStartedOnce(true);
      setStartShieldOpen(false);
      setActiveSheet('none');
      focusGameCanvas();
      // The launch click is the user gesture pointer lock needs, so engage mouse look now.
      startShieldOpenRef.current = false;
      activeSheetRef.current = 'none';
      gamePausedRef.current = Boolean(raceFinishModalOpenRef.current || helpOpenRef.current);
      engageMouseLookIfPreferredRef.current();
    },
    [focusGameCanvas]
  );

  const handleTouchChange = useCallback(
    (key: keyof TouchDrivingState, active: boolean) => {
      audioRef.current.init();
      if (key === 'steerAnalog') {
        touchInputRef.current.steerAnalog = active ? 1 : 0;
      } else {
        touchInputRef.current[key] = active;
      }
      syncKeysToControls();
    },
    [syncKeysToControls]
  );

  const handleTouchSteerAnalog = useCallback(
    (value: number) => {
      audioRef.current.init();
      touchInputRef.current.steerAnalog = Math.max(-1, Math.min(1, value));
      syncKeysToControls();
    },
    [syncKeysToControls]
  );

  const handleTouchSteerModeChange = useCallback((mode: TouchSteerMode) => {
    setTouchSteerMode(mode);
    touchInputRef.current.steerAnalog = 0;
    touchInputRef.current.steerLeft = false;
    touchInputRef.current.steerRight = false;
    syncKeysToControls();
    try {
      window.localStorage.setItem(TOUCH_STEER_MODE_KEY, mode);
    } catch {
      // ignore storage issues
    }
  }, [syncKeysToControls]);

  const handleHandbrakeCycle = useCallback(() => {
    audioRef.current.init();
    const cur = controlsRef.current.handbrakePos;
    controlsRef.current.handbrakePos = cur > 0.7 ? 0.5 : cur < 0.25 ? 1.0 : 0.0;
  }, []);

  const handleOpenTitle = useCallback(() => {
    returnToStartShieldRef.current = false;
    releaseAllHeldInputs();
    setMouseLookLockedSynced(false);
    setActiveSheet('none');
    setStartShieldOpen(true);
  }, [releaseAllHeldInputs, setMouseLookLockedSynced]);

  const handleControlModeChange = useCallback((mode: ControlMode) => {
    const v = vehicleStateRef.current;
    const isParked = controlsRef.current.handbrakePos > 0.7 || v.speedMps < 0.25;
    if (!isParked) return;
    controlModeRef.current = mode;
    setControlMode(mode);
    controlsRef.current.lowPedal = false;
    controlsRef.current.reversePedal = false;
    controlsRef.current.brakePedal = false;
    controlsRef.current.handbrakePos = 0.5;
  }, []);

  const handleSteerSensitivityChange = useCallback(
    (val: number) => {
      const clamped = Math.max(0.7, Math.min(1.35, val));
      steerSensitivityRef.current = clamped;
      setSteerSensitivity(clamped);
      syncKeysToControls();
    },
    [syncKeysToControls]
  );

  const handleEnterPhotoMode = useCallback(() => {
    returnToStartShieldRef.current = false;
    cameraModeRef.current = 'orbit';
    setCameraMode('orbit');
    setPhotoMode(true);
    setActiveSheet('none');
    focusGameCanvas();
  }, [focusGameCanvas]);

  const handleTelemetryTick = useCallback((snapshot: VehicleState, envSnap: EnvironmentState) => {
    setTelemetry(snapshot);
    setEnvState(envSnap);
    if (headlightsManualRef.current === null) {
      const autoOn =
        envSnap.timeHour >= envSnap.sunsetHour - 0.2 ||
        envSnap.timeHour <= envSnap.sunriseHour ||
        envSnap.weather === 'rainy' ||
        envSnap.weather === 'snowy';
      setHeadlightsOn(autoOn);
    }
  }, []);

  const handleSyncFromGameState = useCallback(
    (gs: GameState) => {
      clearHoldResetTimer();
      pressedKeysRef.current.clear();
      clearTouchInputs();

      startShieldOpenRef.current = gs.mode.startShieldOpen;
      setStartShieldOpen(gs.mode.startShieldOpen);
      setHasStartedOnce(gs.mode.hasStartedOnce);
      trialModeRef.current = gs.mode.trialMode;
      setTrialMode(gs.mode.trialMode);

      userPickedCameraRef.current = gs.view.cameraMode !== 'orbit';
      cameraModeRef.current = gs.view.cameraMode;
      setCameraMode(gs.view.cameraMode);
      recordCameraModeRef.current = gs.view.recordCameraMode;
      setRecordCameraMode(gs.view.recordCameraMode);
      controlModeRef.current = gs.view.controlMode;
      setControlMode(gs.view.controlMode);
      setQualityMode(gs.view.qualityMode);
      setShowHUD(gs.view.showHUD);
      setPhotoMode(gs.view.photoMode);
      wiperOnRef.current = gs.view.wiperOn;
      setWiperOn(gs.view.wiperOn);
      steerSensitivityRef.current = gs.view.steerSensitivity;
      setSteerSensitivity(gs.view.steerSensitivity);
      headLookInputRef.current.gyroEnabled = gs.view.headLook.gyroEnabled;
      headLookInputRef.current.lookBackHeld = false;
      headLookInputRef.current.mouseLookLocked = false;
      setGyroLookEnabled(gs.view.headLook.gyroEnabled);
      setMouseLookLocked(false);

      activeSheetRef.current = 'none';
      setActiveSheet('none');
      raceFinishModalOpenRef.current = false;
      setRaceFinishModalOpen(false);
      setErrandState({ ...gs.people.errands });
      setEnvState({ ...envRef.current });
      setTelemetry({
        ...vehicleStateRef.current,
        wheels: [...vehicleStateRef.current.wheels] as VehicleState['wheels'],
      });
      headlightsManualRef.current = gs.light.carLampsLit;
      if (gs.light.carLampsLit !== null) {
        setHeadlightsOn(gs.light.carLampsLit);
      } else {
        const autoOn =
          envRef.current.timeHour >= envRef.current.sunsetHour - 0.2 ||
          envRef.current.timeHour <= envRef.current.sunriseHour ||
          envRef.current.weather === 'rainy' ||
          envRef.current.weather === 'snowy';
        setHeadlightsOn(autoOn);
      }
      setHeldResetNonce((n) => n + 1);
    },
    [clearHoldResetTimer, clearTouchInputs]
  );

  useEffect(() => {
    if (!isQaModeEnabled()) return;
    const scenarioParam = new URLSearchParams(window.location.search).get('scenario');
    if (!scenarioParam) return;
    let cancelled = false;
    let tries = 0;
    const attempt = () => {
      if (cancelled) return;
      const qa = (
        window as unknown as {
          __oamaruQa?: { loadScenario?: (idOrState: unknown) => Promise<unknown> };
        }
      ).__oamaruQa;
      if (qa && typeof qa.loadScenario === 'function') {
        void qa.loadScenario(scenarioParam);
        return;
      }
      if (tries < 60) {
        tries += 1;
        window.setTimeout(attempt, 50);
      }
    };
    window.requestAnimationFrame(attempt);
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleGyroLook = useCallback(async () => {
    const next = !headLookInputRef.current.gyroEnabled;
    if (next && typeof window !== 'undefined') {
      const DOE = window.DeviceOrientationEvent as
        | { requestPermission?: () => Promise<'granted' | 'denied'> }
        | undefined;
      if (DOE && typeof DOE.requestPermission === 'function') {
        try {
          const res = await DOE.requestPermission();
          if (res !== 'granted') return;
        } catch {
          return;
        }
      }
    }
    headLookInputRef.current.gyroEnabled = next;
    setGyroLookEnabled(next);
  }, []);

  /** Camera tab toggle: sets the saved preference (G only engages or frees the mouse for this stint). */
  const handleToggleMouseLook = useCallback(() => {
    const next = !mouseLookPrefRef.current;
    mouseLookPrefRef.current = next;
    setMouseLookPref(next);
    try {
      window.localStorage.setItem(MOUSE_LOOK_PREF_KEY, next ? 'on' : 'off');
    } catch {
      // ignore storage access issues
    }
    if (next && cameraModeRef.current === 'orbit') {
      userPickedCameraRef.current = true;
      cameraModeRef.current = 'chase';
      setCameraMode('chase');
      setPhotoMode(false);
    }
    setMouseLookLockedSynced(next);
  }, [setMouseLookLockedSynced]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Never intercept browser shortcuts (Ctrl/Meta) or Tab focus traversal
      if (e.ctrlKey || e.metaKey || e.code === 'Tab') return;

      const isTextEntryTarget =
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLInputElement &&
          !['range', 'button', 'checkbox', 'radio'].includes(e.target.type));

      if (e.code === 'F1') {
        e.preventDefault();
        if (!e.repeat && !helpOpenRef.current) {
          openHelpOverlay('getting-started');
        }
        return;
      }

      if (e.code === 'Escape') {
        if (helpOpenRef.current) {
          if (!e.repeat) {
            e.preventDefault();
            closeHelpOverlay();
          }
          return;
        }
        if (startShieldOpenRef.current || raceFinishModalOpenRef.current) return;
        if (!e.repeat) {
          const unlockedJustNow = performance.now() - justUnlockedMouseLookAtRef.current < 220;
          if ((headLookInputRef.current.mouseLookLocked || unlockedJustNow) && activeSheetRef.current === 'none') {
            e.preventDefault();
            setMouseLookLockedSynced(false);
            focusGameCanvas();
            return;
          }
          e.preventDefault();
          if (activeSheetRef.current === 'none') {
            openPauseSheet('journal');
          } else {
            resumeFromPause();
          }
        }
        return;
      }

      if (e.code === 'F2') {
        if (startShieldOpenRef.current || raceFinishModalOpenRef.current || helpOpenRef.current) return;
        if (isTextEntryTarget) return;
        e.preventDefault();
        if (!e.repeat) handleCaptureSnapshot();
        return;
      }

      if (gamePausedRef.current) return;
      if (isTextEntryTarget) return;

      setLastInputDevice('keyboard');
      audioRef.current.init();

      if (e.code === 'Space') {
        e.preventDefault();
        if (controlModeRef.current === 'authentic' && !e.repeat) {
          const cur = controlsRef.current.handbrakePos;
          controlsRef.current.handbrakePos = cur > 0.7 ? 0.5 : cur < 0.25 ? 1.0 : 0.0;
        }
      }

      if (!e.repeat) {
        if (e.code === 'KeyH') {
          hornTriggerRef.current += 1;
          audioRef.current.playHorn();
        } else if (e.code === 'KeyP') {
          handlePassengerAction();
        } else if (e.code === 'KeyI') {
          handleToggleIgnition();
        } else if (e.code === 'KeyR') {
          holdRHeldRef.current = true;
          holdRSessionNonceRef.current += 1;
          setHoldRProgress(0.02);
        } else if (e.code === 'KeyC') {
          triggerHandCrank(vehicleStateRef.current, controlModeRef.current, controlsRef.current.sparkAdvance);
        } else if (e.code === 'KeyL') {
          handleToggleHeadlights();
          // KeyV (windscreen wiper) was removed with the wiper itself: not 1914 equipment (C-131 G6). The saved
          // view.wiperOn flag stays readable so old saves still load.
        } else if (e.code === 'KeyU') {
          handleToggleHUD();
        } else if (e.code === 'KeyK') {
          handleToggleControlsOverlay();
        } else if (e.code === 'KeyM') {
          if (activeSheetRef.current === 'journal') {
            resumeFromPause();
          } else {
            openPauseSheet('journal');
          }
        } else if (e.code === 'KeyG') {
          if (cameraModeRef.current !== 'orbit') {
            setMouseLookLockedSynced(!headLookInputRef.current.mouseLookLocked);
          }
        } else if (e.code === 'KeyZ') {
          headLookInputRef.current.recentreNonce += 1;
        } else if (e.code === 'Digit1') {
          handleCameraChange('cockpit');
        } else if (e.code === 'Digit2') {
          handleCameraChange('chase');
        } else if (e.code === 'Digit3') {
          handleCameraChange('bonnet');
        } else if (e.code === 'Digit4') {
          handleCameraChange('orbit');
        }
      }

      if (e.code === 'KeyB') {
        headLookInputRef.current.lookBackHeld = true;
      }

      if (e.code === 'KeyQ') {
        controlsRef.current.sparkAdvance = Math.max(0, controlsRef.current.sparkAdvance - 0.08);
      } else if (e.code === 'KeyE') {
        controlsRef.current.sparkAdvance = Math.min(1, controlsRef.current.sparkAdvance + 0.08);
      } else if (controlModeRef.current === 'authentic') {
        if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          controlsRef.current.handThrottle = Math.min(1, controlsRef.current.handThrottle + 0.06);
        } else if (e.code === 'ArrowDown') {
          controlsRef.current.handThrottle = Math.max(0, controlsRef.current.handThrottle - 0.06);
        }
      }

      if (e.shiftKey && !pressedKeysRef.current.has('ShiftLeft') && !pressedKeysRef.current.has('ShiftRight')) {
        pressedKeysRef.current.add('ShiftLeft');
      }
      pressedKeysRef.current.add(e.code);
      syncKeysToControls();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyR') {
        clearHoldResetTimer();
      }
      if (e.code === 'KeyB') {
        headLookInputRef.current.lookBackHeld = false;
      }
      pressedKeysRef.current.delete(e.code);
      if (!e.shiftKey) {
        pressedKeysRef.current.delete('ShiftLeft');
        pressedKeysRef.current.delete('ShiftRight');
      }
      syncKeysToControls();
    };

    const onBlur = () => {
      releaseAllHeldInputs();
      setMouseLookLockedSynced(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      clearHoldResetTimer();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      audioRef.current.dispose();
    };
  }, [
    clearHoldResetTimer,
    closeHelpOverlay,
    focusGameCanvas,
    handleCameraChange,
    handleCaptureSnapshot,
    handlePassengerAction,
    handleResetVehicle,
    handleToggleControlsOverlay,
    handleToggleHUD,
    handleToggleHeadlights,
    handleToggleIgnition,
    handleToggleWiper,
    openHelpOverlay,
    openPauseSheet,
    releaseAllHeldInputs,
    resumeFromPause,
    setMouseLookLockedSynced,
    syncKeysToControls,
  ]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setLastInputDevice('touch');
      }
    };
    const onGamepadConnected = () => {
      setLastInputDevice('gamepad');
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('gamepadconnected', onGamepadConnected);
    const gamepadPoll = window.setInterval(() => {
      if (gamePausedRef.current || startShieldOpenRef.current) return;
      if (typeof navigator.getGamepads !== 'function') return;
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (!gp || !gp.connected) continue;
        const buttonActive = gp.buttons.some((b) => b.pressed || b.value > 0.25);
        const axisActive = gp.axes.some((a) => Math.abs(a) > 0.35);
        if (buttonActive || axisActive) {
          setLastInputDevice('gamepad');
          break;
        }
      }
    }, 120);

    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('gamepadconnected', onGamepadConnected);
      window.clearInterval(gamepadPoll);
    };
  }, []);

  useEffect(() => {
    if (
      controlsOverlayPref !== 'auto' ||
      !controlsOverlayAutoActive ||
      startShieldOpen ||
      gamePaused
    ) {
      return;
    }
    let lastMs = performance.now();
    const fadeCheckId = window.setInterval(() => {
      if (autoFadeStartedRef.current) return;
      const nowMs = performance.now();
      const dtMs = Math.min(250, Math.max(0, nowMs - lastMs));
      lastMs = nowMs;
      const ctrl = controlsRef.current;
      const v = vehicleStateRef.current;
      const isActivelyDriving =
        v.speedMph >= 0.8 ||
        ctrl.throttleInput > 0.1 ||
        ctrl.lowPedal ||
        ctrl.reversePedal ||
        ctrl.reverseInput;
      if (!isActivelyDriving) return;
      firstDriveElapsedMsRef.current += dtMs;
      if (firstDriveElapsedMsRef.current >= 7500) {
        autoFadeStartedRef.current = true;
        setControlsOverlayFading(true);
        try {
          window.localStorage.setItem(CONTROLS_OVERLAY_SEEN_KEY, '1');
        } catch {
          // ignore storage failures
        }
        autoFadeTimerRef.current = window.setTimeout(() => {
          controlsOverlayAutoActiveRef.current = false;
          setControlsOverlayAutoActive(false);
          setControlsOverlayFading(false);
          autoFadeTimerRef.current = null;
        }, 600);
      }
    }, 125);
    return () => window.clearInterval(fadeCheckId);
  }, [controlsOverlayPref, controlsOverlayAutoActive, startShieldOpen, gamePaused]);

  useEffect(() => {
    return () => {
      if (autoFadeTimerRef.current !== null) {
        window.clearTimeout(autoFadeTimerRef.current);
      }
    };
  }, []);

  const isOrbitPhotoRecording = recordingStatus.isRecording && recordCameraMode === 'orbit';
  const hideChromeForPhoto = photoMode || isOrbitPhotoRecording;
  const controlsOverlayShowing =
    !startShieldOpen && !gamePaused && showHUD && !hideChromeForPhoto && controlsOverlayEnabled;
  const effectiveMinimapData: MinimapSharedData = minimapData ?? {
    telemetry,
    trialMode,
    hasStartedOnce,
  };

  return (
    <main className="relative flex flex-col h-[100dvh] w-screen overflow-hidden bg-[#141311]">
      <div className="relative flex-1 min-h-0 w-full">
        <OamaruViewport
          vehicleStateRef={vehicleStateRef}
          controlsRef={controlsRef}
          envRef={envRef}
          cameraModeRef={cameraModeRef}
          recordCameraModeRef={recordCameraModeRef}
          controlModeRef={controlModeRef}
          trialMode={trialMode}
          trialModeRef={trialModeRef}
          headlightsManualRef={headlightsManualRef}
          wiperOnRef={wiperOnRef}
          audioRef={audioRef}
          hornTriggerRef={hornTriggerRef}
          passengerActionTriggerRef={passengerActionTriggerRef}
          resetTriggerRef={resetTriggerRef}
          raceGridTriggerRef={raceGridTriggerRef}
          arthurTourTriggerRef={arthurTourTriggerRef}
          arthurTourCancelTriggerRef={arthurTourCancelTriggerRef}
          headLookInputRef={headLookInputRef}
          onMouseLookLockChange={setMouseLookLockedSynced}
          onRestartRaceGrid={handleRestartRaceGrid}
          onReturnToMainMenu={handleOpenTitle}
          recorderControlRef={recorderControlRef}
          gameStateHandleRef={gameStateHandleRef}
          onSyncFromGameState={handleSyncFromGameState}
          envManualRevisionRef={envManualRevisionRef}
          onQaScenarioChange={isQaModeEnabled() ? setQaScenarioId : undefined}
          steerSensitivity={steerSensitivity}
          startShieldOpen={startShieldOpen}
          hasStartedOnce={hasStartedOnce}
          gamePaused={gamePaused}
          gamePausedRef={gamePausedRef}
          photoMode={photoMode}
          onExitPhotoMode={() => {
            setPhotoMode(false);
            focusGameCanvas();
          }}
          onCaptureSnapshot={handleCaptureSnapshot}
          holdRProgress={holdRProgress}
          holdRHeldRef={holdRHeldRef}
          holdRSessionNonceRef={holdRSessionNonceRef}
          onHoldRProgressChange={setHoldRProgress}
          onHoldRTriggerReset={handleResetVehicle}
          onOpenMapSheet={() => openPauseSheet('journal')}
          onMinimapDataChange={setMinimapData}
          onRaceFinishModalOpenChange={setRaceFinishModalOpen}
          driver={driver}
          dogInFront={dogInFront}
          vehicle={vehicle}
          passengerHud={passengerHud}
          onPassengerHudChange={setPassengerHud}
          onPassengerAction={handlePassengerAction}
          onRecordingStateChange={setRecordingStatus}
          errandState={errandState}
          errandStateRef={errandStateRef}
          onErrandUpdate={setErrandState}
          onTelemetryTick={handleTelemetryTick}
          qualityMode={qualityMode}
          showHUD={showHUD}
          touchControlsEnabled={touchControlsEnabled}
          isPortrait={isPortrait}
          controlsHintVisible={controlsOverlayShowing}
          onAchievementsChange={setUnlockedAchievements}
          onArthurTourActiveChange={setArthurTourActive}
        />

        {/* Layer 3/HUD Optional Controls Overlay (left: driving, right: camera/view; clear of top-centre 40% & touch dash) */}
        <ControlsHintOverlay
          visible={controlsOverlayShowing}
          fadingOut={controlsOverlayFading}
          inputDevice={lastInputDevice}
          controlMode={controlMode}
          touchControlsEnabled={touchControlsEnabled}
          isPortrait={isPortrait}
          gyroLookEnabled={gyroLookEnabled}
          touchSteerMode={touchSteerMode}
        />
      </div>

      {isQaModeEnabled() && qaScenarioId && (
        <div
          data-testid="qa-scenario-tag"
          className="pointer-events-none fixed top-[calc(max(12px,env(safe-area-inset-top))+50px)] left-[max(12px,env(safe-area-inset-left))] sm:top-[calc(max(16px,env(safe-area-inset-top))+50px)] sm:left-[max(16px,env(safe-area-inset-left))] z-[37] max-w-[144px] sm:max-w-[260px] truncate rounded-md border border-[#D4A656]/50 bg-[#161411]/90 px-2.5 py-0.5 font-mono-tabular text-[11px] font-medium tracking-wide text-[#E8C073] shadow-sm"
        >
          QA scenario: {qaScenarioId}
        </div>
      )}

      {/* Layer 4 Trigger: Fixed >=44px Pause button clear of minimap and touch buttons */}
      <PauseButton
        visible={!startShieldOpen && !raceFinishModalOpen}
        isPaused={activeSheet !== 'none'}
        onClick={() => {
          if (activeSheetRef.current === 'none') {
            openPauseSheet('journal');
          } else {
            resumeFromPause();
          }
        }}
      />

      {/* Layer 1: Compact Instrument Pill (always visible while driving, even in Minimal HUD mode) */}
      <InstrumentPill
        visible={!startShieldOpen && !gamePaused && !hideChromeForPhoto}
        telemetry={telemetry}
        controlMode={controlMode}
        trialMode={trialMode}
        touchControlsEnabled={touchControlsEnabled}
        isPortrait={isPortrait}
      />

      {/* Layer 2 (Desktop): Live Hands Strip (Horn, Ignition, Crank, 3-Pedal levers & pedals) */}
      <LiveHandsStrip
        visible={!startShieldOpen && !gamePaused && !touchControlsEnabled && showHUD && !hideChromeForPhoto}
        telemetry={telemetry}
        controlMode={controlMode}
        onHorn={handleHorn}
        onToggleIgnition={handleToggleIgnition}
        onCrankEngine={handleCrankEngine}
        onHandThrottleChange={(v) => {
          audioRef.current.init();
          controlsRef.current.handThrottle = v;
        }}
        onSparkAdvanceChange={(v) => {
          audioRef.current.init();
          controlsRef.current.sparkAdvance = v;
        }}
        onHandbrakeLeverChange={(pos) => {
          audioRef.current.init();
          controlsRef.current.handbrakePos = pos;
        }}
        onPedalPress={(pedal, pressed) => {
          audioRef.current.init();
          if (pedal === 'low') controlsRef.current.lowPedal = pressed;
          else if (pedal === 'reverse') controlsRef.current.reversePedal = pressed;
          else controlsRef.current.brakePedal = pressed;
        }}
      />

      {/* Layer 2 (Touch): Reserved portrait dash band or landscape corner anchors */}
      <MobileTouchControls
        visible={!startShieldOpen && !gamePaused && touchControlsEnabled && !hideChromeForPhoto}
        layoutMode={isPortrait ? 'portrait-dash' : 'landscape-corners'}
        releaseNonce={heldResetNonce}
        telemetry={telemetry}
        controlMode={controlMode}
        steerMode={touchSteerMode}
        passengerHud={passengerHud}
        onTouchChange={handleTouchChange}
        onSteerAnalogChange={handleTouchSteerAnalog}
        onHorn={handleHorn}
        onPassengerAction={handlePassengerAction}
        onToggleIgnition={handleToggleIgnition}
        onCrankEngine={handleCrankEngine}
        onHandbrakeCycle={handleHandbrakeCycle}
        onHandThrottleStep={(delta) => {
          audioRef.current.init();
          controlsRef.current.handThrottle = Math.max(
            0,
            Math.min(1, controlsRef.current.handThrottle + delta)
          );
        }}
        onSparkAdvanceStep={(delta) => {
          audioRef.current.init();
          controlsRef.current.sparkAdvance = Math.max(
            0,
            Math.min(1, controlsRef.current.sparkAdvance + delta)
          );
        }}
      />

      {/* Layer 4: Pause & Workshop Sheet */}
      <WorkshopSheet
        open={activeSheet !== 'none' && !startShieldOpen && !raceFinishModalOpen}
        activeTab={activeSheet === 'none' ? 'journal' : activeSheet}
        onTabChange={(tab) => {
          activeSheetRef.current = tab;
          setActiveSheet(tab);
        }}
        onClose={resumeFromPause}
        telemetry={telemetry}
        env={envState}
        minimapData={effectiveMinimapData}
        trialMode={trialMode}
        onTrialModeChange={handleTrialModeChange}
        onRestartRaceGrid={handleRestartRaceGrid}
        onResetVehicle={handleResetVehicle}
        onOpenTitle={handleOpenTitle}
        arthurTourActive={arthurTourActive}
        controlMode={controlMode}
        onControlModeChange={handleControlModeChange}
        inputDevice={lastInputDevice}
        steerSensitivity={steerSensitivity}
        onSteerSensitivityChange={handleSteerSensitivityChange}
        touchControlsEnabled={touchControlsEnabled}
        onToggleTouchControls={() =>
          setTouchControlsEnabled((prev) => {
            const next = !prev;
            setLastInputDevice(next ? 'touch' : 'keyboard');
            return next;
          })
        }
        touchSteerMode={touchSteerMode}
        onTouchSteerModeChange={handleTouchSteerModeChange}
        cameraMode={cameraMode}
        recordCameraMode={recordCameraMode}
        recordingStatus={recordingStatus}
        onCameraChange={handleCameraChange}
        onEnterPhotoMode={handleEnterPhotoMode}
        onRecordCameraChange={handleRecordCameraChange}
        onCaptureSnapshot={handleCaptureSnapshot}
        onToggleRecording={handleToggleRecording}
        gyroLookEnabled={gyroLookEnabled}
        onToggleGyroLook={handleToggleGyroLook}
        mouseLookEnabled={mouseLookPref}
        onToggleMouseLook={handleToggleMouseLook}
        muted={muted}
        onToggleMute={handleToggleMute}
        qualityMode={qualityMode}
        onQualityChange={handleQualityChange}
        showHUD={showHUD}
        onToggleHUD={handleToggleHUD}
        controlsOverlayEnabled={controlsOverlayEnabled}
        onToggleControlsOverlay={handleToggleControlsOverlay}
        onWeatherChange={handleWeatherChange}
        onAutoWeatherToggle={handleAutoWeatherToggle}
        onDayOfYearChange={handleDayOfYearChange}
        onTimeHourChange={handleTimeHourChange}
        onTimePresetChange={handleTimePresetChange}
        errandState={errandState}
        errandCompletionCounts={errandCompletionCounts}
        onStartOrAdvanceErrand={handleStartOrAdvanceErrand}
        onCancelErrand={handleCancelErrand}
        passengerHud={passengerHud}
        onPassengerAction={handlePassengerAction}
        driver={driver}
        dogInFront={dogInFront}
        onDogInFrontChange={setDogInFront}
        onDriveTo={handleDriveTo}
        onJumpToBuilding={handleJumpToBuilding}
        unlockedAchievements={unlockedAchievements}
        onOpenHelp={openHelpOverlay}
      />

      {/* Start Card (3 direct choices + How to drive / Settings / Help buttons) */}
      <StartShieldModal
        open={startShieldOpen}
        helpOpen={helpOpen}
        hasStartedOnce={hasStartedOnce}
        trialMode={trialMode}
        driver={driver}
        onDriverChange={handleDriverChange}
        vehicle={vehicle}
        onVehicleChange={handleVehicleChange}
        onStart={handleStartFromShield}
        onOpenSettings={openSettingsFromStartShield}
        onOpenHelp={openHelpOverlay}
        inputDevice={lastInputDevice}
        controlMode={controlMode}
        touchControlsEnabled={touchControlsEnabled}
        touchSteerMode={touchSteerMode}
        gyroLookEnabled={gyroLookEnabled}
      />

      {/* In-Game Help Overlay (F1 or Help / '?' deep links) */}
      <HelpOverlay
        open={helpOpen}
        initialAnchor={helpAnchor}
        onClose={closeHelpOverlay}
        inputDevice={lastInputDevice}
        controlMode={controlMode}
        touchSteerMode={touchSteerMode}
        gyroLookEnabled={gyroLookEnabled}
      />
    </main>
  );
}
