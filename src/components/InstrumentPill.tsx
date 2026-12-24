import React from 'react';
import { ControlMode, TrialMode, VehicleState } from '../sim/types';

interface InstrumentPillProps {
  visible: boolean;
  telemetry: VehicleState;
  controlMode: ControlMode;
  trialMode: TrialMode;
  touchControlsEnabled: boolean;
  isPortrait: boolean;
}

function formatCompactGear(gear: VehicleState['gear']): 'L' | 'H' | 'R' | 'N' {
  if (gear === 'LOW') return 'L';
  if (gear === 'HIGH') return 'H';
  if (gear === 'REV') return 'R';
  return 'N';
}

/** 1 -> "1st", 2 -> "2nd", 11 -> "11th": the place in the race in words a spectator would use. */
export function formatPlace(n: number): string {
  const v = Math.max(1, Math.round(n));
  const tens = v % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][v % 10] ?? 'th';
  return `${v}${suffix}`;
}

function formatLapClock(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export const InstrumentPill: React.FC<InstrumentPillProps> = ({
  visible,
  telemetry,
  controlMode,
  trialMode,
  touchControlsEnabled,
  isPortrait,
}) => {
  if (!visible) return null;

  const gearCode = formatCompactGear(telemetry.gear);
  const isParked = telemetry.handbrakePos > 0.7;
  const showHot = telemetry.isOverheating;
  const isAuthentic = controlMode === 'authentic';
  const isRace = trialMode === 'race';

  const positionClasses = touchControlsEnabled
    ? isPortrait
      ? 'top-[max(12px,env(safe-area-inset-top))] left-[calc(max(12px,env(safe-area-inset-left))+52px)] sm:top-[max(16px,env(safe-area-inset-top))] sm:left-[calc(max(16px,env(safe-area-inset-left))+102px)] max-w-[calc(100vw-164px)] sm:max-w-[calc(100vw-340px)]'
      : isAuthentic
        ? 'bottom-[calc(max(10px,env(safe-area-inset-bottom))+168px)] left-[max(12px,env(safe-area-inset-left))] max-w-[calc(100vw-240px)]'
        : 'bottom-[calc(max(10px,env(safe-area-inset-bottom))+126px)] left-[max(12px,env(safe-area-inset-left))] max-w-[calc(100vw-240px)]'
    : 'bottom-[max(16px,env(safe-area-inset-bottom))] left-[max(16px,env(safe-area-inset-left))] max-w-[calc(100vw-140px)]';

  return (
    <div
      data-testid="instrument-pill"
      role="status"
      aria-label="Vehicle instruments"
      className={`pointer-events-none fixed ${positionClasses} z-[34] flex flex-wrap items-center gap-1.5 rounded-xl border border-white/15 bg-[#161411]/92 px-2.5 py-1.5 text-[#F4EFE6] shadow-xl backdrop-blur-[2px]`}
    >
      <div className="flex items-baseline gap-1 pr-0.5">
        <span className="font-mono-tabular text-base sm:text-lg font-bold leading-none text-[#F6F1E7]">
          {Math.round(telemetry.speedMph)}
        </span>
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#9E9280]">mph</span>
      </div>

      <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />

      <span
        data-testid="instrument-gear"
        className={`font-mono-tabular inline-flex min-w-[22px] items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-bold leading-none ${
          gearCode === 'R'
            ? 'bg-[#b65a3c]/35 text-[#f7b199]'
            : gearCode === 'N'
              ? 'bg-white/10 text-[#CFC5B4]'
              : 'bg-[#D4A656]/25 text-[#E8C073]'
        }`}
      >
        {gearCode}
      </span>

      {isParked && (
        <span
          data-testid="instrument-park"
          className="font-mono-tabular rounded bg-[#D4A656]/22 border border-[#D4A656]/55 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider leading-none text-[#E8C073]"
        >
          PARK
        </span>
      )}

      {showHot && (
        <span
          data-testid="instrument-hot"
          className="font-mono-tabular rounded bg-[#d9534f]/30 border border-[#ff867c]/70 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider leading-none text-[#ffb3ad]"
        >
          HOT
        </span>
      )}

      {isAuthentic && (
        <span
          data-testid="instrument-levers"
          className="font-mono-tabular flex items-center gap-1.5 border-l border-white/15 pl-1.5 text-[11px] text-[#CFC5B4]"
        >
          <span>Throttle {Math.round(telemetry.handThrottle * 100)}%</span>
          <span>Spark {Math.round(telemetry.sparkAdvance * 100)}%</span>
        </span>
      )}

      {isRace && (
        <span
          data-testid="instrument-race"
          className="font-mono-tabular flex items-center gap-1.5 whitespace-nowrap border-l border-white/15 pl-1.5 text-[11px] font-medium text-[#E8C073]"
        >
          {/* On a phone held upright the pill is about 226 px wide: the place, lap and clock take it all. */}
          {!(touchControlsEnabled && isPortrait) && (
            <>
              <span className="text-[11px] uppercase tracking-wider text-[#CFC5B4]">Carnival</span>
              <span className="text-[#9E9280]">·</span>
            </>
          )}
          <span>
            {formatPlace(telemetry.racePosition)} of {telemetry.raceTotalEntrants}
          </span>
          <span className="text-[#9E9280]">·</span>
          <span>Lap {telemetry.lapCount}</span>
          <span className="text-[#9E9280]">·</span>
          <span className="text-[#DFD5C5]">{formatLapClock(telemetry.currentLapSec)}</span>
        </span>
      )}
    </div>
  );
};
