import type { ControlMode } from './types';

export type InputDeviceKind = 'keyboard' | 'gamepad' | 'touch';

export interface ControlBindingEntry {
  action: string;
  glyphs: string[];
  summaryText: string;
}

export interface ControlHintRow {
  label: string;
  glyphs: string[];
}

export interface ControlSchemeDescriptor {
  id: ControlMode;
  label: string;
  tagline: string;
}

export const CONTROL_SCHEME_META: Record<ControlMode, ControlSchemeDescriptor> = {
  standard: {
    id: 'standard',
    label: 'Simple',
    tagline: 'Automatic Low/High shifting with direct forward, brake, and reverse controls.',
  },
  authentic: {
    id: 'authentic',
    label: 'Authentic 1914',
    tagline: 'Original Ford Model T three-pedal planetary transmission, hand lever, throttle, and spark.',
  },
};

export interface SchemeDescriptionOptions {
  touchSteerMode?: 'pad' | 'buttons';
  gyroLookEnabled?: boolean;
  compact?: boolean;
}

export function getDeviceDisplayName(device: InputDeviceKind): string {
  if (device === 'gamepad') return 'Gamepad';
  if (device === 'touch') return 'Touch';
  return 'Keyboard';
}

export function getControlSchemeLabel(mode: ControlMode): string {
  return CONTROL_SCHEME_META[mode].label;
}

/**
 * Single authoritative source of driving bindings per (controlMode, inputDevice).
 * Every description line and HUD hint card is generated from these entries.
 */
export function getDrivingBindings(
  controlMode: ControlMode,
  inputDevice: InputDeviceKind,
  options: SchemeDescriptionOptions = {}
): ControlBindingEntry[] {
  const touchSteerMode = options.touchSteerMode ?? 'pad';

  if (inputDevice === 'touch') {
    const steerGlyphs = touchSteerMode === 'buttons' ? ['◀ Left', '▶ Right'] : ['Brass Arc'];
    const steerSummary =
      touchSteerMode === 'buttons' ? 'Left / Right buttons steer' : 'Brass Arc pad steers';

    if (controlMode === 'authentic') {
      return [
        { action: 'Low', glyphs: ['▲ Low'], summaryText: 'Low pedal engages 1st' },
        { action: 'Rev', glyphs: ['↺ Rev'], summaryText: 'Rev pedal backs up' },
        { action: 'Brake', glyphs: ['■ Brake'], summaryText: 'Brake pedal slows rear wheels' },
        { action: 'Lever', glyphs: ['Lever'], summaryText: 'Lever button cycles Park / Neutral / High' },
        { action: 'Levers', glyphs: ['Thr −/+', 'Spk −/+'], summaryText: 'Thr & Spk sliders set engine speed & spark' },
        { action: 'Steer', glyphs: steerGlyphs, summaryText: steerSummary },
      ];
    }

    return [
      { action: 'Drive', glyphs: ['▲ Drive'], summaryText: 'Drive button accelerates' },
      { action: 'Brake', glyphs: ['■ Brake'], summaryText: 'Brake button slows or reverses' },
      { action: 'Rev', glyphs: ['↺ Rev'], summaryText: 'Rev button reverses' },
      { action: 'Steer', glyphs: steerGlyphs, summaryText: steerSummary },
    ];
  }

  if (inputDevice === 'gamepad') {
    if (controlMode === 'authentic') {
      return [
        { action: 'Steer', glyphs: ['L-Stick'], summaryText: 'Left stick steers' },
        { action: 'Low', glyphs: ['A'], summaryText: 'A low pedal' },
        { action: 'Rev', glyphs: ['B'], summaryText: 'B reverse pedal' },
        { action: 'Brake', glyphs: ['LT'], summaryText: 'LT brake pedal' },
        { action: 'Lever', glyphs: ['RB'], summaryText: 'RB hand lever (park, neutral, high)' },
        { action: 'Throttle', glyphs: ['RT'], summaryText: 'RT hand throttle' },
      ];
    }
    return [
      { action: 'Steer', glyphs: ['L-Stick'], summaryText: 'Left stick steers' },
      { action: 'Throttle', glyphs: ['RT'], summaryText: 'RT accelerates' },
      { action: 'Brake', glyphs: ['LT'], summaryText: 'LT brakes or reverses' },
      { action: 'Rev', glyphs: ['B'], summaryText: 'B reverses' },
      { action: 'Park', glyphs: ['A'], summaryText: 'A park brake' },
    ];
  }

  // Keyboard bindings (must stay 1:1 with App.tsx syncKeysToControls / onKeyDown)
  if (controlMode === 'authentic') {
    return [
      { action: 'Low', glyphs: ['Shift'], summaryText: 'Shift low pedal' },
      { action: 'Rev', glyphs: ['X'], summaryText: 'X reverse pedal' },
      { action: 'Brake', glyphs: ['S', 'Down'], summaryText: 'S / Down brake pedal' },
      { action: 'Lever', glyphs: ['Space'], summaryText: 'Space hand lever (park, neutral, high)' },
      { action: 'Spark', glyphs: ['Q', 'E'], summaryText: 'Q / E spark advance' },
      { action: 'Throttle', glyphs: ['W', 'Up'], summaryText: 'W / Up hand throttle' },
      { action: 'Steer', glyphs: ['A', 'D', '◀', '▶'], summaryText: 'A D / Left Right steer' },
    ];
  }

  return [
    { action: 'Accelerate', glyphs: ['W', 'Up'], summaryText: 'W / Up accelerate' },
    { action: 'Brake / Rev', glyphs: ['S', 'Down'], summaryText: 'S / Down brake and reverse' },
    { action: 'Reverse', glyphs: ['X'], summaryText: 'X reverse' },
    { action: 'Steer', glyphs: ['A', 'D', '◀', '▶'], summaryText: 'A D / Left Right steer' },
    { action: 'Park', glyphs: ['Space'], summaryText: 'Space handbrake' },
  ];
}

/**
 * Generates a single-line plain-language summary directly from the active device's bindings.
 */
export function formatControlSchemeSummary(
  controlMode: ControlMode,
  inputDevice: InputDeviceKind,
  options: SchemeDescriptionOptions = {}
): string {
  const bindings = getDrivingBindings(controlMode, inputDevice, options);
  const parts = bindings.map((b) => b.summaryText);
  if (controlMode === 'standard') {
    return `${parts.join(', ')}; gears shift automatically.`;
  }
  return `${parts.join(', ')}.`;
}

export function getDrivingHintRows(
  inputDevice: InputDeviceKind,
  controlMode: ControlMode,
  compact: boolean,
  touchSteerMode: 'pad' | 'buttons'
): ControlHintRow[] {
  const b = getDrivingBindings(controlMode, inputDevice, { touchSteerMode, compact });
  if (inputDevice === 'touch') {
    const steerGlyphs = b.find((x) => x.action === 'Steer')?.glyphs ?? ['Brass Arc'];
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
            { label: 'Steer', glyphs: steerGlyphs },
            { label: 'Horn / Start', glyphs: ['Horn', 'Ign', 'Crank'] },
          ];
    }
    return compact
      ? [
          { label: 'Steer', glyphs: steerGlyphs },
          { label: 'Drive / Brk', glyphs: ['▲ Drive', '■ Brake'] },
          { label: 'Rev / Eng', glyphs: ['↺ Rev', 'Horn', 'Ign'] },
        ]
      : [
          { label: 'Steer', glyphs: steerGlyphs },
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
            { label: 'Levers / Horn', glyphs: ['RB Lever', 'Y Horn', 'X Ign'] },
          ]
        : [
            { label: 'Steer', glyphs: ['L-Stick'] },
            { label: 'Low / Brake / Rev', glyphs: ['A', 'LT', 'B'] },
            { label: 'Lever / Throttle', glyphs: ['RB', 'RT'] },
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
          { label: 'Steer', glyphs: b.find((x) => x.action === 'Steer')?.glyphs ?? ['A', 'D', '◀', '▶'] },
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
        { label: 'Steer', glyphs: b.find((x) => x.action === 'Steer')?.glyphs ?? ['A', 'D', '◀', '▶'] },
        { label: 'Accel / Brake', glyphs: ['W', 'S'] },
        { label: 'Reverse / Park', glyphs: ['X', 'Space'] },
        { label: 'Horn / Ign / Crank', glyphs: ['H', 'I', 'C'] },
      ];
}

export function getCameraHintRows(
  inputDevice: InputDeviceKind,
  gyroLookEnabled: boolean,
  compact: boolean
): ControlHintRow[] {
  if (inputDevice === 'touch') {
    return compact
      ? [
          { label: 'Look', glyphs: [gyroLookEnabled ? 'Gyro / Drag' : 'Drag Sky'] },
          { label: 'Views 1–4', glyphs: ['Pause → Camera'] },
          { label: 'Map / Hide', glyphs: ['Map', 'Pause'] },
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
          { label: 'Postcard / Pause', glyphs: ['Share', 'Menu'] },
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
        { label: 'Head-Look', glyphs: ['RMB Drag', 'Alt Drag', 'G'] },
        { label: 'Back / Recentre', glyphs: ['B', 'Z'] },
        { label: 'Card / Hide / Pause', glyphs: ['F2', 'K', 'Esc'] },
      ];
}
