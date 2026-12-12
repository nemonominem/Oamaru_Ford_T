import React from 'react';
import {
  ControlHintRow,
  InputDeviceKind,
  getCameraHintRows,
  getControlSchemeLabel,
  getDeviceDisplayName,
  getDrivingHintRows,
} from '../sim/controlSchemes';
import { ControlMode } from '../sim/types';

export type { InputDeviceKind };

interface ControlsHintOverlayProps {
  visible: boolean;
  fadingOut?: boolean;
  inputDevice: InputDeviceKind;
  controlMode: ControlMode;
  touchControlsEnabled: boolean;
  isPortrait: boolean;
  gyroLookEnabled?: boolean;
  touchSteerMode?: 'pad' | 'buttons';
}

const KeyGlyph: React.FC<{ children: React.ReactNode; compact?: boolean }> = ({
  children,
  compact = false,
}) => (
  <span
    className={`inline-flex items-center justify-center rounded border border-white/20 bg-white/10 font-mono-tabular font-semibold text-[#E8C073] whitespace-nowrap ${
      compact ? 'px-1 py-[1px] text-[9.5px] leading-tight' : 'px-1.5 py-0.5 text-[10.5px] leading-none'
    }`}
  >
    {children}
  </span>
);

interface ControlsGuideCardsProps {
  inputDevice: InputDeviceKind;
  controlMode: ControlMode;
  compact?: boolean;
  isLandscapeTouch?: boolean;
  gyroLookEnabled?: boolean;
  touchSteerMode?: 'pad' | 'buttons';
  showHideHint?: boolean;
  cardClassName?: string;
}

export const ControlsGuideCards: React.FC<ControlsGuideCardsProps> = ({
  inputDevice,
  controlMode,
  compact = false,
  isLandscapeTouch = false,
  gyroLookEnabled = false,
  touchSteerMode = 'pad',
  showHideHint = false,
  cardClassName = '',
}) => {
  const deviceTitle = getDeviceDisplayName(inputDevice);
  const drivingTitle = `${getControlSchemeLabel(controlMode)} · ${deviceTitle}`;
  const cameraTitle = 'View & Camera';

  const drivingRows = getDrivingHintRows(inputDevice, controlMode, compact, touchSteerMode);
  const cameraRows = getCameraHintRows(inputDevice, gyroLookEnabled, compact);

  const renderCard = (testId: string, title: string, rows: ControlHintRow[]) => (
    <section
      key={testId}
      data-testid={testId}
      aria-label={title}
      className={`rounded-xl border border-white/15 bg-[#161411]/92 text-[#F4EFE6] shadow-xl ${
        isLandscapeTouch ? 'px-2 py-1' : compact ? 'px-2 py-1.5' : 'px-3 py-2.5'
      } ${cardClassName}`}
    >
      <div
        className={`flex items-center justify-between gap-2 border-b border-white/10 ${
          isLandscapeTouch ? 'pb-0.5 mb-0.5' : compact ? 'pb-1 mb-1' : 'pb-1.5 mb-1.5'
        }`}
      >
        <span
          className={`font-semibold uppercase tracking-wider text-[#E8C073] ${
            isLandscapeTouch ? 'text-[9px] leading-tight' : compact ? 'text-[9.5px]' : 'text-[10.5px]'
          }`}
        >
          {title}
        </span>
        {showHideHint && !compact && testId === 'controls-hint-camera' && (
          <span className="font-mono-tabular text-[9.5px] text-[#9E9280]">K hides</span>
        )}
      </div>
      <div className={isLandscapeTouch ? 'space-y-0.5' : compact ? 'space-y-1' : 'space-y-1.5'}>
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-1.5">
            <span
              className={`text-[#CFC5B4] truncate ${
                isLandscapeTouch ? 'text-[9px] leading-tight' : compact ? 'text-[9.5px]' : 'text-[11px]'
              }`}
            >
              {row.label}
            </span>
            <span className="flex flex-wrap items-center justify-end gap-0.5 shrink-0">
              {row.glyphs.map((g, idx) => (
                <KeyGlyph key={`${row.label}-${idx}`} compact={compact}>
                  {g}
                </KeyGlyph>
              ))}
            </span>
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <>
      {renderCard('controls-hint-driving', drivingTitle, drivingRows)}
      {renderCard('controls-hint-camera', cameraTitle, cameraRows)}
    </>
  );
};

export const ControlsHintOverlay: React.FC<ControlsHintOverlayProps> = ({
  visible,
  fadingOut = false,
  inputDevice,
  controlMode,
  touchControlsEnabled,
  isPortrait,
  gyroLookEnabled = false,
  touchSteerMode = 'pad',
}) => {
  if (!visible) return null;

  const isPortraitTouch = touchControlsEnabled && isPortrait;
  const isLandscapeTouch = touchControlsEnabled && !isPortrait;
  const compact = touchControlsEnabled;

  const deviceTitle = getDeviceDisplayName(inputDevice);
  const drivingTitle = `${getControlSchemeLabel(controlMode)} · ${deviceTitle}`;
  const cameraTitle = `View & Camera`;

  const drivingRows = getDrivingHintRows(inputDevice, controlMode, compact, touchSteerMode);
  const cameraRows = getCameraHintRows(inputDevice, gyroLookEnabled, compact);

  const renderCard = (
    testId: string,
    title: string,
    rows: ControlHintRow[],
    extraClass: string
  ) => (
    <section
      data-testid={testId}
      aria-label={title}
      className={`pointer-events-none rounded-xl border border-white/15 bg-[#161411]/92 text-[#F4EFE6] shadow-xl ${
        isLandscapeTouch ? 'px-2 py-1' : compact ? 'px-2 py-1.5' : 'px-3 py-2.5'
      } ${extraClass}`}
    >
      <div
        className={`flex items-center justify-between gap-2 border-b border-white/10 ${
          isLandscapeTouch ? 'pb-0.5 mb-0.5' : compact ? 'pb-1 mb-1' : 'pb-1.5 mb-1.5'
        }`}
      >
        <span
          className={`font-semibold uppercase tracking-wider text-[#E8C073] ${
            isLandscapeTouch ? 'text-[9px] leading-tight' : compact ? 'text-[9.5px]' : 'text-[10.5px]'
          }`}
        >
          {title}
        </span>
        {!compact && testId === 'controls-hint-camera' && (
          <span className="font-mono-tabular text-[9.5px] text-[#9E9280]">K hides</span>
        )}
      </div>
      <div className={isLandscapeTouch ? 'space-y-0.5' : compact ? 'space-y-1' : 'space-y-1.5'}>
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-1.5">
            <span
              className={`text-[#CFC5B4] truncate ${
                isLandscapeTouch ? 'text-[9px] leading-tight' : compact ? 'text-[9.5px]' : 'text-[11px]'
              }`}
            >
              {row.label}
            </span>
            <span className="flex flex-wrap items-center justify-end gap-0.5 shrink-0">
              {row.glyphs.map((g, idx) => (
                <KeyGlyph key={`${row.label}-${idx}`} compact={compact}>
                  {g}
                </KeyGlyph>
              ))}
            </span>
          </div>
        ))}
      </div>
    </section>
  );

  const fadeClass = `transition-opacity duration-500 ${fadingOut ? 'opacity-0' : 'opacity-100'}`;

  if (isPortraitTouch) {
    return (
      <div
        data-testid="controls-hint-overlay"
        data-device={inputDevice}
        aria-label="Controls overlay"
        className={`pointer-events-none absolute inset-x-2.5 bottom-[66px] z-[33] flex items-end justify-between gap-2 ${fadeClass}`}
      >
        {renderCard('controls-hint-driving', drivingTitle, drivingRows, 'w-[calc(50%-4px)] max-w-[180px]')}
        {renderCard('controls-hint-camera', cameraTitle, cameraRows, 'w-[calc(50%-4px)] max-w-[180px]')}
      </div>
    );
  }

  if (isLandscapeTouch) {
    return (
      <div
        data-testid="controls-hint-overlay"
        data-device={inputDevice}
        aria-label="Controls overlay"
        className={`pointer-events-none absolute inset-0 z-[33] ${fadeClass}`}
      >
        {renderCard(
          'controls-hint-driving',
          drivingTitle,
          drivingRows,
          'absolute top-[100px] left-[max(12px,env(safe-area-inset-left))] w-[224px]'
        )}
        {renderCard(
          'controls-hint-camera',
          cameraTitle,
          cameraRows,
          'absolute top-[100px] right-[max(12px,env(safe-area-inset-right))] w-[220px]'
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="controls-hint-overlay"
      data-device={inputDevice}
      aria-label="Controls overlay"
      className={`pointer-events-none fixed inset-0 z-[33] ${fadeClass}`}
    >
      {renderCard(
        'controls-hint-driving',
        drivingTitle,
        drivingRows,
        'fixed top-[334px] left-[max(16px,env(safe-area-inset-left))] w-[232px]'
      )}
      {renderCard(
        'controls-hint-camera',
        cameraTitle,
        cameraRows,
        'fixed top-[334px] right-[max(16px,env(safe-area-inset-right))] w-[232px]'
      )}
    </div>
  );
};
