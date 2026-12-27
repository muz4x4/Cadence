import type { ViewSettings } from '../domain/types';

/** What this device was last looking at. It isn't part of the plan, so it will never sync. */
export interface DeviceState {
  readonly settings: ViewSettings;
  /** The saved view that was opened, if any. */
  readonly viewId: string | null;
  readonly openPanels: readonly Panel[];
}

export type Panel = 'menu' | 'filters' | 'inbox';

const KEY = 'cadence.next.device';

/** Bump this when DeviceState changes shape. Older values are then ignored, which costs nothing. */
const VERSION = 1;

export function loadDeviceState(): DeviceState | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return saved?.version === VERSION ? saved.state : null;
  } catch {
    return null;
  }
}

export function saveDeviceState(state: DeviceState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: VERSION, state }));
  } catch {
    // Losing the last view on a full device is harmless. Failing to save the plan is reported.
  }
}
