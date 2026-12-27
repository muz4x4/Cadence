import type { ViewSettings } from '../domain/types';
import { hasShape, isListOf, isString, isViewSettings, oneOf, orNull } from './checks';

/** What this device was last looking at. It isn't part of the plan, so it will never sync. */
export interface DeviceState {
  readonly settings: ViewSettings;
  /** The saved view that was opened, if any. */
  readonly viewId: string | null;
  readonly openPanels: readonly Panel[];
}

export type Panel = 'menu' | 'filters' | 'inbox';

const KEY = 'cadence.next.device';

const isDeviceState = hasShape<DeviceState>({
  settings: isViewSettings,
  viewId: orNull(isString),
  openPanels: isListOf(oneOf('menu', 'filters', 'inbox')),
});

/** Null if nothing usable is saved. Starting from the default view then costs her nothing. */
export function loadDeviceState(): DeviceState | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return isDeviceState(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function saveDeviceState(state: DeviceState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Losing the last view on a full device is harmless. Failing to save the plan is reported.
  }
}
