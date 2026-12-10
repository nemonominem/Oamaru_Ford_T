import React from 'react';
import { ControlMode } from '../sim/types';

export type InputDeviceKind = 'keyboard' | 'gamepad' | 'touch';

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

interface HintRow {
  label: string;
  glyphs: string[];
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

function getDrivingRows(
  inputDevice: InputDeviceKind,
  controlMode: ControlMode,
  compact: boolean,
  touchSteerMode: 'pad' | 'buttons'
): HintRow[] {
  if (inputDevice === 'touch') {
    const steerLabel = touchSteerMode === 'buttons' ? ['◀ Left', '▶ Right'] : ['Brass Arc'];
    if (controlMode === 'authentic') {
      return compact
        ? [
            { label: 'Steer / Eng', glyphs: [touchSteerMode === 'buttons' ? '◀ ▶' : 'Arc', 'Horn', 'Crank'] },
            { label: 'Low / Brk', glyphs: ['▲ Low', '■ Brake'] },
            { label: 'Rev / Lever', glyphs: ['↺ Rev', 'Lever', 'Thr'] },
          ]
        : [
            { label: 'Pedals', glyphs: ['▲ Low', '■ Brake', '↺ Rev'] },
            { label: 'Hand Levers', glyphs: ['Lever', 'Thr −/+', 'Spk −/+'] },
            { label: 'Steer', glyphs: steerLabel },
            { label: 'Horn / Start', glyphs: ['Horn', 'Ign', 'Crank'] },
          ];
    }
    return compact
      ? [
          { label: 'Steer', glyphs: steerLabel },
          { label: 'Drive / Brk', glyphs: ['▲ Drive', '■ Brake'] },
          { label: 'Rev / Eng', glyphs: ['↺ Rev', 'Horn', 'Ign'] },
        ]
      : [
          { label: 'Steer', glyphs: steerLabel },
          { label: 'Drive / Brake', glyphs: ['▲ Drive', '■ Brake'] },
          { label: 'Reverse', glyphs: ['↺ Rev'] },
          { label: 'Horn / Start', glyphs: ['Horn', 'Ign', 'Crank'] },
        ];
  }

  if (inputDevice === 'gamepad') {
    if (controlMode === 'authentic') {
      return compact
        ? [
            { label: 'Steer', glyphs: ['L-Stick'] },
            { label: '3 Pedals', glyphs: ['A Low', 'LT Brk', 'B Rev'] },
            { label: 'Levers / Horn', glyphs: ['RB Park', 'Y Horn', 'X Ign'] },
          ]
        : [
            { label: 'Steer', glyphs: ['L-Stick'] },
            { label: 'Low / Brake / Rev', glyphs: ['A', 'LT', 'B'] },
            { label: 'Park / Throttle', glyphs: ['RB', 'RT'] },
            { label: 'Horn / Crank', glyphs: ['Y Horn', 'X Ign/Crank'] },
          ];
    }
    return compact
      ? [
          { label: 'Steer', glyphs: ['L-Stick'] },
          { label: 'Drive / Brake', glyphs: ['RT', 'LT'] },
          { label: 'Gear / Horn', glyphs: ['B Rev', 'A Park', 'Y Horn'] },
        ]
      : [
          { label: 'Steer', glyphs: ['L-Stick'] },
          { label: 'Throttle / Brake', glyphs: ['RT', 'LT'] },
          { label: 'Reverse / Park', glyphs: ['B', 'A'] },
          { label: 'Horn / Crank', glyphs: ['Y Horn', 'X Ign/Crank'] },
        ];
  }

  // Keyboard
  if (controlMode === 'authentic') {
    return compact
      ? [
          { label: 'Steer', glyphs: ['A', 'D'] },
          { label: '3 Pedals', glyphs: ['Shift Low', 'S Brk', 'X Rev'] },
          { label: 'Levers / Start', glyphs: ['Space', 'Q/E', 'H', 'I/C'] },
        ]
      : [
          { label: 'Steer', glyphs: ['A', 'D', '◀', '▶'] },
          { label: 'Low / Rev / Brake', glyphs: ['Shift', 'X', 'S'] },
          { label: 'Lever / Spark / Thr', glyphs: ['Space', 'Q/E', 'W'] },
          { label: 'Horn / Ign / Crank', glyphs: ['H', 'I', 'C'] },
        ];
  }

  return compact
    ? [
        { label: 'Steer', glyphs: ['A', 'D'] },
        { label: 'Drive / Brake', glyphs: ['W', 'S'] },
        { label: 'Gear / Horn', glyphs: ['X Rev', 'Space', 'H', 'I/C'] },
      ]
    : [
        { label: 'Steer', glyphs: ['A', 'D', '◀', '▶'] },
        { label: 'Throttle / Brake', glyphs: ['W', 'S'] },
        { label: 'Reverse / Park', glyphs: ['X', 'Space'] },
        { label: 'Horn / Ign / Crank', glyphs: ['H', 'I', 'C'] },
      ];
}

function getCameraRows(
  inputDevice: InputDeviceKind,
  gyroLookEnabled: boolean,
  compact: boolean
): HintRow[] {
  if (inputDevice === 'touch') {
    return compact
      ? [
          { label: 'Look', glyphs: [gyroLookEnabled ? 'Gyro / Drag' : 'Drag Sky'] },
          { label: 'Views 1–4', glyphs: ['Pause → Camera'] },
          { label: 'Map / Hide', glyphs: ['Map', 'K'] },
        ]
      : [
          { label: 'Head-Look', glyphs: [gyroLookEnabled ? 'Gyro / Drag' : 'Drag View'] },
          { label: 'Views & Photo', glyphs: ['Pause → Camera'] },
          { label: 'Map & Sheet', glyphs: ['Map', 'Pause'] },
        ];
  }

  if (inputDevice === 'gamepad') {
    return compact
      ? [
          { label: 'Head-Look', glyphs: ['R-Stick'] },
          { label: 'Centre / Back', glyphs: ['R3', 'RB'] },
          { label: 'Views / Pause', glyphs: ['D-Pad 1–4', 'Menu'] },
        ]
      : [
          { label: 'Head-Look', glyphs: ['R-Stick'] },
          { label: 'Recentre / Back', glyphs: ['R3', 'RB'] },
          { label: 'Views 1–4', glyphs: ['D-Pad'] },
          { label: 'Postcard / Pause', glyphs: ['Share / F2', 'Menu'] },
        ];
  }

  return compact
    ? [
        { label: 'Views', glyphs: ['1', '2', '3', '4'] },
        { label: 'Look', glyphs: ['RMB', 'G', 'B', 'Z'] },
        { label: 'Card / Pause', glyphs: ['F2', 'K', 'Esc'] },
      ]
    : [
        { label: 'Views', glyphs: ['1', '2', '3', '4'] },
        { label: 'Head-Look', glyphs: ['RMB Drag', 'G'] },
        { label: 'Back / Recentre', glyphs: ['B', 'Z'] },
        { label: 'Card / Hide / Pause', glyphs: ['F2', 'K', 'Esc'] },
      ];
}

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
  const deviceTitle =
    inputDevice === 'gamepad' ? 'Gamepad' : inputDevice === 'touch' ? 'Touch' : 'Keyboard';
  const drivingTitle =
    controlMode === 'authentic' ? `3-Pedal · ${deviceTitle}` : `Driving · ${deviceTitle}`;
  const cameraTitle = 'View & Camera';

  const drivingRows = getDrivingRows(inputDevice, controlMode, compact, touchSteerMode);
  const cameraRows = getCameraRows(inputDevice, gyroLookEnabled, compact);

  const renderCard = (testId: string, title: string, rows: HintRow[]) => (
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

  const deviceTitle =
    inputDevice === 'gamepad' ? 'Gamepad' : inputDevice === 'touch' ? 'Touch' : 'Keyboard';
  const drivingTitle =
    controlMode === 'authentic' ? `3-Pedal · ${deviceTitle}` : `Driving · ${deviceTitle}`;
  const cameraTitle = `View & Camera`;

  const drivingRows = getDrivingRows(inputDevice, controlMode, compact, touchSteerMode);
  const cameraRows = getCameraRows(inputDevice, gyroLookEnabled, compact);

  const renderCard = (
    testId: string,
    title: string,
    rows: HintRow[],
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
