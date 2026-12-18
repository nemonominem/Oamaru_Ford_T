import React, { useEffect, useRef } from 'react';

/** U-031: what the card shows once the car has sunk (built by OamaruViewport from harbourPlunge.ts). */
export interface HarbourGameOverInfo {
  title: string;
  body: string;
  /** Race only: "Retired (in the harbour)". */
  result: string | null;
  /** Surfacing line for whoever was aboard (varied, never repeated back to back). */
  line: string;
  isRace: boolean;
}

interface HarbourGameOverCardProps {
  info: HarbourGameOverInfo;
  /** Free drive: back on the planks a few metres from the edge, facing inland, engine off. */
  onRestartHere?: () => void;
  /** Race: back to the start grid. */
  onRestartGrid?: () => void;
  onMainMenu?: () => void;
}

/**
 * Game over after the harbour (U-031). Keyboard: Enter restarts, M goes to the main menu; first button focused.
 * Every button is at least 44 px tall for touch.
 */
export const HarbourGameOverCard: React.FC<HarbourGameOverCardProps> = ({
  info,
  onRestartHere,
  onRestartGrid,
  onMainMenu,
}) => {
  const firstRef = useRef<HTMLButtonElement>(null);
  const restart = info.isRace ? onRestartGrid : onRestartHere;

  useEffect(() => {
    firstRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' && restart) {
        e.preventDefault();
        e.stopPropagation();
        restart();
      } else if (e.code === 'KeyM' && onMainMenu) {
        e.preventDefault();
        e.stopPropagation();
        onMainMenu();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [restart, onMainMenu]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="harbour-game-over-title"
      data-qa="harbour-game-over"
      className="fixed inset-0 z-[46] flex items-center justify-center bg-black/45 p-3 sm:p-6 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#D4A656]/60 bg-[#171410]/96 text-[#F4EFE6] shadow-2xl overflow-hidden">
        <div className="border-b border-white/10 px-5 py-4">
          <p className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#E8C073]">
            Oamaru Harbour · Sumpter Wharf
          </p>
          <h2 id="harbour-game-over-title" className="font-display text-2xl font-semibold text-[#F6F1E7]">
            {info.title}
          </h2>
          {info.result && (
            <p className="mt-0.5 font-mono-tabular text-xs uppercase tracking-wide text-[#f0a58a]">{info.result}</p>
          )}
        </div>
        <div className="px-5 py-4 space-y-3">
          <p className="text-sm text-[#EAE2D3]">{info.body}</p>
          <p className="text-sm italic text-[#CFC5B4]">{info.line}</p>
        </div>
        <div className="border-t border-white/10 px-5 py-3 flex flex-wrap items-center justify-end gap-2">
          {onMainMenu && (
            <button
              type="button"
              onClick={onMainMenu}
              className="min-h-[44px] rounded-lg border border-white/15 bg-white/8 px-4 py-2 text-sm font-medium text-[#EAE2D3] hover:bg-white/15 transition-colors cursor-pointer"
            >
              Main menu <span className="ml-1 text-[10px] text-[#9E9280]">M</span>
            </button>
          )}
          {restart && (
            <button
              ref={firstRef}
              type="button"
              onClick={restart}
              className="min-h-[44px] rounded-lg bg-[#D4A656] px-4 py-2 text-sm font-semibold text-[#17130E] hover:bg-[#e1b76a] transition-colors cursor-pointer"
            >
              {info.isRace ? 'Restart grid' : 'Restart here'}{' '}
              <span className="ml-1 text-[10px] text-[#5b4a2c]">Enter</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
