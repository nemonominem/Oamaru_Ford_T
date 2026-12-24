import { CONTROL_SCHEME_META, getDeviceDisplayName } from '../sim/controlSchemes';
import type { InputDeviceKind } from '../sim/controlSchemes';
import type { ControlMode } from '../sim/types';
import type { FolderTabItem } from './FolderTabs';

// The two tab strips that pick which bindings a help page shows. One list each, shared by the start screen's
// How to drive and the Help manual, with the names taken from controlSchemes.ts.
export const INPUT_DEVICE_TABS: readonly FolderTabItem<InputDeviceKind>[] = (
  ['keyboard', 'touch', 'gamepad'] as const
).map((id) => ({ id, label: getDeviceDisplayName(id) }));

export const CONTROL_MODE_TABS: readonly FolderTabItem<ControlMode>[] = (
  ['standard', 'authentic'] as const
).map((id) => ({ id, label: CONTROL_SCHEME_META[id].label }));
