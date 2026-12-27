import type { OwnPlanKind } from '../domain/types';
import { isObject } from './checks';

/** When each plan here was last known to match Google Drive. */
const KEY = 'cadence.grid.synced';

function loadAll(): Record<string, unknown> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return isObject(saved) ? saved : {};
  } catch {
    return {};
  }
}

export function loadLastSynced(kind: OwnPlanKind): number | null {
  const at = loadAll()[kind];
  return typeof at === 'number' ? at : null;
}

export function saveLastSynced(kind: OwnPlanKind, at: number): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadAll(), [kind]: at }));
  } catch (error) {
    // The plan itself is synced. An older time only means that less is known about old deletes.
    console.warn(error);
  }
}

/** For when this device stops syncing. The next Drive it is connected to could be someone else's. */
export const forgetLastSynced = (): void => localStorage.removeItem(KEY);
