import { hasShape, isString } from './checks';

/** The plan that someone else has shared, which this device can look at but not change. */
export interface SharedPlan {
  readonly fileId: string;
  readonly owner: string;
}

const KEY = 'cadence.grid.shared';

const isSharedPlan = hasShape<SharedPlan>({ fileId: isString, owner: isString });

export function loadSharedPlan(): SharedPlan | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return isSharedPlan(saved) ? (saved as SharedPlan) : null;
  } catch {
    return null;
  }
}

export const saveSharedPlan = (shared: SharedPlan): void => localStorage.setItem(KEY, JSON.stringify(shared));
