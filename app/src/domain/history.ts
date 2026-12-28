import { COLLECTIONS, type Collection, returnRecord, rewriteRecord } from './records';
import type { Plan, SyncedRecord } from './types';

/**
 * Undo and redo. Undoing puts back only the fields that one action changed, never the whole plan, so
 * it can't lose a change that arrived from another tab or device in the meantime.
 */

interface RecordChange {
  readonly collection: Collection;
  readonly before: SyncedRecord;
  readonly after: SyncedRecord;
}

export type Step = readonly RecordChange[];

export function stepBetween(before: Plan, after: Plan): Step {
  return COLLECTIONS.flatMap((collection) => {
    const old = before[collection];
    const now = after[collection];
    const ids = new Set([...Object.keys(old), ...Object.keys(now)]);
    return [...ids].flatMap((id): RecordChange[] => {
      const [was, is] = [old[id], now[id]];
      if (was === is) return [];
      // Not being there yet, and being gone, both count as deleted.
      return [{ collection, before: was ?? gone(is), after: is ?? gone(was) }];
    });
  });
}

export const undoStep = (plan: Plan, step: Step): Plan =>
  step.reduce((next, { collection, before, after }) => change(next, collection, after, before), plan);

export const redoStep = (plan: Plan, step: Step): Plan =>
  step.reduce((next, { collection, before, after }) => change(next, collection, before, after), plan);

/** Changes the fields that differ, leaving alone any that have been changed again since. */
function change(plan: Plan, collection: Collection, from: SyncedRecord, to: SyncedRecord): Plan {
  const current: SyncedRecord | undefined = plan[collection][to.id];
  if (!current) return returnRecord(plan, collection, to);

  const [now, old] = [new Map(Object.entries(current)), new Map(Object.entries(from))];
  const changes = Object.entries(to).filter(
    ([key, value]) =>
      key !== 'updatedAt' &&
      key !== 'changedAt' &&
      !isSame(old.get(key), value) &&
      isSame(now.get(key), old.get(key)),
  );
  if (!changes.length) return plan;
  return rewriteRecord(plan, collection, current, Object.fromEntries(changes));
}

function gone(record: SyncedRecord | undefined): SyncedRecord {
  if (!record) throw new Error('A change needs a record');
  return { ...record, deletedAt: record.deletedAt ?? record.updatedAt };
}

const isSame = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
