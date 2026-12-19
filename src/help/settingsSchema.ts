export type SettingsHelpTab = 'driving' | 'camera' | 'world' | 'settings';

export type SettingHelpId =
  | 'driving-control-scheme'
  | 'driving-steering-sensitivity'
  | 'driving-touch-controls'
  | 'driving-touch-steer-style'
  | 'camera-view'
  | 'camera-mouse-look'
  | 'camera-gyro-look'
  | 'world-auto-weather'
  | 'world-weather-condition'
  | 'world-time-preset'
  | 'world-time-of-day'
  | 'world-season-date'
  | 'settings-audio'
  | 'settings-quality'
  | 'settings-hud'
  | 'settings-controls-overlay';

export interface SettingHelpEntry {
  readonly id: SettingHelpId;
  readonly tab: SettingsHelpTab;
  readonly label: string;
  readonly hint: string;
  readonly helpAnchor: string;
}

export const SETTINGS_HELP_SCHEMA: readonly SettingHelpEntry[] = [
  {
    id: 'driving-control-scheme',
    tab: 'driving',
    label: 'Control Scheme',
    hint: 'Choose between simplified automatic shifting and authentic three-pedal Model T driving.',
    helpAnchor: 'driving-model-t#control-scheme',
  },
  {
    id: 'driving-steering-sensitivity',
    tab: 'driving',
    label: 'Steering Sensitivity',
    hint: 'Adjust how quickly the front wheels respond to steering input.',
    helpAnchor: 'driving-model-t#steering-sensitivity',
  },
  {
    id: 'driving-touch-controls',
    tab: 'driving',
    label: 'On-Screen Touch Controls',
    hint: 'Show or hide the on-screen steering and pedal controls for touch displays.',
    helpAnchor: 'controls-reference#touch-controls',
  },
  {
    id: 'driving-touch-steer-style',
    tab: 'driving',
    label: 'Touch Steering Style',
    hint: 'Select either a proportional brass arc or left and right steering buttons on touch screens.',
    helpAnchor: 'controls-reference#touch-steering-style',
  },
  {
    id: 'camera-view',
    tab: 'camera',
    label: 'Driving View',
    hint: 'Switch the active driving camera between the driver seat, chase, bonnet, and orbit viewpoints.',
    helpAnchor: 'cameras#live-camera-view',
  },
  {
    id: 'camera-mouse-look',
    tab: 'camera',
    label: 'Mouse Look',
    hint: 'On by default with a mouse: moving it turns your head while driving. Esc frees the pointer; G brings it back.',
    helpAnchor: 'cameras#mouse-look',
  },
  {
    id: 'camera-gyro-look',
    tab: 'camera',
    label: 'Mobile Gyro Head-Look',
    hint: 'Use device motion sensors to turn your head view on supported phones and tablets.',
    helpAnchor: 'cameras#gyro-look',
  },
  {
    id: 'world-auto-weather',
    tab: 'world',
    label: 'Auto Weather',
    hint: 'Allow Otago weather to change with the season or hold your chosen weather steady.',
    helpAnchor: 'world#auto-weather',
  },
  {
    id: 'world-weather-condition',
    tab: 'world',
    label: 'Weather Condition',
    hint: 'Pick sun, cloud, rain, snow, or wind to set sky conditions and road traction.',
    helpAnchor: 'world#weather-condition',
  },
  {
    id: 'world-time-preset',
    tab: 'world',
    label: 'Daylight Preset',
    hint: 'Jump to daylight, dusk, or night lighting, or let time cycle continuously.',
    helpAnchor: 'world#daylight-preset',
  },
  {
    id: 'world-time-of-day',
    tab: 'world',
    label: 'Time of Day',
    hint: 'Set the hour of the clock to move the sun, moon, shadows, and streetlamps.',
    helpAnchor: 'world#time-of-day',
  },
  {
    id: 'world-season-date',
    tab: 'world',
    label: 'Season Date',
    hint: 'Choose the calendar date to adjust Southern Hemisphere sun height and day length.',
    helpAnchor: 'world#season-date',
  },
  {
    id: 'settings-audio',
    tab: 'settings',
    label: 'Audio',
    hint: 'Mute or unmute engine sounds, street ambience, horns, and spoken commentary.',
    helpAnchor: 'settings#audio',
  },
  {
    id: 'settings-quality',
    tab: 'settings',
    label: 'Quality',
    hint: 'Switch between lighter rendering performance and richer shadows and atmosphere.',
    helpAnchor: 'settings#quality',
  },
  {
    id: 'settings-hud',
    tab: 'settings',
    label: 'HUD',
    hint: 'Switch between the full driving instrument display and a minimal road view.',
    helpAnchor: 'settings#hud',
  },
  {
    id: 'settings-controls-overlay',
    tab: 'settings',
    label: 'Controls Overlay',
    hint: 'Show or hide the compact driving reference card on screen while driving.',
    helpAnchor: 'settings#controls-overlay',
  },
] as const;

export const SETTINGS_HELP_BY_ID: Readonly<Record<SettingHelpId, SettingHelpEntry>> =
  SETTINGS_HELP_SCHEMA.reduce(
    (acc, entry) => {
      acc[entry.id] = entry;
      return acc;
    },
    {} as Record<SettingHelpId, SettingHelpEntry>
  );

export function getSettingHelp(id: SettingHelpId): SettingHelpEntry {
  return SETTINGS_HELP_BY_ID[id];
}

export function getSettingsHelpForTab(tab: SettingsHelpTab): readonly SettingHelpEntry[] {
  return SETTINGS_HELP_SCHEMA.filter((entry) => entry.tab === tab);
}
