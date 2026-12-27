import type { OwnPlanKind, Plan } from '../domain/types';
import { isObject } from '../storage/checks';
import { readPlan } from '../storage/planStorage';

/** How a plan is written in Drive, both the synced file and its backups. */

export const writePlanFile = (kind: OwnPlanKind, plan: Plan): string =>
  JSON.stringify({ app: 'cadence', kind, plan });

/** Null if it isn't a whole plan of one of these kinds, or a newer version of the app wrote it. */
export function readPlanFile(text: string, kinds: readonly OwnPlanKind[]): Plan | null {
  try {
    const file: unknown = JSON.parse(text);
    if (!isObject(file) || file.app !== 'cadence' || !kinds.some((kind) => kind === file.kind)) return null;
    return readPlan(file.plan);
  } catch {
    return null;
  }
}
