import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Search,
  X,
} from 'lucide-react';
import {
  CONTROL_SCHEME_META,
  InputDeviceKind,
  getCameraHintRows,
  getDeviceDisplayName,
  getDrivingBindings,
} from '../sim/controlSchemes';
import type { ControlMode } from '../sim/types';
import {
  HELP_TOPICS,
  HELP_TOPICS_BY_ID,
  HelpTopicId,
  ResolvedHelpTarget,
  resolveHelpAnchor,
  searchHelpResults,
} from './helpTopics';
import type { HelpBlock, HelpInline } from './markdown';
import { SETTINGS_HELP_SCHEMA } from './settingsSchema';

export interface HelpOverlayProps {
  open: boolean;
  initialAnchor?: string | null;
  onClose: () => void;
  inputDevice?: InputDeviceKind;
  controlMode?: ControlMode;
  touchSteerMode?: 'pad' | 'buttons';
  gyroLookEnabled?: boolean;
}

const LiveControlsTables: React.FC<{
  defaultDevice: InputDeviceKind;
  defaultControlMode: ControlMode;
  touchSteerMode: 'pad' | 'buttons';
  gyroLookEnabled: boolean;
}> = ({ defaultDevice, defaultControlMode, touchSteerMode, gyroLookEnabled }) => {
  const [device, setDevice] = useState<InputDeviceKind>(defaultDevice);
  const [scheme, setScheme] = useState<ControlMode>(defaultControlMode);

  useEffect(() => {
    setDevice(defaultDevice);
  }, [defaultDevice]);

  useEffect(() => {
    setScheme(defaultControlMode);
  }, [defaultControlMode]);

  const drivingBindings = useMemo(
    () => getDrivingBindings(scheme, device, { touchSteerMode }),
    [scheme, device, touchSteerMode]
  );
  const cameraRows = useMemo(
    () => getCameraHintRows(device, gyroLookEnabled, false),
    [device, gyroLookEnabled]
  );

  return (
    <div
      data-testid="help-live-controls-tables"
      className="my-3 rounded-xl border border-[#D4A656]/30 bg-white/4 p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Binding device" className="flex flex-wrap gap-1.5">
          {(['keyboard', 'touch', 'gamepad'] as const).map((dev) => (
            <button
              key={dev}
              type="button"
              onClick={() => setDevice(dev)}
              className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                device === dev
                  ? 'bg-[#D4A656] text-[#17130E]'
                  : 'border border-white/15 bg-white/6 text-[#DFD5C5] hover:bg-white/12'
              }`}
            >
              {getDeviceDisplayName(dev)}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Driving scheme" className="flex flex-wrap gap-1.5">
          {(['standard', 'authentic'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setScheme(mode)}
              className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                scheme === mode
                  ? 'bg-[#D4A656] text-[#17130E]'
                  : 'border border-white/15 bg-white/6 text-[#DFD5C5] hover:bg-white/12'
              }`}
            >
              {CONTROL_SCHEME_META[mode].label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#12100d]/70 p-2.5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#E8C073]">
            {CONTROL_SCHEME_META[scheme].label} · {getDeviceDisplayName(device)}
          </div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[10.5px] uppercase tracking-wide text-[#9E9280]">
                <th className="py-1 pr-2 font-medium">Action</th>
                <th className="py-1 pr-2 font-medium">Input</th>
                <th className="py-1 font-medium">Effect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-[#DFD5C5]">
              {drivingBindings.map((b) => (
                <tr key={b.action}>
                  <td className="py-1.5 pr-2 font-medium text-[#F6F1E7] whitespace-nowrap">
                    {b.action}
                  </td>
                  <td className="py-1.5 pr-2">
                    <span className="inline-flex flex-wrap gap-1">
                      {b.glyphs.map((g, idx) => (
                        <kbd
                          key={`${b.action}-${idx}`}
                          className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono-tabular text-[10.5px] text-[#E8C073]"
                        >
                          {g}
                        </kbd>
                      ))}
                    </span>
                  </td>
                  <td className="py-1.5 text-[11px] text-[#CFC5B4]">{b.summaryText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#12100d]/70 p-2.5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#E8C073]">
            Cameras &amp; Session · {getDeviceDisplayName(device)}
          </div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[10.5px] uppercase tracking-wide text-[#9E9280]">
                <th className="py-1 pr-2 font-medium">Control</th>
                <th className="py-1 font-medium">Input</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-[#DFD5C5]">
              {cameraRows.map((row) => (
                <tr key={row.label}>
                  <td className="py-1.5 pr-2 text-[#F6F1E7]">{row.label}</td>
                  <td className="py-1.5">
                    <span className="inline-flex flex-wrap gap-1">
                      {row.glyphs.map((g, idx) => (
                        <kbd
                          key={`${row.label}-${idx}`}
                          className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono-tabular text-[10.5px] text-[#E8C073]"
                        >
                          {g}
                        </kbd>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const SettingsDirectoryTable: React.FC<{ onNavigateAnchor: (anchor: string) => void }> = ({
  onNavigateAnchor,
}) => (
  <div
    data-testid="help-settings-directory"
    className="my-3 overflow-x-auto rounded-xl border border-white/12 bg-white/4"
  >
    <table className="w-full text-left text-xs">
      <thead>
        <tr className="border-b border-white/10 bg-white/4 text-[10.5px] uppercase tracking-wider text-[#E8C073]">
          <th className="px-3 py-2 font-semibold">Tab</th>
          <th className="px-3 py-2 font-semibold">Setting</th>
          <th className="px-3 py-2 font-semibold">What it does</th>
          <th className="px-3 py-2 font-semibold text-right">Section</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-white/8 text-[#DFD5C5]">
        {SETTINGS_HELP_SCHEMA.map((entry) => (
          <tr key={entry.id}>
            <td className="px-3 py-2 capitalize text-[#B7AB98] whitespace-nowrap">{entry.tab}</td>
            <td className="px-3 py-2 font-semibold text-[#F6F1E7]">{entry.label}</td>
            <td className="px-3 py-2 text-[#CFC5B4]">{entry.hint}</td>
            <td className="px-3 py-2 text-right">
              <button
                type="button"
                onClick={() => onNavigateAnchor(entry.helpAnchor)}
                className="min-h-[44px] inline-flex items-center rounded-lg border border-[#D4A656]/40 bg-[#D4A656]/14 px-3 py-1 text-[11px] font-semibold text-[#E8C073] hover:bg-[#D4A656]/25 cursor-pointer whitespace-nowrap"
              >
                Open
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const HelpOverlay: React.FC<HelpOverlayProps> = ({
  open,
  initialAnchor,
  onClose,
  inputDevice = 'keyboard',
  controlMode = 'standard',
  touchSteerMode = 'pad',
  gyroLookEnabled = false,
}) => {
  const [history, setHistory] = useState<ResolvedHelpTarget[]>(() => [
    resolveHelpAnchor(initialAnchor),
  ]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllSectionsInTopic, setShowAllSectionsInTopic] = useState(false);
  const [mobileTopicsOpen, setMobileTopicsOpen] = useState(false);
  const [highlightedSection, setHighlightedSection] = useState<string | null>(null);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  const currentTarget = history[historyIdx] ?? {
    topicId: 'getting-started' as HelpTopicId,
    sectionId: null,
  };
  const activeTopic = HELP_TOPICS_BY_ID[currentTarget.topicId] ?? HELP_TOPICS[0];

  useEffect(() => {
    if (!open) return;
    const resolved = resolveHelpAnchor(initialAnchor);
    setHistory([resolved]);
    setHistoryIdx(0);
    setSearchQuery('');
    setShowAllSectionsInTopic(false);
    setMobileTopicsOpen(false);
    setHighlightedSection(resolved.sectionId);
  }, [open, initialAnchor]);

  useEffect(() => {
    setShowAllSectionsInTopic(false);
  }, [searchQuery, currentTarget.topicId]);

  useEffect(() => {
    if (!open) return;
    const targetSection = currentTarget.sectionId;
    setHighlightedSection(targetSection);
    const rafId = window.requestAnimationFrame(() => {
      const container = contentScrollRef.current;
      if (!container) return;
      if (!targetSection) {
        container.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      const el = container.querySelector(
        `[data-help-section="${targetSection.replace(/"/g, '\\"')}"]`
      );
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ block: 'start', behavior: 'auto' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, currentTarget]);

  const searchResults = useMemo(() => searchHelpResults(searchQuery), [searchQuery]);
  const isSearching = searchQuery.trim().length > 0;

  if (!open) return null;

  const activeSearchResult =
    searchResults.find((res) => res.topic.id === activeTopic.id) ?? null;
  const activeMatchedSectionIds =
    isSearching && activeSearchResult && activeSearchResult.matchingSections.length > 0
      ? new Set(activeSearchResult.matchingSections.map((s) => s.sectionId))
      : null;

  const allTopicH2Sections = activeTopic.doc.sections.filter((s) => s.level === 2);
  const visibleSectionPills =
    activeMatchedSectionIds && !showAllSectionsInTopic
      ? allTopicH2Sections.filter((s) => activeMatchedSectionIds.has(s.id))
      : allTopicH2Sections;

  const visibleBlocks =
    activeMatchedSectionIds && !showAllSectionsInTopic
      ? activeTopic.doc.blocks.filter(
          (blk) =>
            (blk.type === 'heading' && blk.level === 1) ||
            (blk.sectionId !== null && activeMatchedSectionIds.has(blk.sectionId))
        )
      : activeTopic.doc.blocks;

  const otherTopicMatches = isSearching
    ? searchResults.filter((res) => res.topic.id !== activeTopic.id)
    : [];

  const navigateToTarget = (next: ResolvedHelpTarget) => {
    const current = history[historyIdx];
    if (current && current.topicId === next.topicId && current.sectionId === next.sectionId) {
      setMobileTopicsOpen(false);
      if (next.sectionId && contentScrollRef.current) {
        const el = contentScrollRef.current.querySelector(
          `[data-help-section="${next.sectionId.replace(/"/g, '\\"')}"]`
        );
        if (el instanceof HTMLElement) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
      return;
    }
    const truncated = history.slice(0, historyIdx + 1);
    const updated = [...truncated, next];
    setHistory(updated);
    setHistoryIdx(updated.length - 1);
    setMobileTopicsOpen(false);
  };

  const navigateToAnchor = (anchor: string) => {
    navigateToTarget(resolveHelpAnchor(anchor, currentTarget.topicId));
  };

  const canGoBack = historyIdx > 0;
  const canGoForward = historyIdx < history.length - 1;

  const renderInlines = (inlines: HelpInline[], keyPrefix: string) =>
    inlines.map((part, idx) => {
      const key = `${keyPrefix}-${idx}`;
      if (part.type === 'strong') {
        return (
          <strong key={key} className="font-semibold text-[#F6F1E7]">
            {part.text}
          </strong>
        );
      }
      if (part.type === 'em') {
        return (
          <em key={key} className="italic text-[#E8DFD0]">
            {part.text}
          </em>
        );
      }
      if (part.type === 'code') {
        return (
          <code
            key={key}
            className="rounded border border-white/15 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-[#E8C073]"
          >
            {part.text}
          </code>
        );
      }
      if (part.type === 'link') {
        return (
          <a
            key={key}
            href={`#${part.href.replace(/^#/, '')}`}
            onClick={(e) => {
              e.preventDefault();
              navigateToAnchor(part.href);
            }}
            className="inline font-semibold text-[#E8C073] underline underline-offset-4 hover:text-[#f5d896] cursor-pointer"
          >
            {part.text}
          </a>
        );
      }
      return <React.Fragment key={key}>{part.text}</React.Fragment>;
    });

  const renderBlock = (block: HelpBlock, idx: number) => {
    const key = `${activeTopic.id}-blk-${idx}`;
    if (block.type === 'token') {
      if (block.token === 'LIVE_CONTROLS_TABLES') {
        return (
          <LiveControlsTables
            key={key}
            defaultDevice={inputDevice}
            defaultControlMode={controlMode}
            touchSteerMode={touchSteerMode}
            gyroLookEnabled={gyroLookEnabled}
          />
        );
      }
      if (block.token === 'SETTINGS_SCHEMA_TABLE') {
        return <SettingsDirectoryTable key={key} onNavigateAnchor={navigateToAnchor} />;
      }
      return null;
    }

    if (block.type === 'heading') {
      const isHighlighted = highlightedSection === block.id;
      const highlightCls = isHighlighted
        ? 'rounded-lg bg-[#D4A656]/12 px-2.5 py-1 -mx-2.5 border-l-2 border-[#D4A656]'
        : '';

      if (block.level === 1) {
        return (
          <h1
            key={key}
            id={`help-sec-${activeTopic.id}-${block.id}`}
            data-help-section={block.id}
            className={`scroll-mt-3 font-display text-xl sm:text-2xl font-semibold text-[#F6F1E7] ${highlightCls}`}
          >
            {renderInlines(block.inlines, key)}
          </h1>
        );
      }
      if (block.level === 2) {
        return (
          <h2
            key={key}
            id={`help-sec-${activeTopic.id}-${block.id}`}
            data-help-section={block.id}
            className={`scroll-mt-3 mt-5 border-b border-white/10 pb-1 text-base font-semibold text-[#E8C073] ${highlightCls}`}
          >
            {renderInlines(block.inlines, key)}
          </h2>
        );
      }
      return (
        <h3
          key={key}
          id={`help-sec-${activeTopic.id}-${block.id}`}
          data-help-section={block.id}
          className={`scroll-mt-3 mt-3 text-sm font-semibold text-[#F6F1E7] ${highlightCls}`}
        >
          {renderInlines(block.inlines, key)}
        </h3>
      );
    }

    if (block.type === 'paragraph') {
      return (
        <p key={key} className="text-xs sm:text-sm leading-relaxed text-[#DFD5C5]">
          {renderInlines(block.inlines, key)}
        </p>
      );
    }

    if (block.type === 'list') {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag
          key={key}
          className={`space-y-1.5 pl-5 text-xs sm:text-sm leading-relaxed text-[#DFD5C5] ${
            block.ordered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`}>{renderInlines(item, `${key}-li-${itemIdx}`)}</li>
          ))}
        </ListTag>
      );
    }

    if (block.type === 'table') {
      return (
        <div key={key} className="overflow-x-auto rounded-xl border border-white/10 bg-white/4">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#E8C073]">
                {block.headers.map((h, hIdx) => (
                  <th key={`${key}-th-${hIdx}`} className="px-3 py-2 font-semibold">
                    {renderInlines(h, `${key}-th-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-[#DFD5C5]">
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td key={`${key}-td-${rIdx}-${cIdx}`} className="px-3 py-2">
                      {renderInlines(cell, `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    return null;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Oamaru 1914 Help Guide"
      data-testid="help-overlay"
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/72 p-2 sm:p-5 backdrop-blur-[3px]"
    >
      <div className="flex h-[min(92dvh,780px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#D4A656]/50 bg-[#161411] text-[#F4EFE6] shadow-2xl">
        {/* Top Bar: Title, History Back/Forward, Close */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#1b1814] px-3 sm:px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="h-4 w-4 text-[#E8C073] shrink-0" />
            <div className="min-w-0">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#E8C073]">
                Help Manual · Paused
              </div>
              <h2 className="font-display text-sm sm:text-base font-semibold text-[#F6F1E7] truncate">
                {activeTopic.navLabel}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="help-back-button"
              aria-label="Back in Help"
              disabled={!canGoBack}
              onClick={() => canGoBack && setHistoryIdx((i) => Math.max(0, i - 1))}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/12 bg-white/5 text-[#DFD5C5] hover:bg-white/12 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="help-forward-button"
              aria-label="Forward in Help"
              disabled={!canGoForward}
              onClick={() =>
                canGoForward && setHistoryIdx((i) => Math.min(history.length - 1, i + 1))
              }
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/12 bg-white/5 text-[#DFD5C5] hover:bg-white/12 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="help-close-button"
              aria-label="Close Help (Esc)"
              onClick={onClose}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#D4A656] px-3 sm:px-4 py-2 text-xs font-semibold text-[#17130E] hover:bg-[#e1b76a] cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </div>

        {/* Search & Mobile Topics Drawer Toggle */}
        <div className="flex items-center gap-2 border-b border-white/10 bg-[#13110e] px-3 sm:px-4 py-2">
          <button
            type="button"
            data-testid="help-mobile-topics-toggle"
            aria-expanded={mobileTopicsOpen}
            aria-controls="help-topics-drawer"
            onClick={() => setMobileTopicsOpen((v) => !v)}
            className="md:hidden flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D4A656]/45 bg-[#D4A656]/15 px-3 py-1.5 text-xs font-semibold text-[#E8C073] cursor-pointer shrink-0"
          >
            <HelpCircle className="h-4 w-4 shrink-0" />
            <span>Topics</span>
            {mobileTopicsOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9E9280]" />
            <input
              type="search"
              data-testid="help-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search help topics, sections & settings…"
              aria-label="Search help topics and sections"
              className="min-h-[44px] w-full rounded-xl border border-white/14 bg-white/6 pl-9 pr-11 text-xs sm:text-sm text-[#F6F1E7] placeholder:text-[#9E9280] focus:border-[#D4A656] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-0 top-0 flex min-h-[44px] min-w-[44px] items-center justify-center text-[#B7AB98] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Main Split Body: Sidebar (md+) / Slide-over Drawer (mobile) + Content */}
        <div className="relative flex flex-1 min-h-0 flex-row overflow-hidden">
          {mobileTopicsOpen && (
            <button
              type="button"
              data-testid="help-topics-backdrop"
              aria-label="Close topics drawer"
              onClick={() => setMobileTopicsOpen(false)}
              className="md:hidden absolute inset-0 z-10 bg-black/60 cursor-pointer"
            />
          )}

          <nav
            id="help-topics-drawer"
            aria-label="Help topics"
            data-testid="help-topics-nav"
            className={`${
              mobileTopicsOpen
                ? 'block absolute inset-y-0 left-0 z-20 w-[min(280px,82vw)] shadow-2xl border-r border-[#D4A656]/35'
                : 'hidden'
            } md:static md:block md:z-auto md:w-64 md:shrink-0 md:border-r md:border-white/10 md:shadow-none bg-[#13110e] overflow-y-auto p-2.5 space-y-1`}
          >
            <div className="md:hidden flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-white/10">
              <span className="px-1 font-mono-tabular text-[10.5px] font-semibold uppercase tracking-wider text-[#E8C073]">
                Help Topics
              </span>
              <button
                type="button"
                aria-label="Close topics drawer"
                onClick={() => setMobileTopicsOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/12 bg-white/6 text-[#DFD5C5] hover:bg-white/14 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {searchResults.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-white/4 p-3 text-xs text-[#B7AB98] space-y-2">
                <p>No help topics or sections matched &ldquo;{searchQuery}&rdquo;.</p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[44px] w-full rounded-lg border border-white/15 bg-white/8 px-3 text-xs font-semibold text-[#E8C073] cursor-pointer"
                >
                  Show all topics
                </button>
              </div>
            ) : (
              searchResults.map(({ topic, matchingSections }) => {
                const isActive = topic.id === activeTopic.id;
                return (
                  <div key={topic.id} className="space-y-1">
                    <button
                      type="button"
                      data-testid={`help-topic-${topic.id}`}
                      onClick={() => navigateToTarget({ topicId: topic.id, sectionId: null })}
                      className={`flex min-h-[44px] w-full flex-col items-start justify-center rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#D4A656] text-[#17130E]'
                          : 'text-[#CFC5B4] hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">{topic.navLabel}</span>
                      {isSearching && (
                        <span
                          className={`mt-0.5 text-[10.5px] leading-snug line-clamp-2 ${
                            isActive ? 'text-[#2e2416]' : 'text-[#9E9280]'
                          }`}
                        >
                          {topic.summary}
                        </span>
                      )}
                    </button>

                    {isSearching && matchingSections.length > 0 && (
                      <div className="pl-3 space-y-1">
                        {matchingSections.map((sec) => {
                          const secSelected =
                            isActive && currentTarget.sectionId === sec.sectionId;
                          return (
                            <button
                              key={`${topic.id}-${sec.sectionId}`}
                              type="button"
                              data-testid={`help-search-section-${topic.id}-${sec.sectionId}`}
                              onClick={() =>
                                navigateToTarget({
                                  topicId: topic.id,
                                  sectionId: sec.sectionId,
                                })
                              }
                              className={`flex min-h-[44px] w-full items-center rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors cursor-pointer ${
                                secSelected
                                  ? 'border-[#D4A656] bg-[#D4A656]/20 text-[#E8C073]'
                                  : 'border-white/10 bg-white/4 text-[#DFD5C5] hover:bg-white/10'
                              }`}
                            >
                              <span className="truncate">§ {sec.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </nav>

          <article
            ref={contentScrollRef}
            data-testid="help-topic-content"
            className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 space-y-3"
          >
            {isSearching && (
              <div
                data-testid="help-search-results-banner"
                className="rounded-xl border border-[#D4A656]/35 bg-[#D4A656]/8 p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#E8C073]">
                    {searchResults.length === 0
                      ? `No topics or sections matched “${searchQuery}”.`
                      : !activeSearchResult
                        ? `No matches in “${activeTopic.navLabel}”. Choose a matching topic or section:`
                        : activeMatchedSectionIds && !showAllSectionsInTopic
                          ? `Filtered to ${activeMatchedSectionIds.size} of ${allTopicH2Sections.length} sections in ${activeTopic.navLabel}.`
                          : `Matched ${searchResults.length} topic${searchResults.length === 1 ? '' : 's'}.`}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeMatchedSectionIds && (
                      <button
                        type="button"
                        data-testid="help-show-all-sections-button"
                        onClick={() => setShowAllSectionsInTopic((prev) => !prev)}
                        className="min-h-[44px] rounded-lg border border-white/15 bg-white/8 px-3 text-xs font-semibold text-[#F4EFE6] hover:bg-white/14 cursor-pointer"
                      >
                        {showAllSectionsInTopic ? 'Filter sections' : 'Show all sections'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="min-h-[44px] rounded-lg border border-[#D4A656]/45 bg-[#D4A656]/15 px-3 text-xs font-semibold text-[#E8C073] hover:bg-[#D4A656]/25 cursor-pointer"
                    >
                      Clear search
                    </button>
                  </div>
                </div>

                {(!activeSearchResult || otherTopicMatches.length > 0) &&
                  searchResults.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {(activeSearchResult ? otherTopicMatches : searchResults).map(
                        ({ topic, matchingSections }) =>
                          matchingSections.length > 0 ? (
                            matchingSections.map((sec) => (
                              <button
                                key={`jump-${topic.id}-${sec.sectionId}`}
                                type="button"
                                onClick={() =>
                                  navigateToTarget({
                                    topicId: topic.id,
                                    sectionId: sec.sectionId,
                                  })
                                }
                                className="min-h-[44px] rounded-lg border border-white/15 bg-[#161411] px-3 py-1 text-left text-xs font-medium text-[#F4EFE6] hover:border-[#D4A656]/60 hover:text-[#E8C073] cursor-pointer"
                              >
                                {topic.navLabel} · {sec.title}
                              </button>
                            ))
                          ) : (
                            <button
                              key={`jump-${topic.id}`}
                              type="button"
                              onClick={() =>
                                navigateToTarget({ topicId: topic.id, sectionId: null })
                              }
                              className="min-h-[44px] rounded-lg border border-white/15 bg-[#161411] px-3 py-1 text-left text-xs font-medium text-[#F4EFE6] hover:border-[#D4A656]/60 hover:text-[#E8C073] cursor-pointer"
                            >
                              {topic.navLabel}
                            </button>
                          )
                      )}
                    </div>
                  )}
              </div>
            )}

            {visibleSectionPills.length > 1 && (
              <div
                data-testid="help-section-pills"
                className="flex flex-wrap gap-1.5 pb-2 border-b border-white/10"
              >
                {visibleSectionPills.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    data-testid={`help-section-pill-${sec.id}`}
                    onClick={() =>
                      navigateToTarget({ topicId: activeTopic.id, sectionId: sec.id })
                    }
                    className={`min-h-[44px] rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                      highlightedSection === sec.id
                        ? 'border-[#D4A656] bg-[#D4A656]/20 text-[#E8C073]'
                        : 'border-white/12 bg-white/5 text-[#CFC5B4] hover:bg-white/10'
                    }`}
                  >
                    {sec.title}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-3 break-words">
              {visibleBlocks.map((block, idx) => renderBlock(block, idx))}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};
