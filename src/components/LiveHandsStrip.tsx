import React from 'react';
import { Power, RotateCw, Volume2 } from 'lucide-react';
import { ControlMode, VehicleState } from '../sim/types';

interface LiveHandsStripProps {
  visible: boolean;
  telemetry: VehicleState;
  controlMode: ControlMode;
  onHorn: () => void;
  onToggleIgnition: () => void;
  onCrankEngine: () => void;
  onHandThrottleChange: (val: number) => void;
  onSparkAdvanceChange: (val: number) => void;
  onHandbrakeLeverChange: (pos: number) => void;
  onPedalPress: (pedal: 'low' | 'reverse' | 'brake', pressed: boolean) => void;
}

export const LiveHandsStrip: React.FC<LiveHandsStripProps> = ({
  visible,
  telemetry,
  controlMode,
  onHorn,
  onToggleIgnition,
  onCrankEngine,
  onHandThrottleChange,
  onSparkAdvanceChange,
  onHandbrakeLeverChange,
  onPedalPress,
}) => {
  if (!visible) return null;

  const isAuthentic = controlMode === 'authentic';
  const leverSlot =
    telemetry.handbrakePos > 0.7 ? 'park' : telemetry.handbrakePos < 0.25 ? 'high' : 'neutral';

  const returnFocusToCanvas = (el?: HTMLElement | null) => {
    el?.blur();
    const canvasEl = document.querySelector('main canvas');
    if (canvasEl instanceof HTMLElement) {
      canvasEl.focus({ preventScroll: true });
    }
  };

  return (
    <div
      data-testid="live-hands-strip"
      aria-label="Live driving hand and pedal controls"
      className="fixed bottom-4 right-4 z-[34] flex flex-col items-end gap-1.5"
    >
      {isAuthentic && (
        <div className="flex flex-col gap-1.5 rounded-xl border border-white/15 bg-[#161411]/92 px-3 py-2 text-[11px] text-[#F4EFE6] shadow-xl backdrop-blur-[2px]">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#CFC5B4]">Throttle</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={telemetry.handThrottle}
                onChange={(e) => onHandThrottleChange(Number(e.target.value))}
                onPointerUp={(e) => returnFocusToCanvas(e.currentTarget)}
                onMouseUp={(e) => returnFocusToCanvas(e.currentTarget)}
                onTouchEnd={(e) => returnFocusToCanvas(e.currentTarget)}
                aria-label="Hand throttle"
                className="w-16 accent-[#D4A656] cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#CFC5B4]">Spark</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={telemetry.sparkAdvance}
                onChange={(e) => onSparkAdvanceChange(Number(e.target.value))}
                onPointerUp={(e) => returnFocusToCanvas(e.currentTarget)}
                onMouseUp={(e) => returnFocusToCanvas(e.currentTarget)}
                onTouchEnd={(e) => returnFocusToCanvas(e.currentTarget)}
                aria-label="Spark advance"
                className="w-16 accent-[#D4A656] cursor-pointer"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1" role="group" aria-label="Handbrake lever">
              {(
                [
                  { id: 'park', label: 'Park', pos: 1.0 },
                  { id: 'neutral', label: 'N', pos: 0.5 },
                  { id: 'high', label: 'High', pos: 0.0 },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => {
                    onHandbrakeLeverChange(item.pos);
                    returnFocusToCanvas(e.currentTarget);
                  }}
                  className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    leverSlot === item.id
                      ? 'bg-[#D4A656] text-[#17130E]'
                      : 'bg-white/8 text-[#CFC5B4] hover:bg-white/15'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'low', label: 'Low (Shift)' },
                  { id: 'reverse', label: 'Rev (X)' },
                  { id: 'brake', label: 'Brk (S)' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onPointerDown={() => onPedalPress(p.id, true)}
                  onPointerUp={(e) => {
                    onPedalPress(p.id, false);
                    returnFocusToCanvas(e.currentTarget);
                  }}
                  onPointerLeave={(e) => {
                    onPedalPress(p.id, false);
                    e.currentTarget.blur();
                  }}
                  onPointerCancel={(e) => {
                    onPedalPress(p.id, false);
                    e.currentTarget.blur();
                  }}
                  className="rounded border border-white/15 bg-white/8 px-2 py-1 text-[11px] font-medium text-[#EAE2D3] active:bg-[#D4A656] active:text-[#17130E] cursor-pointer select-none"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#161411]/92 px-2 py-1.5 text-xs text-[#F4EFE6] shadow-xl backdrop-blur-[2px]">
        <button
          type="button"
          onClick={(e) => {
            onHorn();
            returnFocusToCanvas(e.currentTarget);
          }}
          title="Brass Horn (H)"
          className="flex items-center gap-1 rounded-lg border border-[#D4A656]/40 bg-[#D4A656]/15 px-2.5 py-1 text-[11px] font-semibold text-[#E8C073] hover:bg-[#D4A656]/28 cursor-pointer"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>Horn</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            onToggleIgnition();
            returnFocusToCanvas(e.currentTarget);
          }}
          title="Ignition Switch (I)"
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
            telemetry.ignitionOn
              ? 'border-[#73c991]/55 bg-[#203c2a] text-[#a7edc0]'
              : 'border-white/15 bg-white/8 text-[#CFC5B4] hover:text-white'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          <span>{telemetry.ignitionOn ? 'Ign On' : 'Ign Off'}</span>
        </button>

        {!telemetry.engineRunning && (
          <button
            type="button"
            onClick={(e) => {
              onCrankEngine();
              returnFocusToCanvas(e.currentTarget);
            }}
            disabled={!telemetry.ignitionOn || telemetry.crankingProgress > 0}
            title="Hand-Crank Engine (C)"
            className="flex items-center gap-1 rounded-lg bg-[#D4A656] px-2.5 py-1 text-[11px] font-semibold text-[#17130E] hover:bg-[#e1b76a] disabled:opacity-45 cursor-pointer"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>{telemetry.crankingProgress > 0 ? 'Cranking…' : 'Crank (C)'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
