import type { PlanKind } from '../../domain/types';

export const PLAN_NAMES: Record<PlanKind, string> = {
  demo: 'Demo plan',
  real: 'Real plan',
  shared: 'Shared plan',
};
