import React, { useEffect, useState } from 'react';
import { BookOpen, Car, ExternalLink, Flag, HelpCircle, Pause, Settings, UserCheck, X } from 'lucide-react';
import { ControlMode, TrialMode } from '../sim/types';
import { CONTROL_SCHEME_META, formatControlSchemeSummary } from '../sim/controlSchemes';
import { ControlsGuideCards, InputDeviceKind } from './ControlsHintOverlay';

export const APP_VERSION = 'v1.9.5';
export const GITHUB_REPO_URL = 'https://github.com/nemonominem/Oamaru_Ford_T';

interface StartShieldModalProps {
  open: boolean;
  helpOpen?: boolean;
  hasStartedOnce: boolean;
  trialMode: TrialMode;
  onStart: (mode?: TrialMode, options?: { startArthurTour?: boolean }) => void;
  onOpenSettings: () => void;
  onOpenHelp: (anchor?: string) => void;
  inputDevice?: InputDeviceKind;
  controlMode?: ControlMode;
  touchControlsEnabled?: boolean;
  touchSteerMode?: 'pad' | 'buttons';
  gyroLookEnabled?: boolean;
}

export const StartShieldModal: React.FC<StartShieldModalProps> = ({
  open,
  helpOpen = false,
  hasStartedOnce,
  trialMode,
  onStart,
  onOpenSettings,
  onOpenHelp,
  inputDevice = 'keyboard',
  controlMode = 'standard',
  touchControlsEnabled = false,
  touchSteerMode = 'pad',
  gyroLookEnabled = false,
}) => {
  const [showHowToDrive, setShowHowToDrive] = useState(false);
  const [helpDevice, setHelpDevice] = useState<InputDeviceKind>(
    touchControlsEnabled ? 'touch' : inputDevice
  );
  const [helpControlMode, setHelpControlMode] = useState<ControlMode>(controlMode);

  useEffect(() => {
    if (!open) {
      setShowHowToDrive(false);
    } else {
      setHelpDevice(touchControlsEnabled ? 'touch' : inputDevice);
      setHelpControlMode(controlMode);
    }
  }, [open, touchControlsEnabled, inputDevice, controlMode]);

  useEffect(() => {
    if (!open || helpOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape' && !e.repeat) {
        e.preventDefault();
        if (showHowToDrive) {
          setShowHowToDrive(false);
        } else {
          onOpenSettings();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, helpOpen, showHowToDrive, onOpenSettings]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-shield-title"
      data-testid="start-shield-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d0c0a]/78 p-2.5 sm:p-4"
    >
      <div className="flex max-h-[92vh] w-[min(620px,96vw)] flex-col overflow-hidden rounded-2xl border border-[#D4A656]/40 bg-[#161411] text-[#F4EFE6] shadow-2xl">
        {/* Top Heritage Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 pt-4 pb-3.5 sm:px-6 sm:pt-6 sm:pb-5">
          <div>
            <p className="font-mono-tabular text-[11px] sm:text-xs text-[#E8C073]">
              Version {APP_VERSION} <span aria-hidden="true">·</span> Gilles DEMANEUF &amp; AIStudio
            </p>
            <h1
              id="start-shield-title"
              className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#F6F1E7] sm:mt-1.5 sm:text-4xl"
            >
              {showHowToDrive ? 'How to Drive' : 'Oamaru, 1914'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#CFC5B4]">
              {showHowToDrive
                ? '1914 Ford Model T controls, cameras & starting sequence'
                : 'Ford Model T Touring Driving Simulation across the Victorian Whitestone Precinct'}
            </p>
          </div>

          {(showHowToDrive || hasStartedOnce) && (
            <button
              type="button"
              onClick={() => {
                if (showHowToDrive) setShowHowToDrive(false);
                else onStart();
              }}
              aria-label={
                showHowToDrive ? 'Close driving instructions' : 'Close main menu and return to driving'
              }
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg p-1.5 text-[#B7AB98] hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {showHowToDrive ? (
          <div
            data-testid="start-how-to-drive-panel"
            className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Input device"
                className="flex items-center gap-1 rounded-lg bg-white/6 p-1"
              >
                {(
                  [
                    { id: 'keyboard', label: 'Keyboard' },
                    { id: 'touch', label: 'Touch' },
                    { id: 'gamepad', label: 'Gamepad' },
                  ] as const
                ).map((dev) => (
                  <button
                    key={dev.id}
                    type="button"
                    onClick={() => setHelpDevice(dev.id)}
                    className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      helpDevice === dev.id
                        ? 'bg-[#D4A656] text-[#17130E] font-semibold'
                        : 'text-[#CFC5B4] hover:text-white'
                    }`}
                  >
                    {dev.label}
                  </button>
                ))}
              </div>

              <div
                role="group"
                aria-label="Driving mode"
                className="flex items-center gap-1 rounded-lg bg-white/6 p-1"
              >
                {(
                  [
                    { id: 'standard', label: CONTROL_SCHEME_META.standard.label },
                    { id: 'authentic', label: CONTROL_SCHEME_META.authentic.label },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setHelpControlMode(m.id)}
                    className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      helpControlMode === m.id
                        ? 'bg-[#D4A656] text-[#17130E] font-semibold'
                        : 'text-[#CFC5B4] hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <p data-testid="start-scheme-summary" className="text-xs text-[#CFC5B4]">
              <strong className="text-[#E8C073]">
                {CONTROL_SCHEME_META[helpControlMode].label}:
              </strong>{' '}
              {formatControlSchemeSummary(helpControlMode, helpDevice, { touchSteerMode })}
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <ControlsGuideCards
                inputDevice={helpDevice}
                controlMode={helpControlMode}
                compact={false}
                gyroLookEnabled={gyroLookEnabled}
                touchSteerMode={touchSteerMode}
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
              <span className="text-xs text-[#9E9280]">
                Switch modes, weather &amp; full key reference anytime in Pause (Esc).
              </span>
              <button
                type="button"
                data-testid="start-how-to-drive-close"
                onClick={() => setShowHowToDrive(false)}
                className="min-h-[44px] min-w-[88px] rounded-xl bg-[#D4A656] px-4 py-2 text-xs sm:text-sm font-semibold text-[#17130E] hover:bg-[#e1b76a] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          /* Concise Body & Three Direct Choices */
          <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-5">
            <p className="text-sm leading-relaxed text-[#DFD5C5]">
              Take the wheel of a 1914 Ford Model T Touring along Harbour, Thames, Itchen, and Severn
              streets. Choose how to begin—all driving modes, weather presets, and heritage guides are
              always at hand.
            </p>

            <div className="grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                data-testid="start-learn-arthur"
                onClick={() => onStart('pre-race', { startArthurTour: true })}
                className="min-h-[76px] flex flex-col items-start justify-between gap-1.5 rounded-xl bg-[#D4A656] px-4 py-3 text-left text-[#17130E] hover:bg-[#e1b76a] transition-colors cursor-pointer shadow-lg"
              >
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <UserCheck className="h-4 w-4 shrink-0" />
                  <span>Learn with Arthur</span>
                </span>
                <span className="text-[11px] leading-snug text-[#2e2416]">
                  Ride shotgun for a Model T startup &amp; gossip lap before handover.
                </span>
              </button>

              <button
                type="button"
                data-testid="start-free-drive"
                onClick={() => onStart('pre-race', { startArthurTour: false })}
                className={`min-h-[76px] flex flex-col items-start justify-between gap-1.5 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                  hasStartedOnce && trialMode === 'pre-race'
                    ? 'border-[#D4A656]/70 bg-[#D4A656]/18 text-[#F6F1E7]'
                    : 'border-white/15 bg-white/7 text-[#F6F1E7] hover:bg-white/14'
                }`}
              >
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <Car className="h-4 w-4 text-[#E8C073] shrink-0" />
                  <span>Free drive</span>
                </span>
                <span className="text-[11px] leading-snug text-[#CFC5B4]">
                  Take the wheel straight away across open 1914 Oamaru streets.
                </span>
              </button>

              <button
                type="button"
                data-testid="start-race"
                onClick={() => onStart('race')}
                className={`min-h-[76px] flex flex-col items-start justify-between gap-1.5 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                  hasStartedOnce && trialMode === 'race'
                    ? 'border-[#D4A656]/70 bg-[#D4A656]/18 text-[#F6F1E7]'
                    : 'border-[#D4A656]/45 bg-[#D4A656]/12 text-[#F6F1E7] hover:bg-[#D4A656]/22'
                }`}
              >
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[#E8C073]">
                  <Flag className="h-4 w-4 shrink-0" />
                  <span>Race</span>
                </span>
                <span className="text-[11px] leading-snug text-[#CFC5B4]">
                  Oamaru Motor Carnival, 1914 — 11 entrants on council-closed streets.
                </span>
              </button>
            </div>

            <p
              data-testid="start-pause-hint"
              className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-white/4 px-3.5 py-2.5 text-sm text-[#DFD5C5]"
            >
              {touchControlsEnabled ? (
                <>
                  <span>Tap the top-left</span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-xs font-semibold text-[#E8C073]">
                    <Pause className="h-3 w-3" />
                    <span>Pause</span>
                  </span>
                  <span>button at any time for Pause &amp; Settings.</span>
                </>
              ) : (
                <>
                  <span>Press</span>
                  <kbd className="inline-flex items-center rounded-md border border-[#D4A656]/50 bg-[#231f1a] px-2 py-0.5 font-mono-tabular text-xs font-semibold text-[#E8C073] shadow-sm">
                    Esc
                  </kbd>
                  <span>at any time for Pause &amp; Settings.</span>
                </>
              )}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="start-how-to-drive"
                  onClick={() => setShowHowToDrive(true)}
                  className="min-h-[44px] flex items-center gap-2 rounded-xl border border-[#D4A656]/45 bg-white/7 px-4 py-2 text-xs sm:text-sm font-semibold text-[#F6F1E7] hover:bg-white/14 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookOpen className="h-4 w-4 text-[#E8C073] shrink-0" />
                  <span>How to drive</span>
                </button>

                <button
                  type="button"
                  data-testid="start-settings-button"
                  onClick={onOpenSettings}
                  className="min-h-[44px] flex items-center gap-2 rounded-xl border border-white/18 bg-white/7 px-4 py-2 text-xs sm:text-sm font-semibold text-[#F6F1E7] hover:bg-white/14 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Settings className="h-4 w-4 text-[#E8C073] shrink-0" />
                  <span>Settings</span>
                </button>

                <button
                  type="button"
                  data-testid="start-help-button"
                  onClick={() => onOpenHelp('getting-started')}
                  className="min-h-[44px] flex items-center gap-2 rounded-xl border border-white/18 bg-white/7 px-4 py-2 text-xs sm:text-sm font-semibold text-[#F6F1E7] hover:bg-white/14 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <HelpCircle className="h-4 w-4 text-[#E8C073] shrink-0" />
                  <span>Help</span>
                </button>
              </div>

              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] flex items-center gap-1 px-2 text-xs font-medium text-[#E8C073] hover:text-[#f5d896] underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                <span>GitHub</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

