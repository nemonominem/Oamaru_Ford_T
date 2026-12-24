import React, { useRef } from 'react';

/**
 * The one tab strip of the game's interface (C-149). Every place where the player switches between pages of the
 * same panel uses this component, so the look and the keys are decided here and nowhere else.
 *
 * Rule (Gilles's standing rule for tabs): folder tabs. Each tab is a bordered box standing on a baseline; the open
 * tab has the stronger outline and no bottom edge, so it reads as the front folder joined to the page below.
 * The outline is silver-blue; brass stays for buttons that do something (Resume, Close, Race).
 *
 * Buttons that choose a value (weather, quality, camera) are not tabs and do not use this.
 *
 * Held by tools/visual/uishots.mjs (every tab outlined, open tab stronger, baseline, 44 px for a finger, a visible
 * name on a phone, no sideways scroll).
 */

/** All sizes and colours of a tab strip. Change them here only. */
export const FOLDER_TAB_STYLE = {
  /** Baseline the tabs stand on, and the outline of a closed tab. */
  line: 'rgba(200, 214, 229, 0.5)',
  /** Outline of the open tab. */
  openLine: '#DCE7F2',
  closedWidthPx: 1,
  openWidthPx: 2,
  baselineWidthPx: 2,
  closedFill: 'rgba(255, 255, 255, 0.045)',
  closedText: '#CFC5B4',
  openText: '#F2D08A',
  /** Smallest tab a finger can hit (PLATFORM.md touch target). */
  minTouchPx: 44,
} as const;

export interface FolderTabItem<T extends string> {
  id: T;
  label: string;
  /** Short count or note after the label, shown from 640 px up (for example "5" or "2/6"). */
  badge?: string;
  icon?: React.ComponentType<{ className?: string }>;
  testId?: string;
}

interface FolderTabsProps<T extends string> {
  tabs: readonly FolderTabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  testId?: string;
  /**
   * `fill`: the tabs share the full width in equal columns, with the icon above the name below 640 px
   * (page-level strips of four or more). `hug`: each tab is as wide as its name (two or three choices).
   */
  layout?: 'fill' | 'hug';
  /** Colour of the page the open tab joins: the background right under the strip. */
  surface?: string;
  className?: string;
}

export function FolderTabs<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
  testId,
  layout = 'fill',
  surface = '#161411',
  className = '',
}: FolderTabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const S = FOLDER_TAB_STYLE;

  // Left and Right move between tabs and open them, Home and End jump to the ends (the usual keys for a tab strip).
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === active);
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(tabs[next].id);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      data-testid={testId}
      onKeyDown={onKeyDown}
      className={`${layout === 'fill' ? 'grid gap-0.5 sm:gap-1' : 'flex flex-wrap gap-1'} items-end ${className}`}
      style={{
        borderBottom: `${S.baselineWidthPx}px solid ${S.line}`,
        ...(layout === 'fill' ? { gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` } : null),
      }}
    >
      {tabs.map(({ id, label, badge, icon: Icon, testId: tabTestId }) => {
        const open = id === active;
        const side = `${open ? S.openWidthPx : S.closedWidthPx}px solid ${open ? S.openLine : S.line}`;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={open}
            tabIndex={open ? 0 : -1}
            title={label}
            data-testid={tabTestId}
            onClick={() => onChange(id)}
            className={`flex cursor-pointer items-center justify-center rounded-t-lg text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#F2D08A] ${
              layout === 'fill'
                ? 'min-w-0 flex-col gap-0.5 px-[calc(1px+var(--tab-pad))] py-1.5 text-[11px] tracking-tight sm:flex-row sm:gap-1.5 sm:px-[calc(9px+var(--tab-pad))] sm:text-xs sm:tracking-normal'
                : 'min-w-[44px] gap-1.5 px-3 py-1.5 text-xs'
            } font-semibold ${open ? '' : 'hover:brightness-125'}`}
            // One weight for open and closed: a bold open tab would be wider and cut its own name on a phone.
            style={{
              // A closed tab pads by what its thinner outline leaves, so a name has the same room open or closed
              // (on a phone "Passengers" fits to the pixel).
              ...({ '--tab-pad': `${open ? 0 : S.openWidthPx - S.closedWidthPx}px` } as React.CSSProperties),
              // The open tab stands 4 px taller, and every tab reaches 2 px below the strip: the open tab's
              // page-coloured foot covers the baseline there, a closed tab's foot is the baseline itself.
              minHeight: S.minTouchPx + (open ? 4 : 0),
              marginBottom: -S.baselineWidthPx,
              borderTop: side,
              borderLeft: side,
              borderRight: side,
              borderBottom: `${S.baselineWidthPx}px solid ${open ? surface : S.line}`,
              background: open ? surface : S.closedFill,
              color: open ? S.openText : S.closedText,
            }}
          >
            {Icon && <Icon className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />}
            <span data-tab-name className="max-w-full truncate leading-tight">{label}</span>
            {badge && (
              <span className="hidden font-mono-tabular text-[11px] font-medium opacity-80 sm:inline">{badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
