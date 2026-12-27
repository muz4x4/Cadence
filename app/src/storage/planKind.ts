import type { PlanKind } from '../domain/types';
import { loadSharedPlan } from './sharedPlan';

/**
 * Which plan is open. Each tab remembers its own, so that one can't change plans under her because of
 * what another did. A new tab opens the last one chosen on this device.
 */
const KEY = 'cadence.grid.kind';
const KINDS: readonly PlanKind[] = ['demo', 'real', 'shared'];

export function loadPlanKind(): PlanKind {
  const saved = sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
  const known = KINDS.find((kind) => kind === saved) ?? 'demo';
  const kind = known === 'shared' && !loadSharedPlan() ? 'demo' : known;
  sessionStorage.setItem(KEY, kind);
  return kind;
}

export function savePlanKind(kind: PlanKind): void {
  sessionStorage.setItem(KEY, kind);
  localStorage.setItem(KEY, kind);
}
