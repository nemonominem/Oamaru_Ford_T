import { RACE_ENTRANTS } from '../sim/rivalVehicles';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ASSET_CREDITS } from '../sim/assetCredits';
import { createPortal } from 'react-dom';
import {
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  Camera,
  Check,
  Circle,
  Cloud,
  CloudRain,
  CloudSnow,
  Compass,
  ExternalLink,
  Flag,
  HelpCircle,
  Home,
  Info,
  Landmark as LandmarkIcon,
  Map as MapIcon,
  MapPin,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sliders,
  Square,
  Sun,
  Sunset,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { OAMARU_ACHIEVEMENTS, UnlockedAchievementsMap } from '../sim/achievements';
import {
  ActiveErrandState,
  OAMARU_ERRANDS,
  formatErrandBestTime,
  loadTrialRecords,
} from '../sim/errands';
import { OAMARU_HISTORICAL_BUILDINGS } from '../sim/historicalBuildings';
import { PASSENGERS, PassengerHudState } from '../sim/passengers';
import { briefOf } from '../help/whosWho';
import { COMPANY, DOG_IN_FRONT, companyRow, dogMayRideInFront, driverRow, partnerOf, type DriverId } from '../sim/roster';
import {
  CameraMode,
  ControlMode,
  EnvironmentState,
  HistoricalBuilding,
  TimeOfDayPreset,
  TrialMode,
  VehicleState,
  WeatherType,
} from '../sim/types';
import {
  CONTROL_SCHEME_META,
  InputDeviceKind,
  formatControlSchemeSummary,
} from '../sim/controlSchemes';
import { CircuitMapSvg, MinimapSharedData } from './MinimapOverlay';
import { FolderTabs, type FolderTabItem } from './FolderTabs';
import type { RecordingStatusState } from './OamaruViewport';
import { APP_VERSION, GITHUB_REPO_URL } from './StartShieldModal';
import { SettingHelpId, getSettingHelp } from '../help/settingsSchema';

interface AnchorRectSnapshot {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
}

interface ActiveSettingHint {
  id: SettingHelpId;
  anchorRect: AnchorRectSnapshot;
  source: 'hover' | 'focus' | 'touch';
}

interface SettingHintContextValue {
  activeHintId: SettingHelpId | null;
  showHint: (id: SettingHelpId, el: HTMLElement, source: 'hover' | 'focus' | 'touch') => void;
  hideHint: (id: SettingHelpId, source?: 'hover' | 'focus' | 'touch') => void;
  lastPointerDownAtRef: React.RefObject<number>;
  onOpenHelp?: (anchor?: string) => void;
}

const SettingHintContext = createContext<SettingHintContextValue | null>(null);

const SettingHelpLink: React.FC<{ id: SettingHelpId }> = ({ id }) => {
  const ctx = useContext(SettingHintContext);
  const entry = getSettingHelp(id);
  if (!ctx?.onOpenHelp) return null;
  return (
    <button
      type="button"
      data-testid={`setting-help-${entry.id}`}
      aria-label={`Help for ${entry.label}`}
      title={`Open Help: ${entry.label}`}
      onClick={(e) => {
        e.stopPropagation();
        ctx.onOpenHelp?.(entry.helpAnchor);
      }}
      className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#CFC5B4] hover:text-[#E8C073] cursor-pointer"
    >
      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-white/20 bg-white/8 text-xs font-bold text-[#E8C073]">
        ?
      </span>
    </button>
  );
};

const LONG_PRESS_MS = 450;

const SettingHintGroup: React.FC<{
  id: SettingHelpId;
  className?: string;
  role?: React.AriaRole;
  ariaLabel?: string;
  children: React.ReactNode;
}> = ({ id, className, role, ariaLabel, children }) => {
  const ctx = useContext(SettingHintContext);
  const entry = getSettingHelp(id);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const lastTouchAtRef = useRef(0);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearLongPressTimer, [clearLongPressTimer]);

  return (
    <div
      ref={groupRef}
      data-setting-control={id}
      data-help-anchor={entry.helpAnchor}
      title={entry.hint}
      role={role}
      aria-label={ariaLabel}
      className={className}
      onMouseEnter={(e) => {
        if (!ctx) return;
        if (Date.now() - lastTouchAtRef.current < 650) return;
        ctx.showHint(id, e.currentTarget, 'hover');
      }}
      onMouseLeave={() => {
        ctx?.hideHint(id, 'hover');
      }}
      onFocusCapture={(e) => {
        if (!ctx) return;
        const target = e.target as HTMLElement | null;
        let isFocusVisible = false;
        try {
          isFocusVisible = Boolean(target?.matches(':focus-visible'));
        } catch {
          isFocusVisible = false;
        }
        const pointerWasRecent = Date.now() - ctx.lastPointerDownAtRef.current <= 300;
        if (isFocusVisible || !pointerWasRecent) {
          ctx.showHint(id, e.currentTarget, 'focus');
        }
      }}
      onBlurCapture={(e) => {
        if (!ctx) return;
        const nextFocused = e.relatedTarget as Node | null;
        if (!nextFocused || !e.currentTarget.contains(nextFocused)) {
          ctx.hideHint(id, 'focus');
        }
      }}
      onTouchStart={(e) => {
        lastTouchAtRef.current = Date.now();
        longPressTriggeredRef.current = false;
        clearLongPressTimer();
        if (!ctx || e.touches.length !== 1) return;
        const touch = e.touches[0];
        touchStartRef.current = { x: touch.clientX, y: touch.clientY };
        const host = e.currentTarget;
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          longPressTriggeredRef.current = true;
          ctx.showHint(id, host, 'touch');
        }, LONG_PRESS_MS);
      }}
      onTouchMove={(e) => {
        if (!touchStartRef.current || e.touches.length !== 1) {
          clearLongPressTimer();
          return;
        }
        const touch = e.touches[0];
        if (
          Math.hypot(touch.clientX - touchStartRef.current.x, touch.clientY - touchStartRef.current.y) > 10
        ) {
          clearLongPressTimer();
        }
      }}
      onTouchEnd={(e) => {
        lastTouchAtRef.current = Date.now();
        clearLongPressTimer();
        if (longPressTriggeredRef.current) {
          e.preventDefault();
          longPressTriggeredRef.current = false;
        }
      }}
      onTouchCancel={() => {
        clearLongPressTimer();
        longPressTriggeredRef.current = false;
      }}
    >
      {children}
    </div>
  );
};

const SettingTooltipPopover: React.FC<{ activeHint: ActiveSettingHint | null }> = ({ activeHint }) => {
  if (!activeHint || typeof document === 'undefined') return null;
  const entry = getSettingHelp(activeHint.id);
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const maxWidth = Math.min(312, Math.max(200, vw - 24));
  const halfWidth = maxWidth / 2;
  const rawCenterX = activeHint.anchorRect.left + activeHint.anchorRect.width / 2;
  const clampedCenterX = Math.max(12 + halfWidth, Math.min(vw - 12 - halfWidth, rawCenterX));
  const showAbove = activeHint.anchorRect.top >= 96;
  const anchorY = showAbove ? activeHint.anchorRect.top - 8 : activeHint.anchorRect.bottom + 8;

  return createPortal(
    <div
      role="tooltip"
      id={`setting-tooltip-${entry.id}`}
      data-testid={`setting-tooltip-${entry.id}`}
      style={{
        left: `${clampedCenterX}px`,
        top: `${anchorY}px`,
        width: 'max-content',
        maxWidth: `${maxWidth}px`,
        transform: showAbove ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
      }}
      className="pointer-events-none fixed z-[70] rounded-xl border border-[#D4A656]/65 bg-[#14110D]/96 px-3 py-2 text-xs shadow-2xl"
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E8C073]">
        {entry.label}
      </div>
      <div className="mt-0.5 leading-snug text-[#F6F1E7]">{entry.hint}</div>
    </div>,
    document.body
  );
};

export type WorkshopTab = 'journal' | 'driving' | 'camera' | 'world' | 'settings';
type JournalSubTab = 'map' | 'passengers' | 'errands' | 'buildings' | 'milestones';

const WORKSHOP_TABS: readonly FolderTabItem<WorkshopTab>[] = [
  { id: 'journal', label: 'Journal', icon: Compass, testId: 'workshop-tab-journal' },
  { id: 'driving', label: 'Driving', icon: Sliders, testId: 'workshop-tab-driving' },
  { id: 'camera', label: 'Camera', icon: Camera, testId: 'workshop-tab-camera' },
  { id: 'world', label: 'World', icon: Sun, testId: 'workshop-tab-world' },
  { id: 'settings', label: 'Settings', icon: Settings, testId: 'workshop-tab-settings' },
];

interface WorkshopSheetProps {
  open: boolean;
  activeTab: WorkshopTab;
  onTabChange: (tab: WorkshopTab) => void;
  onClose: () => void;
  telemetry: VehicleState;
  env: EnvironmentState;
  minimapData: MinimapSharedData;
  trialMode: TrialMode;
  onTrialModeChange: (mode: TrialMode) => void;
  onRestartRaceGrid: () => void;
  onResetVehicle: () => void;
  onOpenTitle: () => void;
  arthurTourActive?: boolean;
  controlMode: ControlMode;
  onControlModeChange: (mode: ControlMode) => void;
  inputDevice?: InputDeviceKind;
  steerSensitivity: number;
  onSteerSensitivityChange: (val: number) => void;
  touchControlsEnabled: boolean;
  onToggleTouchControls: () => void;
  touchSteerMode: 'pad' | 'buttons';
  onTouchSteerModeChange: (mode: 'pad' | 'buttons') => void;
  cameraMode: CameraMode;
  recordCameraMode: CameraMode;
  recordingStatus: RecordingStatusState;
  onCameraChange: (mode: CameraMode) => void;
  onEnterPhotoMode: () => void;
  onRecordCameraChange: (mode: CameraMode) => void;
  onCaptureSnapshot: () => void;
  onToggleRecording: () => void;
  gyroLookEnabled: boolean;
  onToggleGyroLook: () => void;
  /** Saved "mouse turns head" preference (on by default with a mouse or trackpad). */
  mouseLookEnabled: boolean;
  onToggleMouseLook: () => void;
  muted: boolean;
  onToggleMute: () => void;
  qualityMode: 'fun' | 'realistic';
  onQualityChange: () => void;
  showHUD: boolean;
  onToggleHUD: () => void;
  controlsOverlayEnabled: boolean;
  onToggleControlsOverlay: () => void;
  onWeatherChange: (weather: WeatherType) => void;
  onAutoWeatherToggle: () => void;
  onDayOfYearChange: (day: number) => void;
  onTimeHourChange: (hour: number) => void;
  onTimePresetChange: (preset: TimeOfDayPreset) => void;
  errandState: ActiveErrandState;
  errandCompletionCounts?: Record<string, number>;
  onStartOrAdvanceErrand: (targetIndex?: number) => void;
  onCancelErrand: () => void;
  passengerHud: PassengerHudState;
  onPassengerAction: () => void;
  /** Who has the wheel. */
  driver: DriverId;
  dogInFront: boolean;
  onDogInFrontChange: (inFront: boolean) => void;
  /** Puts the car there, parked. */
  onDriveTo: (to: { x: number; z: number; yaw: number }) => void;
  onJumpToBuilding: (building: HistoricalBuilding) => void;
  unlockedAchievements: UnlockedAchievementsMap;
  onOpenHelp: (anchor?: string) => void;
}

export const PauseButton: React.FC<{
  visible: boolean;
  isPaused: boolean;
  onClick: () => void;
}> = ({ visible, isPaused, onClick }) => {
  if (!visible) return null;
  return (
    <button
      type="button"
      data-testid="pause-button"
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      aria-label={isPaused ? 'Resume simulation (Esc)' : 'Pause and open workshop sheet (Esc)'}
      title="Pause & Settings (Esc)"
      className="fixed top-[max(12px,env(safe-area-inset-top))] left-[max(12px,env(safe-area-inset-left))] sm:top-[max(16px,env(safe-area-inset-top))] sm:left-[max(16px,env(safe-area-inset-left))] z-[36] flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/18 bg-[#161411]/92 px-3 text-xs font-semibold text-[#F4EFE6] shadow-xl backdrop-blur-[2px] hover:bg-[#24201b] hover:border-[#D4A656]/55 transition-colors cursor-pointer"
    >
      {isPaused ? (
        <Play className="h-4 w-4 text-[#E8C073]" />
      ) : (
        <Pause className="h-4 w-4 text-[#E8C073]" />
      )}
      <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
    </button>
  );
};

export const WorkshopSheet: React.FC<WorkshopSheetProps> = ({
  open,
  activeTab,
  onTabChange,
  onClose,
  telemetry,
  env,
  minimapData,
  trialMode,
  onTrialModeChange,
  onRestartRaceGrid,
  onResetVehicle,
  onOpenTitle,
  arthurTourActive = false,
  controlMode,
  onControlModeChange,
  inputDevice = 'keyboard',
  steerSensitivity,
  onSteerSensitivityChange,
  touchControlsEnabled,
  onToggleTouchControls,
  touchSteerMode,
  onTouchSteerModeChange,
  cameraMode,
  recordCameraMode,
  recordingStatus,
  onCameraChange,
  onEnterPhotoMode,
  onRecordCameraChange,
  onCaptureSnapshot,
  onToggleRecording,
  gyroLookEnabled,
  onToggleGyroLook,
  mouseLookEnabled,
  onToggleMouseLook,
  muted,
  onToggleMute,
  qualityMode,
  onQualityChange,
  showHUD,
  onToggleHUD,
  controlsOverlayEnabled,
  onToggleControlsOverlay,
  onWeatherChange,
  onAutoWeatherToggle,
  onDayOfYearChange,
  onTimeHourChange,
  onTimePresetChange,
  errandState,
  errandCompletionCounts = {},
  onStartOrAdvanceErrand,
  onCancelErrand,
  passengerHud,
  onPassengerAction,
  driver,
  dogInFront,
  onDogInFrontChange,
  onDriveTo,
  onJumpToBuilding,
  unlockedAchievements,
  onOpenHelp,
}) => {
  const { companyAboard } = passengerHud;
  const [journalSub, setJournalSub] = useState<JournalSubTab>('map');
  const [confirmLeaveRace, setConfirmLeaveRace] = useState(false);
  const [confirmEnterRace, setConfirmEnterRace] = useState(false);
  const [confirmResetCar, setConfirmResetCar] = useState(false);
  const [confirmMainMenu, setConfirmMainMenu] = useState(false);
  const [activeHint, setActiveHint] = useState<ActiveSettingHint | null>(null);
  const lastPointerDownAtRef = useRef(0);

  const showHint = useCallback(
    (id: SettingHelpId, el: HTMLElement, source: 'hover' | 'focus' | 'touch') => {
      const rect = el.getBoundingClientRect();
      setActiveHint({
        id,
        anchorRect: {
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
        },
        source,
      });
    },
    []
  );

  const hideHint = useCallback((id: SettingHelpId, source?: 'hover' | 'focus' | 'touch') => {
    setActiveHint((prev) => {
      if (!prev || prev.id !== id) return prev;
      if (source && prev.source !== source) return prev;
      return null;
    });
  }, []);

  useEffect(() => {
    setActiveHint(null);
  }, [open, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      lastPointerDownAtRef.current = Date.now();
      const target = e.target as HTMLElement | null;
      if (activeHint?.source === 'touch') {
        const activeHost = target?.closest?.('[data-setting-control]');
        if (activeHost?.getAttribute('data-setting-control') !== activeHint.id) {
          setActiveHint(null);
        }
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, activeHint]);

  useEffect(() => {
    if (!activeHint || activeHint.source !== 'touch') return;
    const timer = window.setTimeout(() => {
      setActiveHint((prev) => (prev?.id === activeHint.id && prev.source === 'touch' ? null : prev));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [activeHint]);

  const hintTargetProps = (id: SettingHelpId) => {
    const entry = getSettingHelp(id);
    return {
      title: entry.hint,
      'data-help-anchor': entry.helpAnchor,
      'aria-describedby': activeHint?.id === id ? `setting-tooltip-${id}` : undefined,
    };
  };

  if (!open) return null;

  const isParked = telemetry.handbrakePos > 0.7 || telemetry.speedMps < 0.25;
  const effectiveDevice: InputDeviceKind = touchControlsEnabled ? 'touch' : inputDevice;
  const activeErrand = OAMARU_ERRANDS[errandState.errandIndex] ?? OAMARU_ERRANDS[0];
  const recordedBestTimeText = formatErrandBestTime(
    telemetry.bestLapSec ?? loadTrialRecords().bestLapSec
  );
  const unlockedCount = Object.keys(unlockedAchievements).length;

  const handleRequestModeSwitch = (target: TrialMode) => {
    if (target === trialMode) return;
    setConfirmResetCar(false);
    setConfirmMainMenu(false);
    if (trialMode === 'race' && target === 'pre-race') {
      setConfirmEnterRace(false);
      setConfirmLeaveRace(true);
      return;
    }
    if (trialMode === 'pre-race' && target === 'race') {
      setConfirmLeaveRace(false);
      setConfirmEnterRace(true);
      return;
    }
    setConfirmLeaveRace(false);
    setConfirmEnterRace(false);
    onTrialModeChange(target);
    onClose();
  };

  const hourFloor = Math.floor(env.timeHour);
  const minFloor = Math.floor((env.timeHour - hourFloor) * 60);
  const clockLabel = `${String(hourFloor).padStart(2, '0')}:${String(minFloor).padStart(2, '0')}`;

  return (
    <SettingHintContext.Provider
      value={{
        activeHintId: activeHint?.id ?? null,
        showHint,
        hideHint,
        lastPointerDownAtRef,
        onOpenHelp,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Oamaru 1914 Workshop & Pause Sheet"
        data-testid="workshop-sheet"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/62 p-2.5 sm:p-5 backdrop-blur-[3px]"
      >
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#D4A656]/45 bg-[#161411] text-[#F4EFE6] shadow-2xl">
        {/* Top Pause Bar with Resume + Environment Readout */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#1b1814] px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular text-[#E8C073]">
              <span className="uppercase tracking-wider">Paused</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#CFC5B4]">
                {env.dateLabel}, 1914 · {clockLabel} · {env.temperatureC.toFixed(0)}°C
              </span>
            </div>
            <h2
              data-testid="workshop-header-landmark"
              className="font-display text-base sm:text-lg font-semibold text-[#F6F1E7] truncate"
            >
              {telemetry.nearestLandmark ? telemetry.nearestLandmark.name : 'Harbour District, Oamaru'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              data-testid="workshop-help-button"
              onClick={() => onOpenHelp('getting-started')}
              aria-label="Open Help manual (F1)"
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-xs sm:text-sm font-semibold text-[#F4EFE6] hover:bg-white/14 cursor-pointer"
            >
              <HelpCircle className="h-4 w-4 text-[#E8C073]" />
              <span className="hidden sm:inline">Help</span>
            </button>
            <button
              type="button"
              data-testid="workshop-resume-button"
              onClick={onClose}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D4A656] px-4 py-2 text-xs sm:text-sm font-semibold text-[#17130E] hover:bg-[#e1b76a] transition-colors cursor-pointer"
            >
              <Play className="h-4 w-4" />
              <span>Resume</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close pause sheet (Esc)"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/12 bg-white/5 text-[#CFC5B4] hover:bg-white/12 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Five purpose-driven tabs: folder tabs with the name always shown (icon above the name on a phone) */}
        <div className="bg-[#13110e] px-2.5 sm:px-4 pt-2">
          <FolderTabs
            ariaLabel="Workshop sections"
            testId="workshop-tabs"
            active={activeTab}
            onChange={onTabChange}
            tabs={WORKSHOP_TABS}
          />
        </div>

        {/* Main Tab Content */}
        <div
          onScroll={() => {
            if (activeHint) setActiveHint(null);
          }}
          className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4"
        >
          {activeTab === 'journal' && (
            <div className="space-y-4">
              <FolderTabs
                ariaLabel="Journal pages"
                testId="journal-tabs"
                active={journalSub}
                onChange={setJournalSub}
                tabs={[
                  { id: 'map', label: 'Map', icon: MapIcon, testId: 'journal-sub-map' },
                  { id: 'passengers', label: 'Passengers', badge: `${PASSENGERS.length + COMPANY.length - 1}`, icon: Users, testId: 'journal-sub-passengers' },
                  { id: 'errands', label: 'Errands', badge: `${OAMARU_ERRANDS.length}`, icon: Briefcase, testId: 'journal-sub-errands' },
                  { id: 'buildings', label: 'Buildings', badge: `${OAMARU_HISTORICAL_BUILDINGS.length}`, icon: LandmarkIcon, testId: 'journal-sub-buildings' },
                  { id: 'milestones', label: 'Milestones', badge: `${unlockedCount}/${OAMARU_ACHIEVEMENTS.length}`, icon: Award, testId: 'journal-sub-milestones' },
                ]}
              />

              {journalSub === 'map' && (
                <div className="grid gap-4 sm:grid-cols-[minmax(0,350px)_minmax(0,1fr)] items-start">
                  {/* 350 px column, 332 px drawing: the map's names are 6.6 units in a 196-unit drawing, so 11 px here. */}
                  <div className="overflow-hidden rounded-xl border border-white/12 bg-[#23211d] p-2">
                    <CircuitMapSvg {...minimapData} viewRadius={175} />
                  </div>
                  <div className="space-y-2.5 text-xs text-[#DFD5C5]">
                    <h3 className="font-display text-base font-semibold text-[#F6F1E7]">
                      1914 Oamaru Harbour & Whitestone Circuit
                    </h3>
                    <p className="leading-relaxed text-[#CFC5B4]">
                      Follow the wharf road, Tyne Street, Wansbeck, Humber, Severn, and Thames Street
                      around the Victorian precinct. Side streets to Sumpter Wharf and Cape Wanbrow
                      open freely in Pre-Race and seal for the {RACE_ENTRANTS}-entrant Oamaru Motor Carnival, 1914 in Race.
                    </p>
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/4 p-3 text-[11px]">
                      <div>
                        <span className="text-[#9E9280]">Gold arrow</span> · Model T
                      </div>
                      <div>
                        <span className="text-[#e6a945]">Amber</span> · Brewery Dray
                      </div>
                      <div>
                        <span className="text-[#6eb6e6]">Blue dot</span> · Cyclist
                      </div>
                      <div>
                        <span className="text-[#2f9460]">Green dot</span> · Bagpiper
                      </div>
                      <div>
                        <span className="text-[#f0c65d]">A</span> · Mechanic Arthur
                      </div>
                      <div>
                        <span className="text-[#f3ede0]">B</span> · Baa-bara (Race OK)
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {journalSub === 'passengers' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/4 px-3 py-2 text-xs">
                    <span>
                      {passengerHud.nearbyWaitingId
                        ? `${passengerHud.nearbyWaitingName} is waiting nearby (${passengerHud.nearbyWaitingDist}m)`
                        : passengerHud.onboardId
                          ? `Aboard: ${passengerHud.onboardName} → ${passengerHud.dropoffLabel}`
                          : companyAboard.length > 0
                            ? `Along for the ride: ${companyAboard.map((id) => companyRow(id).name).join(', ')}`
                            : 'Pick up one passenger with an errand of their own, and other people and dogs for company.'}
                    </span>
                    {(passengerHud.onboardId || passengerHud.nearbyWaitingId || companyAboard.length > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          onPassengerAction();
                          onClose();
                        }}
                        className="rounded-lg bg-[#D4A656] px-3 py-1 text-xs font-semibold text-[#17130E] cursor-pointer"
                      >
                        {passengerHud.nearbyWaitingId ? 'Board (P)' : 'Unload (P)'}
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/3">
                    {COMPANY.filter((c) => c.id !== driver).map((c) => {
                      const partner = c.id === partnerOf(driver);
                      const aboard = partner || companyAboard.includes(c.id);
                      const choosesSeat = c.id === DOG_IN_FRONT.dog && dogMayRideInFront(driver, companyAboard);
                      const at = passengerHud.waitingPoints.find((w) => w.id === c.id) ?? c.street;
                      const dist = Math.round(Math.hypot(at.x - telemetry.x, at.z - telemetry.z));
                      return (
                        <div key={c.id} data-testid={`company-${c.id}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[#F6F1E7]">
                              {c.name} <span className="font-normal text-[#CFC5B4]">· {briefOf(c.id)}</span>
                            </div>
                            <p className="text-[11px] text-[#CFC5B4] truncate">
                              {partner ? `Always travels with ${driverRow(driver).name}` : aboard ? 'Along for the ride' : `${c.street.label} · ${dist} m`}
                            </p>
                          </div>
                          {choosesSeat && (
                            <button
                              type="button"
                              data-testid="dog-in-front"
                              aria-pressed={dogInFront}
                              onClick={() => onDogInFrontChange(!dogInFront)}
                              className="shrink-0 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-[#F4EFE6] hover:bg-white/16 cursor-pointer"
                            >
                              {dogInFront ? 'Send to the Back' : 'Sit in Front'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={aboard || trialMode === 'race'}
                            onClick={() => {
                              onDriveTo(c.street.approach);
                              onClose();
                            }}
                            className="shrink-0 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-[#F4EFE6] hover:bg-white/16 disabled:opacity-40 cursor-pointer"
                          >
                            {aboard ? 'Aboard' : trialMode === 'race' ? 'Pre-Race Only' : 'Drive Here'}
                          </button>
                        </div>
                      );
                    })}
                    {PASSENGERS.map((p) => {
                      const dist = Math.round(Math.hypot(p.pickupX - telemetry.x, p.pickupZ - telemetry.z));
                      const blockedInRace = trialMode === 'race' && !p.allowedInRace;
                      return (
                        <div key={p.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs font-semibold text-[#F6F1E7]">
                              <span>{p.name}</span>
                              {p.allowedInRace && (
                                <span className="rounded bg-[#D4A656]/22 px-1.5 py-0.5 text-[11px] text-[#E8C073]">
                                  Race Legal
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#CFC5B4] truncate">
                              {p.pickupLabel} → {p.dropoffLabel} · {dist} m
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={blockedInRace}
                            onClick={() => {
                              onDriveTo({ x: p.approachX, z: p.approachZ, yaw: p.approachYaw });
                              onClose();
                            }}
                            className="shrink-0 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-[#F4EFE6] hover:bg-white/16 disabled:opacity-40 cursor-pointer"
                          >
                            {blockedInRace ? 'Pre-Race Only' : 'Drive Here'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {journalSub === 'errands' && (
                <div className="space-y-3" data-testid="errands-panel">
                  <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/4 p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-semibold text-[#F6F1E7]">
                            {activeErrand.title}
                          </h3>
                          <span className="rounded bg-[#D4A656]/22 px-1.5 py-0.5 text-[11px] font-semibold text-[#E8C073]">
                            {errandState.phase === 'to-pickup'
                              ? 'To Pickup'
                              : errandState.phase === 'to-dropoff'
                                ? 'To Dropoff'
                                : errandState.phase === 'completed'
                                  ? 'Completed'
                                  : 'Idle'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#CFC5B4]">
                          {trialMode === 'race'
                            ? 'Errands pause during the Race Trial. Switch to Pre-Race to take chauffeur jobs.'
                            : errandState.statusMessage ??
                              (errandState.phase === 'to-dropoff'
                                ? activeErrand.dropoff.prompt
                                : activeErrand.pickup.prompt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-xs text-[#E8C073]">
                        <span data-testid="errands-completed-count">
                          Completed: {errandState.completedCount}
                        </span>
                        {recordedBestTimeText && (
                          <span data-testid="errands-best-time" className="text-[#9ee0af]">
                            Best time: {recordedBestTimeText}
                          </span>
                        )}
                      </div>
                    </div>

                    {trialMode !== 'race' && (
                      <div className="flex flex-wrap gap-2">
                        {errandState.phase !== 'idle' && (
                          <button
                            type="button"
                            data-testid="errand-next-button"
                            onClick={() => {
                              onStartOrAdvanceErrand();
                              onClose();
                            }}
                            className="flex min-h-[44px] items-center rounded-lg bg-[#D4A656] px-3.5 py-2 text-xs font-semibold text-[#17130E] hover:bg-[#e1b76a] cursor-pointer"
                          >
                            Next Errand
                          </button>
                        )}
                        {errandState.phase !== 'idle' && (
                          <button
                            type="button"
                            data-testid="errand-cancel-button"
                            onClick={onCancelErrand}
                            className="flex min-h-[44px] items-center rounded-lg border border-white/15 bg-white/8 px-3.5 py-2 text-xs text-[#DFD5C5] hover:bg-white/15 cursor-pointer"
                          >
                            Cancel Errand
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    {OAMARU_ERRANDS.map((errand, idx) => {
                      const isCurrent = idx === errandState.errandIndex;
                      const isActiveJob =
                        isCurrent &&
                        (errandState.phase === 'to-pickup' || errandState.phase === 'to-dropoff');
                      const doneCount = errandCompletionCounts[errand.id] ?? 0;
                      const isDone =
                        doneCount > 0 || (isCurrent && errandState.phase === 'completed');
                      return (
                        <div
                          key={errand.id}
                          data-testid={`errand-card-${errand.id}`}
                          aria-current={isCurrent ? 'true' : undefined}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                            isCurrent
                              ? 'border-[#D4A656]/70 bg-[#D4A656]/12'
                              : 'border-white/10 bg-white/3'
                          }`}
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span
                              aria-label={isDone ? 'Completed' : 'Not yet completed'}
                              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                                isDone
                                  ? 'border-[#9ee0af]/70 bg-[#9ee0af]/20 text-[#9ee0af]'
                                  : 'border-white/15 bg-white/5 text-[#7F7566]'
                              }`}
                            >
                              {isDone ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Briefcase className="h-3.5 w-3.5" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-[#F6F1E7]">
                                  {errand.title}
                                </span>
                                {isCurrent && (
                                  <span
                                    data-testid={`errand-current-badge-${errand.id}`}
                                    className="rounded bg-[#D4A656] px-1.5 py-0.5 text-[11px] font-semibold text-[#17130E]"
                                  >
                                    {isActiveJob ? 'Current' : 'Selected'}
                                  </span>
                                )}
                                {doneCount > 0 && (
                                  <span className="font-mono-tabular text-[11px] text-[#9ee0af]">
                                    Done ×{doneCount}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#CFC5B4]">
                                {errand.pickup.label} → {errand.dropoff.label}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            data-testid={`errand-start-${errand.id}`}
                            aria-label={`Start ${errand.title}`}
                            disabled={trialMode === 'race'}
                            onClick={() => {
                              onStartOrAdvanceErrand(idx);
                              onClose();
                            }}
                            className="flex min-h-[44px] min-w-[64px] shrink-0 items-center justify-center rounded-lg bg-[#D4A656] px-3.5 py-2 text-xs font-semibold text-[#17130E] hover:bg-[#e1b76a] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {trialMode === 'race' ? 'Pre-Race Only' : 'Start'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {journalSub === 'buildings' && (
                <div className="max-h-[46vh] divide-y divide-white/10 overflow-y-auto rounded-xl border border-white/10 bg-white/3">
                  {OAMARU_HISTORICAL_BUILDINGS.map((b) => (
                    <div key={b.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <h4 className="text-xs font-semibold text-[#F6F1E7]">
                          {b.name} <span className="text-[#9E9280]">({b.yearBuilt})</span>
                        </h4>
                        <p className="text-[11px] text-[#E8C073]">{b.streetLocation}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#CFC5B4]">{b.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToBuilding(b);
                          onClose();
                        }}
                        className="shrink-0 flex items-center gap-1 rounded-lg bg-[#D4A656] px-2.5 py-1.5 text-xs font-semibold text-[#17130E] hover:bg-[#e1b76a] cursor-pointer"
                      >
                        <MapPin className="h-3 w-3" />
                        <span>Drive Here</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {journalSub === 'milestones' && (
                <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/3">
                  {OAMARU_ACHIEVEMENTS.map((ach) => {
                    const earnedAt = unlockedAchievements[ach.id];
                    const isEarned = typeof earnedAt === 'number';
                    return (
                      <div key={ach.id} className="flex items-start gap-3 px-3.5 py-2.5">
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                            isEarned
                              ? 'border-[#D4A656] bg-[#D4A656] text-[#161411]'
                              : 'border-white/15 bg-white/5 text-[#7F7566]'
                          }`}
                        >
                          {isEarned ? <Check className="h-3.5 w-3.5" /> : <Award className="h-3.5 w-3.5" />}
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-[#F6F1E7]">
                            {ach.title} <span className="text-[11px] text-[#9E9280]">· {ach.yearTag}</span>
                          </div>
                          <p className="text-[11px] text-[#CFC5B4]">{ach.subtitle}</p>
                          {isEarned && (
                            <p className="mt-0.5 font-mono-tabular text-[11px] text-[#9ee0af]">
                              Earned {new Date(earnedAt).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'driving' && (
            <div className="space-y-4">
              <SettingHintGroup
                id="driving-control-scheme"
                className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <h3 className="text-sm font-semibold text-[#F6F1E7]">
                        {getSettingHelp('driving-control-scheme').label}
                      </h3>
                      <SettingHelpLink id="driving-control-scheme" />
                    </div>
                    <p className="text-xs text-[#B7AB98]">
                      Switch between Simple automatic shifting and Authentic 1914 3-Pedal &amp; Lever driving.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'standard', label: CONTROL_SCHEME_META.standard.label },
                        { id: 'authentic', label: CONTROL_SCHEME_META.authentic.label },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`scheme-${opt.id}`}
                        disabled={!isParked}
                        onClick={() => onControlModeChange(opt.id)}
                        {...hintTargetProps('driving-control-scheme')}
                        className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          controlMode === opt.id
                            ? 'bg-[#D4A656] text-[#17130E]'
                            : 'border border-white/15 bg-white/6 text-[#DFD5C5] hover:bg-white/14'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5 border-t border-white/10 pt-2.5 text-xs text-[#CFC5B4]">
                  {(['standard', 'authentic'] as const).map((schemeId) => (
                    <p
                      key={schemeId}
                      data-testid={`scheme-desc-${schemeId}`}
                      className={controlMode === schemeId ? 'text-[#F6F1E7]' : 'text-[#B7AB98]'}
                    >
                      <strong className="text-[#E8C073]">
                        {CONTROL_SCHEME_META[schemeId].label}:
                      </strong>{' '}
                      {formatControlSchemeSummary(schemeId, effectiveDevice, { touchSteerMode })}
                    </p>
                  ))}
                </div>
                {!isParked && (
                  <p data-testid="parked-required-hint" className="text-xs text-[#E8C073]">
                    {effectiveDevice === 'touch'
                      ? 'Engage Park brake or stop completely before changing control scheme.'
                      : 'Engage Park brake (Space) or stop completely before changing control scheme.'}
                  </p>
                )}
              </SettingHintGroup>

              <SettingHintGroup
                id="driving-steering-sensitivity"
                className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1">
                    <span className="font-semibold text-[#F6F1E7]">
                      {getSettingHelp('driving-steering-sensitivity').label}
                    </span>
                    <SettingHelpLink id="driving-steering-sensitivity" />
                  </div>
                  <span className="font-mono-tabular text-[#E8C073]">{steerSensitivity.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.35}
                  step={0.05}
                  value={steerSensitivity}
                  onChange={(e) => onSteerSensitivityChange(Number(e.target.value))}
                  aria-label={getSettingHelp('driving-steering-sensitivity').label}
                  {...hintTargetProps('driving-steering-sensitivity')}
                  className="min-h-[44px] w-full accent-[#D4A656] cursor-pointer"
                />
              </SettingHintGroup>

              <div className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-3">
                <SettingHintGroup
                  id="driving-touch-controls"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <h3 className="text-sm font-semibold text-[#F6F1E7]">
                        {getSettingHelp('driving-touch-controls').label}
                      </h3>
                      <SettingHelpLink id="driving-touch-controls" />
                    </div>
                    <p className="text-xs text-[#B7AB98]">
                      Live steering &amp; pedals overlay for touch screens (hand controls stay live while driving).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleTouchControls}
                    {...hintTargetProps('driving-touch-controls')}
                    className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      touchControlsEnabled
                        ? 'bg-[#D4A656] text-[#17130E]'
                        : 'border border-white/15 bg-white/8 text-[#DFD5C5]'
                    }`}
                  >
                    {touchControlsEnabled ? 'Touch On' : 'Touch Off'}
                  </button>
                </SettingHintGroup>

                <SettingHintGroup
                  id="driving-touch-steer-style"
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <h4 className="text-xs font-semibold text-[#F6F1E7]">
                        {getSettingHelp('driving-touch-steer-style').label}
                      </h4>
                      <SettingHelpLink id="driving-touch-steer-style" />
                    </div>
                    <p className="text-[11px] text-[#B7AB98]">
                      Proportional brass arc returns smoothly to centre; classic Left / Right buttons stay optional.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'pad', label: 'Brass Arc Pad' },
                        { id: 'buttons', label: 'Left / Right' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`touch-steer-mode-${opt.id}`}
                        onClick={() => onTouchSteerModeChange(opt.id)}
                        {...hintTargetProps('driving-touch-steer-style')}
                        className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          touchSteerMode === opt.id
                            ? 'bg-[#D4A656] text-[#17130E]'
                            : 'border border-white/15 bg-white/6 text-[#DFD5C5] hover:bg-white/14'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </SettingHintGroup>
              </div>

              <div
                data-testid="driving-key-guide"
                className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#E8C073]" />
                  <h3 className="text-sm font-semibold text-[#F6F1E7]">Key Guide</h3>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2 text-[11px] text-[#DFD5C5]">
                  <div><strong className="text-[#E8C073]">W / A / S / D · Arrows</strong> — Steer &amp; Drive</div>
                  <div><strong className="text-[#E8C073]">I · C</strong> — Ignition &amp; Hand-Crank</div>
                  <div><strong className="text-[#E8C073]">H · P · L</strong> — Horn, Passenger, Lamps</div>
                  <div><strong className="text-[#E8C073]">Q / E · Space · X</strong> — Spark, Park Brake, Reverse</div>
                  <div><strong className="text-[#E8C073]">Shift (Authentic 1914)</strong> — Low Gear Pedal</div>
                  <div><strong className="text-[#E8C073]">1–4 · RMB or Alt Drag / G · B / Z</strong> — Views &amp; Head-Look (Esc exits G)</div>
                  <div><strong className="text-[#E8C073]">U · K · M · Esc</strong> — HUD Minimal, Controls Overlay, Map, Pause</div>
                  <div><strong className="text-[#E8C073]">Hold R (2.5s) · F2</strong> — Reset Car, Postcard</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'camera' && (
            <div className="space-y-4" data-testid="camera-tab">
              {/* Driving view & head-look (moved from Driving, 19 Dec 2026) */}
              <div data-testid="camera-view-section" className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F6F1E7]">Driving View &amp; Head-Look</h3>
                    <p className="text-xs text-[#B7AB98]">
                      Keys 1–4 switch views anytime. Esc frees the mouse; G or resuming the drive brings head-turn back.
                    </p>
                  </div>
                  <SettingHelpLink id="camera-view" />
                </div>
                <SettingHintGroup
                  id="camera-view"
                  role="group"
                  ariaLabel={getSettingHelp('camera-view').label}
                  className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                >
                  {(
                    [
                      { id: 'cockpit', label: 'Driver (1)' },
                      { id: 'chase', label: 'Chase (2)' },
                      { id: 'bonnet', label: 'Bonnet (3)' },
                      { id: 'orbit', label: 'Orbit (4)' },
                    ] as const
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onCameraChange(cam.id)}
                      {...hintTargetProps('camera-view')}
                      className={`min-h-[44px] rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        cameraMode === cam.id
                          ? 'border-[#D4A656] bg-[#D4A656]/25 text-[#F6F1E7]'
                          : 'border-white/12 bg-white/5 text-[#CFC5B4] hover:bg-white/10'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </SettingHintGroup>
                <SettingHintGroup
                  id="camera-mouse-look"
                  className="flex items-center justify-between gap-2 pt-1"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-[#CFC5B4]">
                        {getSettingHelp('camera-mouse-look').label} (G)
                      </span>
                      <SettingHelpLink id="camera-mouse-look" />
                    </div>
                    <p className="text-[11px] text-[#9E9280]">
                      Moving the mouse turns your head in Driver, Chase and Bonnet views, no button held. On by default; saved.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="camera-mouselook-toggle"
                    aria-pressed={mouseLookEnabled}
                    onClick={onToggleMouseLook}
                    {...hintTargetProps('camera-mouse-look')}
                    className={`min-h-[44px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      mouseLookEnabled
                        ? 'bg-[#D4A656] text-[#17130E]'
                        : 'border border-white/15 bg-white/8 text-[#DFD5C5]'
                    }`}
                  >
                    {mouseLookEnabled ? 'Mouse Look On' : 'Mouse Look Off'}
                  </button>
                </SettingHintGroup>
                <SettingHintGroup
                  id="camera-gyro-look"
                  className="flex items-center justify-between gap-2 pt-1"
                >
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-[#CFC5B4]">
                      {getSettingHelp('camera-gyro-look').label}
                    </span>
                    <SettingHelpLink id="camera-gyro-look" />
                  </div>
                  <button
                    type="button"
                    onClick={onToggleGyroLook}
                    {...hintTargetProps('camera-gyro-look')}
                    className={`min-h-[44px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      gyroLookEnabled
                        ? 'bg-[#D4A656] text-[#17130E]'
                        : 'border border-white/15 bg-white/8 text-[#DFD5C5]'
                    }`}
                  >
                    {gyroLookEnabled ? 'Gyro On' : 'Gyro Off'}
                  </button>
                </SettingHintGroup>
              </div>

              {/* Shared Record Angle */}
              <div className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F6F1E7]">Record Angle</h3>
                  <p className="text-xs text-[#B7AB98]">
                    Shared camera angle used for WebM video capture independently of your driving view.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'cockpit', label: 'Driver' },
                      { id: 'chase', label: 'Chase' },
                      { id: 'bonnet', label: 'Bonnet' },
                      { id: 'orbit', label: 'Orbit (Photo)' },
                    ] as const
                  ).map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => onRecordCameraChange(rec.id)}
                      className={`min-h-[44px] rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        recordCameraMode === rec.id
                          ? 'border-[#D4A656] bg-[#D4A656]/22 text-[#E8C073]'
                          : 'border-white/12 bg-white/5 text-[#CFC5B4] hover:bg-white/10'
                      }`}
                    >
                      {rec.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Photo Capture */}
              <div className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F6F1E7]">Photo</h3>
                  <p className="text-xs text-[#B7AB98]">
                    Hide all HUD chrome in Photo Mode or export an archival 1914 postcard snapshot anytime.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="enter-photo-mode-button"
                    onClick={onEnterPhotoMode}
                    className="min-h-[44px] rounded-lg bg-[#D4A656] px-3.5 py-1.5 text-xs font-semibold text-[#17130E] hover:bg-[#e1b76a] cursor-pointer"
                  >
                    Enter Photo Mode
                  </button>
                  <button
                    type="button"
                    data-testid="snapshot-button"
                    onClick={onCaptureSnapshot}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#D4A656]/55 bg-[#D4A656]/18 px-3.5 py-1.5 text-xs font-semibold text-[#E8C073] hover:bg-[#D4A656]/28 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Save Postcard (F2)</span>
                  </button>
                </div>
              </div>

              {/* Video Capture */}
              <div className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F6F1E7]">Video</h3>
                  <p className="text-xs text-[#B7AB98]">
                    Capture a WebM clip using the shared Record Angle selected above.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="record-webm-button"
                    onClick={onToggleRecording}
                    className={`flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      recordingStatus.isRecording
                        ? 'bg-[#d9534f] text-white'
                        : 'border border-white/15 bg-white/8 text-[#F4EFE6] hover:bg-white/15'
                    }`}
                  >
                    {recordingStatus.isRecording ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Stop WebM ({recordingStatus.elapsedSec}s)</span>
                      </>
                    ) : (
                      <>
                        <Circle className="h-3.5 w-3.5 fill-[#d9534f] text-[#d9534f]" />
                        <span>Record WebM</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'world' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#F6F1E7]">Otago Weather &amp; Daylight</h3>
                  <SettingHintGroup id="world-auto-weather" className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={onAutoWeatherToggle}
                      {...hintTargetProps('world-auto-weather')}
                      className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        env.autoWeather
                          ? 'bg-[#D4A656] text-[#17130E]'
                          : 'border border-white/15 bg-white/8 text-[#CFC5B4]'
                      }`}
                    >
                      {env.autoWeather ? 'Auto Weather On' : 'Manual Weather'}
                    </button>
                    <SettingHelpLink id="world-auto-weather" />
                  </SettingHintGroup>
                </div>

                <SettingHintGroup
                  id="world-weather-condition"
                  role="group"
                  ariaLabel={getSettingHelp('world-weather-condition').label}
                  className="space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#CFC5B4]">
                      {getSettingHelp('world-weather-condition').label}
                    </span>
                    <SettingHelpLink id="world-weather-condition" />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'sunny', label: 'Sun', icon: Sun },
                        { id: 'cloudy', label: 'Cloud', icon: Cloud },
                        { id: 'rainy', label: 'Rain', icon: CloudRain },
                        { id: 'snowy', label: 'Snow', icon: CloudSnow },
                        { id: 'windy', label: 'Wind', icon: Wind },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onWeatherChange(id)}
                        {...hintTargetProps('world-weather-condition')}
                        className={`flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                          env.weather === id
                            ? 'border-[#D4A656] bg-[#D4A656]/25 text-[#E8C073]'
                            : 'border-white/12 bg-white/5 text-[#CFC5B4]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </SettingHintGroup>

                <SettingHintGroup
                  id="world-time-preset"
                  role="group"
                  ariaLabel={getSettingHelp('world-time-preset').label}
                  className="space-y-1.5 pt-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#CFC5B4]">
                      {getSettingHelp('world-time-preset').label}
                    </span>
                    <SettingHelpLink id="world-time-preset" />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'day', label: 'Day', icon: Sun },
                        { id: 'dusk', label: 'Dusk', icon: Sunset },
                        { id: 'night', label: 'Night', icon: Moon },
                        { id: 'auto', label: 'Cycle', icon: Video },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onTimePresetChange(id)}
                        {...hintTargetProps('world-time-preset')}
                        className={`flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                          env.timePreset === id
                            ? 'border-[#D4A656] bg-[#D4A656]/25 text-[#E8C073]'
                            : 'border-white/12 bg-white/5 text-[#CFC5B4]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </SettingHintGroup>

                <div className="grid gap-3 sm:grid-cols-2 pt-1 text-xs">
                  <SettingHintGroup id="world-time-of-day">
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[#CFC5B4]">
                        <div className="flex items-center gap-1">
                          <span>{getSettingHelp('world-time-of-day').label}</span>
                          <SettingHelpLink id="world-time-of-day" />
                        </div>
                        <span className="font-mono-tabular text-[#E8C073]">{clockLabel}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={23.9}
                        step={0.25}
                        value={env.timeHour}
                        onChange={(e) => onTimeHourChange(Number(e.target.value))}
                        aria-label={getSettingHelp('world-time-of-day').label}
                        {...hintTargetProps('world-time-of-day')}
                        className="min-h-[44px] w-full accent-[#D4A656] cursor-pointer"
                      />
                    </label>
                  </SettingHintGroup>
                  <SettingHintGroup id="world-season-date">
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[#CFC5B4]">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          <span>{getSettingHelp('world-season-date').label}</span>
                          <SettingHelpLink id="world-season-date" />
                        </div>
                        <span className="font-mono-tabular text-[#E8C073]">{env.dateLabel}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={365}
                        step={1}
                        value={env.dayOfYear}
                        onChange={(e) => onDayOfYearChange(Number(e.target.value))}
                        aria-label={getSettingHelp('world-season-date').label}
                        {...hintTargetProps('world-season-date')}
                        className="min-h-[44px] w-full accent-[#D4A656] cursor-pointer"
                      />
                    </label>
                  </SettingHintGroup>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-4">
              {/* Audio, Graphics Quality, HUD, Controls Overlay */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                <SettingHintGroup
                  id="settings-audio"
                  className="flex items-center gap-1 rounded-xl border border-white/12 bg-white/5 pl-2 pr-1 py-1"
                >
                  <button
                    type="button"
                    onClick={onToggleMute}
                    {...hintTargetProps('settings-audio')}
                    className="flex min-h-[44px] flex-1 items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-white/8"
                  >
                    <span className="flex items-center gap-1.5">
                      {muted ? <VolumeX className="h-4 w-4 text-[#d9534f]" /> : <Volume2 className="h-4 w-4 text-[#E8C073]" />}
                      <span>{getSettingHelp('settings-audio').label}</span>
                    </span>
                    <span className="text-[#E8C073]">{muted ? 'Muted' : 'On'}</span>
                  </button>
                  <SettingHelpLink id="settings-audio" />
                </SettingHintGroup>

                <SettingHintGroup
                  id="settings-quality"
                  className="flex items-center gap-1 rounded-xl border border-white/12 bg-white/5 pl-2 pr-1 py-1"
                >
                  <button
                    type="button"
                    data-testid="settings-quality-toggle"
                    onClick={onQualityChange}
                    {...hintTargetProps('settings-quality')}
                    className="flex min-h-[44px] flex-1 items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-white/8"
                  >
                    <span>{getSettingHelp('settings-quality').label}</span>
                    <span className="font-semibold text-[#E8C073] capitalize">{qualityMode}</span>
                  </button>
                  <SettingHelpLink id="settings-quality" />
                </SettingHintGroup>

                <SettingHintGroup
                  id="settings-hud"
                  className="flex items-center gap-1 rounded-xl border border-white/12 bg-white/5 pl-2 pr-1 py-1"
                >
                  <button
                    type="button"
                    data-testid="settings-hud-toggle"
                    onClick={onToggleHUD}
                    {...hintTargetProps('settings-hud')}
                    className="flex min-h-[44px] flex-1 items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-white/8"
                  >
                    <span>{getSettingHelp('settings-hud').label} (U)</span>
                    <span className="font-semibold text-[#E8C073]">{showHUD ? 'Full' : 'Minimal'}</span>
                  </button>
                  <SettingHelpLink id="settings-hud" />
                </SettingHintGroup>

                <SettingHintGroup
                  id="settings-controls-overlay"
                  className="flex items-center gap-1 rounded-xl border border-white/12 bg-white/5 pl-2 pr-1 py-1"
                >
                  <button
                    type="button"
                    data-testid="settings-controls-overlay-toggle"
                    onClick={onToggleControlsOverlay}
                    {...hintTargetProps('settings-controls-overlay')}
                    className="flex min-h-[44px] flex-1 items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-white/8"
                  >
                    <span>Controls (K)</span>
                    <span className="font-semibold text-[#E8C073]">
                      {controlsOverlayEnabled ? 'On' : 'Off'}
                    </span>
                  </button>
                  <SettingHelpLink id="settings-controls-overlay" />
                </SettingHintGroup>
              </div>

              {/* About (version, credits, repository) */}
              <div
                data-testid="settings-about"
                className="rounded-xl border border-white/10 bg-white/4 p-4 space-y-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Info className="h-4 w-4 text-[#E8C073]" />
                  <h3 className="text-sm font-semibold text-[#F6F1E7]">About</h3>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[#CFC5B4]">
                  <div>
                    <span className="font-semibold text-[#F6F1E7]">Oamaru, 1914</span>{' '}
                    <span className="font-mono-tabular text-[#E8C073]">{APP_VERSION}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Gilles DEMANEUF &amp; AIStudio</span>
                  </div>
                  <a
                    href={GITHUB_REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[#E8C073] hover:text-[#f5d896] underline underline-offset-4"
                  >
                    <span>GitHub</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
                {ASSET_CREDITS.length > 0 && (
                  <ul data-testid="settings-asset-credits" className="text-[11px] text-[#A89F90] space-y-0.5">
                    {ASSET_CREDITS.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Session Actions: Reset/Restart, Pre-Race/Race Switch (with confirm), Main Menu */}
        <div className="border-t border-white/10 bg-[#1b1814] px-4 py-3 space-y-2.5">
          {confirmLeaveRace && (
            <div
              data-testid="confirm-leave-race"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d96b52]/65 bg-[#2a1612] px-3.5 py-2 text-xs text-[#fbeae6]"
            >
              <span>Leave the Oamaru Motor Carnival, 1914? Current lap and grid progress will be reset.</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLeaveRace(false)}
                  className="min-h-[44px] rounded-lg border border-white/15 px-3 py-1.5 text-xs cursor-pointer"
                >
                  Stay in Race
                </button>
                <button
                  type="button"
                  data-testid="confirm-leave-race-yes"
                  onClick={() => {
                    setConfirmLeaveRace(false);
                    onTrialModeChange('pre-race');
                    onClose();
                  }}
                  className="min-h-[44px] rounded-lg bg-[#d96b52] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Switch to Pre-Race
                </button>
              </div>
            </div>
          )}

          {confirmEnterRace && (
            <div
              data-testid="confirm-enter-race"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4A656]/55 bg-[#241e15] px-3.5 py-2 text-xs text-[#F6F1E7]"
            >
              <span>Enter the Oamaru Motor Carnival, 1914? Any active Free drive passenger, errand, or tour will be reset.</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="confirm-enter-race-cancel"
                  onClick={() => setConfirmEnterRace(false)}
                  className="min-h-[44px] rounded-lg border border-white/15 px-3 py-1.5 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="confirm-enter-race-yes"
                  onClick={() => {
                    setConfirmEnterRace(false);
                    onTrialModeChange('race');
                    onClose();
                  }}
                  className="min-h-[44px] rounded-lg bg-[#D4A656] px-3 py-1.5 text-xs font-semibold text-[#17130E] cursor-pointer"
                >
                  Race
                </button>
              </div>
            </div>
          )}

          {confirmResetCar && (
            <div
              data-testid="confirm-reset-car"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4A656]/55 bg-[#241e15] px-3.5 py-2 text-xs text-[#F6F1E7]"
            >
              <span>{trialMode === 'race' ? 'Restart the Oamaru Motor Carnival grid?' : 'Return Model T to the start on the wharf road?'}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetCar(false)}
                  className="min-h-[44px] rounded-lg border border-white/15 px-3 py-1.5 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetCar(false);
                    if (trialMode === 'race') onRestartRaceGrid();
                    else onResetVehicle();
                    onClose();
                  }}
                  className="min-h-[44px] rounded-lg bg-[#D4A656] px-3 py-1.5 text-xs font-semibold text-[#17130E] cursor-pointer"
                >
                  Confirm
                </button>
              </div>
            </div>
          )}

          {confirmMainMenu && (
            <div
              data-testid="confirm-main-menu"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4A656]/55 bg-[#241e15] px-3.5 py-2 text-xs text-[#F6F1E7]"
            >
              <span>
                {trialMode === 'race'
                  ? 'Return to Main Menu? Active Race session stays paused until you switch modes.'
                  : 'Return to Main Menu? Arthur’s tour stays paused until you switch modes.'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmMainMenu(false)}
                  className="min-h-[44px] rounded-lg border border-white/15 px-3 py-1.5 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="confirm-main-menu-yes"
                  onClick={() => {
                    setConfirmMainMenu(false);
                    onOpenTitle();
                  }}
                  className="min-h-[44px] rounded-lg bg-[#D4A656] px-3 py-1.5 text-xs font-semibold text-[#17130E] cursor-pointer"
                >
                  Main Menu
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="workshop-reset-button"
                onClick={() => {
                  setConfirmLeaveRace(false);
                  setConfirmEnterRace(false);
                  setConfirmMainMenu(false);
                  setConfirmResetCar(true);
                }}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-[#F4EFE6] hover:bg-white/15 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{trialMode === 'race' ? 'Restart Grid' : 'Reset Car'}</span>
              </button>

              <button
                type="button"
                data-testid="workshop-switch-mode"
                onClick={() => handleRequestModeSwitch(trialMode === 'race' ? 'pre-race' : 'race')}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D4A656]/45 bg-[#D4A656]/15 px-3 py-1.5 text-xs font-semibold text-[#E8C073] hover:bg-[#D4A656]/25 cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{trialMode === 'race' ? 'Switch to Pre-Race' : 'Enter Oamaru Motor Carnival'}</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="workshop-main-menu-button"
              aria-label="Return to main menu"
              onClick={() => {
                setConfirmLeaveRace(false);
                setConfirmEnterRace(false);
                setConfirmResetCar(false);
                if (trialMode === 'race' || arthurTourActive) {
                  setConfirmMainMenu(true);
                  return;
                }
                setConfirmMainMenu(false);
                onOpenTitle();
              }}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/6 px-3 py-1.5 text-xs font-medium text-[#CFC5B4] hover:text-white hover:bg-white/12 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Main Menu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
    <SettingTooltipPopover activeHint={activeHint} />
    </SettingHintContext.Provider>
  );
};
