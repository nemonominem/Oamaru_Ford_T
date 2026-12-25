import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Power,
  RotateCcw,
  UserMinus,
  UserPlus,
  Volume2,
} from 'lucide-react';
import { PassengerHudState } from '../sim/passengers';
import { ControlMode, VehicleState } from '../sim/types';

export type TouchSteerMode = 'pad' | 'buttons';

export interface TouchDrivingState {
  steerLeft: boolean;
  steerRight: boolean;
  steerAnalog: number;
  drive: boolean;
  brake: boolean;
  reverse: boolean;
}

interface MobileTouchControlsProps {
  visible: boolean;
  layoutMode: 'portrait-dash' | 'landscape-corners';
  releaseNonce?: number;
  telemetry: VehicleState;
  controlMode: ControlMode;
  steerMode?: TouchSteerMode;
  passengerHud: PassengerHudState;
  onTouchChange: (key: keyof TouchDrivingState, active: boolean) => void;
  onSteerAnalogChange?: (value: number) => void;
  onHorn: () => void;
  onPassengerAction: () => void;
  onToggleIgnition: () => void;
  onCrankEngine: () => void;
  onHandbrakeCycle: () => void;
  onHandThrottleStep?: (delta: number) => void;
  onSparkAdvanceStep?: (delta: number) => void;
}

interface HoldButtonProps {
  label: string;
  ariaLabel: string;
  active: boolean;
  onHoldChange: (held: boolean) => void;
  className?: string;
  children: React.ReactNode;
}

function triggerHaptic(ms = 12): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // ignore unsupported or blocked vibration calls
    }
  }
}

const BrakeStopGlyph: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" />
    <rect x="8.5" y="8.5" width="7" height="7" rx="1" fill="currentColor" stroke="none" />
  </svg>
);

const TouchHoldButton: React.FC<HoldButtonProps> = ({
  label,
  ariaLabel,
  active,
  onHoldChange,
  className = '',
  children,
}) => {
  const activePointerId = useRef<number | null>(null);

  const release = (e?: React.PointerEvent<HTMLButtonElement>) => {
    if (e && activePointerId.current !== null && e.pointerId !== activePointerId.current) {
      return;
    }
    if (activePointerId.current !== null) {
      activePointerId.current = null;
      onHoldChange(false);
    }
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={active}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        activePointerId.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore pointer capture issues in unsupported environments
        }
        triggerHaptic(10);
        onHoldChange(true);
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        release(e);
      }}
      onPointerCancel={(e) => release(e)}
      onLostPointerCapture={() => {
        if (activePointerId.current !== null) {
          activePointerId.current = null;
          onHoldChange(false);
        }
      }}
      className={`touch-none select-none flex flex-col items-center justify-center rounded-2xl border transition-transform active:scale-95 ${className}`}
    >
      {children}
      <span className="mt-0.5 text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
        {label}
      </span>
    </button>
  );
};

interface BrassSteeringPadProps {
  visible: boolean;
  releaseNonce: number;
  onSteerChange: (value: number) => void;
}

const BrassSteeringPad: React.FC<BrassSteeringPadProps> = ({
  visible,
  releaseNonce,
  onSteerChange,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const fullLockHapticFired = useRef<boolean>(false);
  const onSteerChangeRef = useRef(onSteerChange);
  onSteerChangeRef.current = onSteerChange;
  const [steerVal, setSteerVal] = useState<number>(0);

  useEffect(() => {
    activePointerId.current = null;
    fullLockHapticFired.current = false;
    setSteerVal(0);
    onSteerChangeRef.current(0);
  }, [visible, releaseNonce]);

  const computeSteerFromClientX = (clientX: number): number => {
    const el = padRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 1) return 0;
    const halfSpan = Math.max(24, rect.width * 0.42);
    const raw = (clientX - (rect.left + rect.width * 0.5)) / halfSpan;
    const clamped = Math.max(-1, Math.min(1, raw));
    const deadzone = 0.05;
    if (Math.abs(clamped) <= deadzone) return 0;
    const sign = clamped > 0 ? 1 : -1;
    return sign * ((Math.abs(clamped) - deadzone) / (1 - deadzone));
  };

  const applySteer = (nextVal: number) => {
    const rounded = Math.round(nextVal * 1000) / 1000;
    setSteerVal(rounded);
    onSteerChangeRef.current(rounded);
    const atLock = Math.abs(rounded) >= 0.96;
    if (atLock && !fullLockHapticFired.current) {
      fullLockHapticFired.current = true;
      triggerHaptic(14);
    } else if (!atLock) {
      fullLockHapticFired.current = false;
    }
  };

  const releasePointer = (pointerId?: number) => {
    if (pointerId !== undefined && activePointerId.current !== null && pointerId !== activePointerId.current) {
      return;
    }
    if (activePointerId.current !== null || steerVal !== 0) {
      activePointerId.current = null;
      fullLockHapticFired.current = false;
      setSteerVal(0);
      onSteerChangeRef.current(0);
    }
  };

  // Brass quadrant geometry inside 152x68 viewBox
  const arcCx = 76;
  const arcCy = 86;
  const arcR = 66;
  const maxTheta = 1.06; // ~60.7 deg each side (span ~ 115px chord)
  const theta = steerVal * maxTheta;
  const knobX = arcCx + arcR * Math.sin(theta);
  const knobY = arcCy - arcR * Math.cos(theta);
  const active = activePointerId.current !== null;

  return (
    <div
      ref={padRef}
      data-testid="brass-steer-pad"
      role="slider"
      aria-label="Brass arc steering wheel"
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={Math.round(steerVal * 100) / 100}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (activePointerId.current !== null) return;
        activePointerId.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore pointer capture issues in synthetic/unsupported environments
        }
        triggerHaptic(8);
        applySteer(computeSteerFromClientX(e.clientX));
      }}
      onPointerMove={(e) => {
        if (activePointerId.current !== e.pointerId) return;
        e.preventDefault();
        applySteer(computeSteerFromClientX(e.clientX));
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        releasePointer(e.pointerId);
      }}
      onPointerCancel={(e) => {
        releasePointer(e.pointerId);
      }}
      onLostPointerCapture={() => {
        releasePointer();
      }}
      className={`touch-none select-none relative flex h-[66px] w-[148px] sm:w-[154px] items-center justify-center rounded-2xl border shadow-xl transition-colors cursor-grab active:cursor-grabbing ${
        active
          ? 'border-[#D4A656] bg-[#211b12]'
          : 'border-[#D4A656]/45 bg-[#191612]'
      }`}
    >
      <svg
        viewBox="0 0 152 68"
        className="pointer-events-none h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {/* Outer & inner brass steering quadrant rim */}
        <path
          d="M 18 54 A 66 66 0 0 1 134 54"
          fill="none"
          stroke="rgba(212, 166, 86, 0.25)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 18 54 A 66 66 0 0 1 134 54"
          fill="none"
          stroke="#D4A656"
          strokeOpacity={active ? '0.95' : '0.68'}
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        {/* Brass quadrant calibration ticks (-1, -0.5, 0, +0.5, +1) */}
        {[-1, -0.5, 0, 0.5, 1].map((mark) => {
          const a = mark * maxTheta;
          const x1 = arcCx + (arcR - 8) * Math.sin(a);
          const y1 = arcCy - (arcR - 8) * Math.cos(a);
          const x2 = arcCx + (arcR + 7) * Math.sin(a);
          const y2 = arcCy - (arcR + 7) * Math.cos(a);
          return (
            <line
              key={mark}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={mark === 0 ? '#F6F1E7' : '#E8C073'}
              strokeWidth={mark === 0 ? 2 : 1.3}
              strokeOpacity={mark === 0 ? 0.85 : 0.6}
              strokeLinecap="round"
            />
          );
        })}

        {/* Spoken column guide from steering hub toward active thumb knob */}
        <line
          x1={arcCx}
          y1={72}
          x2={knobX}
          y2={knobY}
          stroke="#D4A656"
          strokeOpacity="0.45"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Thumb-sized brass steering medallion */}
        <circle
          cx={knobX}
          cy={knobY}
          r="13.5"
          fill={active ? '#f0ca7d' : '#D4A656'}
          stroke="#161411"
          strokeWidth="2.2"
        />
        <circle
          cx={knobX}
          cy={knobY}
          r="6"
          fill="#261f15"
          stroke="#F6F1E7"
          strokeOpacity="0.7"
          strokeWidth="1.2"
        />
      </svg>

      {/* Left / Right orientation markers + quiet label */}
      <span className="pointer-events-none absolute left-2 top-1.5 text-[10px] font-bold text-[#CFC5B4]">
        ◀
      </span>
      <span className="pointer-events-none absolute right-2 top-1.5 text-[10px] font-bold text-[#CFC5B4]">
        ▶
      </span>
      <span className="pointer-events-none absolute bottom-1 text-[9.5px] font-semibold tracking-wider uppercase text-[#E8C073]/90">
        {Math.abs(steerVal) < 0.04 ? 'Steer' : `${steerVal < 0 ? 'L' : 'R'} ${Math.round(Math.abs(steerVal) * 100)}%`}
      </span>
    </div>
  );
};

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  visible,
  layoutMode,
  releaseNonce = 0,
  telemetry,
  controlMode,
  steerMode = 'pad',
  passengerHud,
  onTouchChange,
  onSteerAnalogChange,
  onHorn,
  onPassengerAction,
  onToggleIgnition,
  onCrankEngine,
  onHandbrakeCycle,
  onHandThrottleStep,
  onSparkAdvanceStep,
}) => {
  const [held, setHeld] = useState<Omit<TouchDrivingState, 'steerAnalog'>>({
    steerLeft: false,
    steerRight: false,
    drive: false,
    brake: false,
    reverse: false,
  });

  useEffect(() => {
    setHeld({
      steerLeft: false,
      steerRight: false,
      drive: false,
      brake: false,
      reverse: false,
    });
  }, [visible, releaseNonce]);

  if (!visible) return null;

  const setKey = (key: keyof Omit<TouchDrivingState, 'steerAnalog'>, active: boolean) => {
    setHeld((prev) => (prev[key] === active ? prev : { ...prev, [key]: active }));
    onTouchChange(key, active);
  };

  const handbrakeLabel =
    telemetry.handbrakePos > 0.7 ? 'Park' : telemetry.handbrakePos < 0.25 ? 'High' : 'N';

  const authenticLeversNode = controlMode === 'authentic' && (onHandThrottleStep || onSparkAdvanceStep) && (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/15 bg-[#161411]/95 px-2 py-1 text-[10px] text-[#EAE2D3] shadow-lg">
      {onHandThrottleStep && (
        <div className="flex items-center gap-1">
          <span className="text-[#9E9280]">Thr</span>
          <button
            type="button"
            aria-label="Decrease hand throttle"
            onClick={() => {
              triggerHaptic(8);
              onHandThrottleStep(-0.1);
            }}
            className="min-h-[30px] min-w-[28px] rounded bg-white/10 px-1.5 font-bold hover:bg-white/20 cursor-pointer"
          >
            −
          </button>
          <button
            type="button"
            aria-label="Increase hand throttle"
            onClick={() => {
              triggerHaptic(8);
              onHandThrottleStep(0.1);
            }}
            className="min-h-[30px] min-w-[28px] rounded bg-white/10 px-1.5 font-bold hover:bg-white/20 cursor-pointer"
          >
            +
          </button>
        </div>
      )}
      {onSparkAdvanceStep && (
        <div className="flex items-center gap-1 border-l border-white/15 pl-1.5">
          <span className="text-[#9E9280]">Spk</span>
          <button
            type="button"
            aria-label="Retard spark"
            onClick={() => {
              triggerHaptic(8);
              onSparkAdvanceStep(-0.1);
            }}
            className="min-h-[30px] min-w-[28px] rounded bg-white/10 px-1.5 font-bold hover:bg-white/20 cursor-pointer"
          >
            −
          </button>
          <button
            type="button"
            aria-label="Advance spark"
            onClick={() => {
              triggerHaptic(8);
              onSparkAdvanceStep(0.1);
            }}
            className="min-h-[30px] min-w-[28px] rounded bg-white/10 px-1.5 font-bold hover:bg-white/20 cursor-pointer"
          >
            +
          </button>
        </div>
      )}
    </div>
  );

  const leftHandButtons = (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          triggerHaptic(16);
          onHorn();
        }}
        aria-label="Sound brass horn"
        className="min-h-[44px] min-w-[48px] px-3 rounded-xl border border-[#D4A656]/45 bg-[#1a1712] text-[#E8C073] active:bg-[#D4A656] active:text-[#17130E] flex items-center justify-center gap-1.5 shadow-lg cursor-pointer touch-none select-none"
      >
        <Volume2 className="h-4 w-4 shrink-0" />
        <span className="text-xs font-semibold">Horn</span>
      </button>

      {telemetry.engineRunning && (
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            triggerHaptic(12);
            onToggleIgnition();
          }}
          aria-label="Toggle ignition switch"
          className="min-h-[44px] px-2.5 rounded-xl border border-white/20 bg-[#1a1712] text-[#DFD5C5] text-xs font-semibold flex items-center gap-1 shadow-lg cursor-pointer touch-none select-none"
        >
          <Power className="h-3.5 w-3.5 text-[#7ce09e]" />
          <span>Ign</span>
        </button>
      )}
    </div>
  );

  const steerControl =
    steerMode === 'buttons' ? (
      <div className="flex items-center gap-2">
        <TouchHoldButton
          label="Left"
          ariaLabel="Steer left"
          active={held.steerLeft}
          onHoldChange={(v) => setKey('steerLeft', v)}
          className={`min-h-[64px] min-w-[64px] shadow-xl ${
            held.steerLeft
              ? 'border-[#D4A656] bg-[#D4A656] text-[#17130E]'
              : 'border-white/20 bg-[#1b1814] text-[#F4EFE6]'
          }`}
        >
          <ChevronLeft className="h-6 w-6" />
        </TouchHoldButton>

        <TouchHoldButton
          label="Right"
          ariaLabel="Steer right"
          active={held.steerRight}
          onHoldChange={(v) => setKey('steerRight', v)}
          className={`min-h-[64px] min-w-[64px] shadow-xl ${
            held.steerRight
              ? 'border-[#D4A656] bg-[#D4A656] text-[#17130E]'
              : 'border-white/20 bg-[#1b1814] text-[#F4EFE6]'
          }`}
        >
          <ChevronRight className="h-6 w-6" />
        </TouchHoldButton>
      </div>
    ) : (
      <BrassSteeringPad
        visible={visible}
        releaseNonce={releaseNonce}
        onSteerChange={(val) => onSteerAnalogChange?.(val)}
      />
    );

  const rightUtilityButtons = (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {(passengerHud.onboardId !== null || passengerHud.nearbyWaitingId !== null || passengerHud.companyAboard.length > 0) && (
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            triggerHaptic(14);
            onPassengerAction();
          }}
          className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap touch-none select-none ${
            passengerHud.nearbyWaitingId === null
              ? 'border-[#5ec2e6]/70 bg-[#1c3e4d] text-[#b7ebff]'
              : 'border-[#73c991]/75 bg-[#244a31] text-[#b5f2c4]'
          }`}
        >
          {passengerHud.nearbyWaitingId === null ? (
            <>
              <UserMinus className="h-4 w-4 shrink-0" />
              <span>Unload</span>
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4 shrink-0" />
              <span>Board</span>
            </>
          )}
        </button>
      )}

      {!telemetry.engineRunning && (
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            triggerHaptic(18);
            if (telemetry.ignitionOn) onCrankEngine();
            else onToggleIgnition();
          }}
          disabled={telemetry.ignitionOn && telemetry.crankingProgress > 0}
          className="min-h-[44px] px-3 rounded-xl border border-[#D4A656] bg-[#D4A656] text-[#17130E] text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap disabled:opacity-60 touch-none select-none"
        >
          <Power className="h-4 w-4 shrink-0" />
          <span>
            {!telemetry.ignitionOn
              ? 'Ignition'
              : telemetry.crankingProgress > 0
                ? 'Cranking...'
                : 'Crank'}
          </span>
        </button>
      )}

      {controlMode === 'authentic' && (
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            triggerHaptic(12);
            onHandbrakeCycle();
          }}
          aria-label="Cycle Model T handbrake lever between Park, Neutral, and High"
          className="min-h-[44px] px-2.5 rounded-xl border border-white/20 bg-[#1a1712] text-[#EAE2D3] text-xs font-semibold shadow-lg cursor-pointer whitespace-nowrap touch-none select-none"
        >
          Lever: <span className="text-[#E8C073]">{handbrakeLabel}</span>
        </button>
      )}
    </div>
  );

  const pedalButtons = (
    <div className="flex items-end gap-1.5">
      <TouchHoldButton
        label="Rev"
        ariaLabel="Reverse gear"
        active={held.reverse}
        onHoldChange={(v) => setKey('reverse', v)}
        className={`min-h-[56px] min-w-[48px] px-2 shadow-xl ${
          held.reverse
            ? 'border-[#D4A656] bg-[#D4A656] text-[#17130E]'
            : 'border-white/20 bg-[#1b1814] text-[#D8CEBE]'
        }`}
      >
        <RotateCcw className="h-4 w-4" />
      </TouchHoldButton>

      <TouchHoldButton
        label="Brake"
        ariaLabel="Apply brake"
        active={held.brake}
        onHoldChange={(v) => setKey('brake', v)}
        className={`min-h-[64px] min-w-[64px] px-2 shadow-xl ${
          held.brake
            ? 'border-[#E06C5A] bg-[#E06C5A] text-[#17130E]'
            : 'border-[#E06C5A]/65 bg-[#471d18] text-[#f7b9af]'
        }`}
      >
        <BrakeStopGlyph />
      </TouchHoldButton>

      <TouchHoldButton
        label={controlMode === 'authentic' ? 'Low' : 'Drive'}
        ariaLabel={controlMode === 'authentic' ? 'Hold Low pedal' : 'Accelerate forward'}
        active={held.drive}
        onHoldChange={(v) => setKey('drive', v)}
        className={`min-h-[64px] min-w-[64px] px-2 shadow-xl ${
          held.drive
            ? 'border-[#f0ca7d] bg-[#f0ca7d] text-[#17130E]'
            : 'border-[#D4A656]/75 bg-[#D4A656] text-[#17130E]'
        }`}
      >
        <ChevronUp className="h-6 w-6 stroke-[2.5]" />
      </TouchHoldButton>
    </div>
  );

  if (layoutMode === 'portrait-dash') {
    return (
      <section
        data-testid="mobile-touch-dash"
        aria-label="Touch driving controls dash band"
        onContextMenu={(e) => e.preventDefault()}
        className="relative z-20 shrink-0 w-full border-t border-[#D4A656]/35 bg-[#12100d] pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] pl-[max(12px,env(safe-area-inset-left))] pr-[max(12px,env(safe-area-inset-right))] touch-none select-none shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
      >
        <div className="mx-auto flex w-full max-w-3xl items-end justify-between gap-2">
          <div
            data-testid="mobile-touch-left"
            className="flex flex-col items-start gap-2 touch-none select-none"
          >
            {authenticLeversNode}
            {leftHandButtons}
            {steerControl}
          </div>

          <div
            data-testid="mobile-touch-right"
            className="flex flex-col items-end gap-2 touch-none select-none"
          >
            {rightUtilityButtons}
            {pedalButtons}
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      {/* Landscape Corner Anchor Left: Live Hands + Steering */}
      <div
        data-testid="mobile-touch-left"
        className="fixed bottom-[max(10px,env(safe-area-inset-bottom))] left-[max(12px,env(safe-area-inset-left))] z-20 flex flex-col items-start gap-1.5 touch-none select-none"
        onContextMenu={(e) => e.preventDefault()}
      >
        {authenticLeversNode}
        {leftHandButtons}
        {steerControl}
      </div>

      {/* Landscape Corner Anchor Right: Contextual Action + Reverse / Brake / Drive Pedals */}
      <div
        data-testid="mobile-touch-right"
        className="fixed bottom-[max(10px,env(safe-area-inset-bottom))] right-[max(12px,env(safe-area-inset-right))] z-20 flex flex-col items-end gap-1.5 touch-none select-none"
        onContextMenu={(e) => e.preventDefault()}
      >
        {rightUtilityButtons}
        {pedalButtons}
      </div>
    </>
  );
};
