import type { PlanKind } from '../domain/types';
import { loadSharedPlan } from './sharedPlan';

/** Which plan this device has open. */
const KEY = 'cadence.grid.kind';
const KINDS: readonly PlanKind[] = ['demo', 'real', 'shared'];

export function loadPlanKind(): PlanKind {
  const saved = localStorage.getItem(KEY);
  if (saved === 'shared' && !loadSharedPlan()) return 'demo';
  return KINDS.find((kind) => kind === saved) ?? 'demo';
}

export const savePlanKind = (kind: PlanKind): void => localStorage.setItem(KEY, kind);
