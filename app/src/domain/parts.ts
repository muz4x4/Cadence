import type { SyncedRecord } from './types';

/**
 * The parts of a record that two devices can each change without losing the other's change. Each label
 * and project of an item is a part of its own. Fields that only make sense together are one part.
 */

const LISTS = ['labelIds', 'projectIds'];
const TOGETHER: Readonly<Record<string, string>> = {
  type: 'when',
  date: 'when',
  endDate: 'when',
  time: 'when',
  endTime: 'when',
  start: 'dates',
  end: 'dates',
};
/** The time for every part without one of its own. */
const REST = 'rest';

type Times = Readonly<Record<string, number>>;

/** What each part holds, as text. */
function partsOf({
  updatedAt: _updatedAt,
  changedAt: _changedAt,
  ...fields
}: SyncedRecord): Map<string, string> {
  const parts = new Map<string, string>();
  for (const [key, value] of Object.entries(fields)) {
    if (LISTS.includes(key)) for (const id of value as unknown as string[]) parts.set(`${key} ${id}`, 'on');
    else {
      const part = TOGETHER[key] ?? key;
      parts.set(part, `${parts.get(part) ?? ''}${key} ${JSON.stringify(value)} `);
    }
  }
  return parts;
}

/** When each part last changed. Versions before 0.9.0 don't keep that up, so their changes count for every part. */
const timesOf = ({ updatedAt, changedAt }: SyncedRecord): Times =>
  changedAt?.deletedAt === updatedAt ? changedAt : { [REST]: updatedAt };

const timeOf = (times: Times, part: string): number => times[part] ?? times[REST] ?? 0;

/** Marks what differs from `before` as changed at `updatedAt`. So is being deleted or not: the last to act decides. */
export function stamp(before: SyncedRecord, after: SyncedRecord, updatedAt: number): SyncedRecord {
  const [old, now] = [partsOf(before), partsOf(after)];
  const changed = [...new Set([...old.keys(), ...now.keys()])].filter(
    (part) => old.get(part) !== now.get(part),
  );
  const times = Object.fromEntries([...changed, 'deletedAt'].map((part) => [part, updatedAt]));
  return { ...after, updatedAt, changedAt: { ...timesOf(before), ...times } };
}

/** Joins two versions of a record, keeping the newer of each part. Returns `a` itself if `b` adds nothing. */
export function mergeRecords(a: SyncedRecord, b: SyncedRecord): SyncedRecord {
  if (a === b || (a.updatedAt === b.updatedAt && JSON.stringify(a) === JSON.stringify(b))) return a;
  const [aParts, bParts, aTimes, bTimes] = [partsOf(a), partsOf(b), timesOf(a), timesOf(b)];
  const parts = new Set([...aParts.keys(), ...bParts.keys(), ...Object.keys(aTimes), ...Object.keys(bTimes)]);
  /** Above 0 if `b` has the newer part. If both changed at the same time, any rule will do that both follow. */
  const compare = (part: string): number => {
    const [mine, theirs] = [aParts.get(part) ?? '', bParts.get(part) ?? ''];
    return timeOf(bTimes, part) - timeOf(aTimes, part) || Number(theirs > mine) - Number(theirs < mine);
  };
  const newer = new Set([...parts].filter((part) => compare(part) > 0));
  if (!newer.size) return a;
  if (![...parts].some((part) => compare(part) < 0)) return b;

  const theirs: Readonly<Record<string, unknown>> = { ...b };
  const fields = Object.entries(a).map(([key, mine]) => {
    if (!LISTS.includes(key)) return [key, newer.has(TOGETHER[key] ?? key) ? theirs[key] : mine];
    const ids = [...new Set([...(mine as string[]), ...(theirs[key] as string[])])].sort();
    return [key, ids.filter((id) => (newer.has(`${key} ${id}`) ? bParts : aParts).has(`${key} ${id}`))];
  });
  const rest = Math.max(timeOf(aTimes, REST), timeOf(bTimes, REST));
  const times = [...parts]
    .map((part) => [part, Math.max(timeOf(aTimes, part), timeOf(bTimes, part))] as const)
    .filter(([, time]) => time > rest);
  // Newer than both, so that a device on an older version takes it as it is.
  const updatedAt = Math.max(a.updatedAt, b.updatedAt) + 1;
  const changedAt = { ...Object.fromEntries(times), [REST]: rest, deletedAt: updatedAt };
  return { ...Object.fromEntries(fields), updatedAt, changedAt };
}
