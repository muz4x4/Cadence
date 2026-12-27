import { timeNow } from './clock';
import { COLLECTIONS, type Collection, deleteRecord, hasChanges, rewriteRecord } from './records';
import type { Plan, SyncedRecord } from './types';

/** How two copies of a plan become one, whether they come from two devices, two tabs or a backup. */

/**
 * Joins two copies of a plan, keeping the newer version of each record. Either way round gives the
 * same records, so two devices always settle on the same plan. Returns `a` itself if `b` adds nothing.
 */
export function mergePlans(a: Plan, b: Plan): Plan {
  let plan = a;
  for (const collection of COLLECTIONS) {
    const current: Readonly<Record<string, SyncedRecord>> = a[collection];
    const newer = Object.values<SyncedRecord>(b[collection]).filter((record) =>
      supersedes(record, current[record.id]),
    );
    if (newer.length) plan = { ...plan, [collection]: { ...current, ...byId(newer) } };
  }
  return plan;
}

const byId = (records: readonly SyncedRecord[]): Record<string, SyncedRecord> =>
  Object.fromEntries(records.map((record) => [record.id, record]));

function supersedes(record: SyncedRecord, other: SyncedRecord | undefined): boolean {
  if (!other || record.updatedAt !== other.updatedAt) return record.updatedAt > (other?.updatedAt ?? 0);
  // Two devices changed it in the same millisecond. Any rule will do, as long as both follow it.
  return record !== other && JSON.stringify(record) > JSON.stringify(other);
}

/** Older than any real change, so what a new device starts with never beats something the owner has done. */
const UNTOUCHED = 1;

/** Marks everything in a plan as what the device started with. */
export const asUntouched = (plan: Plan): Plan =>
  mapTables(plan, (records) => records.map((record) => ({ ...record, updatedAt: UNTOUCHED })));

/** Leaves out whatever the device started with and nobody has changed. */
export const withoutUntouched = (plan: Plan): Plan =>
  mapTables(plan, (records) => records.filter((record) => record.updatedAt !== UNTOUCHED));

/** How long a deleted record is kept, so that every device hears that it has gone. */
const KEEP_DELETED_MS = 365 * 86_400_000;

/** Clears out what was deleted long ago, unless `remote` still has to hear that it was. */
export function withoutOldDeletes(plan: Plan, remote: Plan): Plan {
  const isCleared = (collection: Collection, { id, deletedAt, updatedAt }: SyncedRecord): boolean =>
    deletedAt !== null &&
    timeNow() - updatedAt > KEEP_DELETED_MS &&
    remote[collection][id]?.deletedAt !== null;
  return mapTables(plan, (records, collection) => records.filter((record) => !isCleared(collection, record)));
}

/**
 * For a device that hasn't synced for so long that deletes have been cleared since. Whatever it had synced
 * by then, and `remote` no longer has, was deleted. What she has changed on it since then stays.
 */
export function withoutCleared(plan: Plan, remote: Plan, lastSyncedAt: number): Plan {
  if (timeNow() - lastSyncedAt <= KEEP_DELETED_MS) return plan;
  return mapTables(plan, (records, collection) =>
    records.filter(({ id, updatedAt }) => remote[collection][id] || updatedAt > lastSyncedAt),
  );
}

/** Whether nothing has been done to a plan on any device. */
export const isUntouched = (plan: Plan): boolean =>
  COLLECTIONS.every((collection) =>
    Object.values<SyncedRecord>(plan[collection]).every((record) => record.updatedAt === UNTOUCHED),
  );

function mapTables(
  plan: Plan,
  change: (records: SyncedRecord[], collection: Collection) => SyncedRecord[],
): Plan {
  let next = plan;
  for (const collection of COLLECTIONS) {
    next = { ...next, [collection]: byId(change(Object.values<SyncedRecord>(plan[collection]), collection)) };
  }
  return next;
}

/**
 * Makes a plan look like `target`, as a set of changes made now. That way the other devices follow,
 * instead of putting back what they still have.
 */
export function replacePlan(plan: Plan, target: Plan): Plan {
  return COLLECTIONS.reduce((next, collection) => {
    const wanted: Readonly<Record<string, SyncedRecord>> = target[collection];
    const removed = Object.keys(plan[collection]).filter((id) => !wanted[id]);
    return Object.values(wanted).reduce(
      (changed, record) => restoreRecord(changed, collection, record),
      removed.reduce((changed, id) => deleteRecord(changed, collection, id), next),
    );
  }, plan);
}

function restoreRecord(plan: Plan, collection: Collection, wanted: SyncedRecord): Plan {
  const current: SyncedRecord | undefined = plan[collection][wanted.id];
  if (!current) return wanted.deletedAt ? plan : rewriteRecord(plan, collection, wanted, {});
  const { updatedAt: _updatedAt, ...changes } = wanted;
  return hasChanges(current, changes) ? rewriteRecord(plan, collection, current, changes) : plan;
}
