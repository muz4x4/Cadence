import type { Collections, Plan, SyncedRecord, Tables } from './types';

/** The only code that writes records into a plan, so every change is stamped for syncing. */

export type Collection = keyof Collections;
/** The part of a record that the app sets; the rest is stamped here. */
export type Fields<C extends Collection> = Omit<Collections[C], keyof SyncedRecord>;

export const EMPTY_PLAN: Plan = {
  schemaVersion: 1,
  groups: {},
  labels: {},
  projects: {},
  items: {},
  views: {},
};

export const COLLECTIONS: readonly Collection[] = ['groups', 'labels', 'projects', 'items', 'views'];

export const newId = (): string => crypto.randomUUID();

const isLive = (record: SyncedRecord | undefined): boolean => record?.deletedAt === null;

export function liveRecords<C extends Collection>(plan: Tables, collection: C): Collections[C][] {
  return Object.values<Collections[C]>(plan[collection]).filter(isLive);
}

/** Records that are neither deleted nor archived. */
export function activeRecords<C extends Collection>(plan: Tables, collection: C): Collections[C][] {
  return liveRecords(plan, collection).filter((record) => !record.archived);
}

export function findLive<C extends Collection>(
  plan: Tables,
  collection: C,
  id: string,
): Collections[C] | undefined {
  const record: Collections[C] | undefined = plan[collection][id];
  return isLive(record) ? record : undefined;
}

export function createRecord<C extends Collection>(
  plan: Plan,
  collection: C,
  id: string,
  fields: Fields<C>,
): Plan {
  return put(plan, collection, { ...fields, id, updatedAt: Date.now(), deletedAt: null });
}

export function updateRecord<C extends Collection>(
  plan: Plan,
  collection: C,
  id: string,
  changes: Partial<Fields<C>>,
): Plan {
  return amend(plan, collection, id, changes);
}

export function deleteRecord(plan: Plan, collection: Collection, id: string): Plan {
  return amend(plan, collection, id, { deletedAt: Date.now() });
}

function amend(plan: Plan, collection: Collection, id: string, changes: object): Plan {
  const record = findLive(plan, collection, id);
  if (!record || !hasChanges(record, changes)) return plan;
  return rewriteRecord(plan, collection, record, changes);
}

/** Changes a record even if it has been deleted. Only undo needs that. */
export function rewriteRecord(
  plan: Plan,
  collection: Collection,
  record: SyncedRecord,
  changes: object,
): Plan {
  // Always after the last change, even if this device's clock runs behind.
  const updatedAt = Math.max(Date.now(), record.updatedAt + 1);
  return put(plan, collection, { ...record, ...changes, updatedAt });
}

/** Saving something unchanged must not look newer than a real change made on another device. */
function hasChanges(record: object, changes: object): boolean {
  return JSON.stringify({ ...record, ...changes }) !== JSON.stringify(record);
}

function put(plan: Plan, collection: Collection, record: SyncedRecord): Plan {
  return { ...plan, [collection]: { ...plan[collection], [record.id]: record } };
}

/** Joins two copies of a plan, keeping the newer version of each record. */
export function mergePlans(a: Plan, b: Plan): Plan {
  return COLLECTIONS.reduce((plan, collection) => {
    const newer = Object.values<SyncedRecord>(b[collection]).filter(
      (record) => record.updatedAt > (plan[collection][record.id]?.updatedAt ?? 0),
    );
    return newer.reduce((next, record) => put(next, collection, record), plan);
  }, a);
}
