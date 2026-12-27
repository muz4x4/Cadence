import { describe, expect, it } from 'vitest';
import { findLive, liveRecords } from './records';
import { archive, countUses, listArchived, remove, restore } from './removal';
import { testPlan } from './testPlan';

const plan = testPlan({
  a: { labelIds: ['mackenzie', 'logan', 'email'], projectIds: ['carols'] },
  b: { labelIds: ['mackenzie'] },
  inside: { parentId: 'b', labelIds: ['mackenzie'] },
});

it.each([
  ['groups', 'campuses', 3],
  ['labels', 'mackenzie', 3],
  ['labels', 'ormeau', 0],
  ['projects', 'carols', 1],
  ['items', 'b', 1],
  ['items', 'a', 0],
] as const)('counts what uses one of the %s, %s', (collection, id, count) => {
  expect(countUses(plan, { collection, id })).toBe(count);
});

it('archives and brings back without touching the items', () => {
  const ref = { collection: 'labels', id: 'mackenzie' } as const;
  const archived = archive(plan, ref);
  expect(archived.items).toBe(plan.items);
  expect(listArchived(archived)).toEqual([{ ...ref, name: 'Mackenzie' }]);
  expect(findLive(restore(archived, ref), 'labels', 'mackenzie')?.archived).toBe(false);
});

describe('deleting', () => {
  it('a label leaves its items alone', () => {
    const deleted = remove(plan, { collection: 'labels', id: 'mackenzie' });
    expect(findLive(deleted, 'labels', 'mackenzie')).toBeUndefined();
    expect(deleted.items).toBe(plan.items);
  });

  it('a group takes its labels, archived ones too, and no others', () => {
    const archived = archive(plan, { collection: 'labels', id: 'logan' });
    const deleted = remove(archived, { collection: 'groups', id: 'campuses' });
    expect(findLive(deleted, 'groups', 'campuses')).toBeUndefined();
    expect(liveRecords(deleted, 'labels').map(({ id }) => id)).toEqual(['facebook', 'email']);
  });

  it('an item takes its sub-items', () => {
    const deleted = remove(plan, { collection: 'items', id: 'b' });
    expect(liveRecords(deleted, 'items').map(({ id }) => id)).toEqual(['a']);
  });
});

it('lists something inside an archived group or item only through it', () => {
  let archived = archive(plan, { collection: 'labels', id: 'logan' });
  archived = archive(archived, { collection: 'items', id: 'inside' });
  expect(listArchived(archived).map(({ id }) => id)).toEqual(['logan', 'inside']);
  archived = archive(archived, { collection: 'groups', id: 'campuses' });
  archived = archive(archived, { collection: 'items', id: 'b' });
  expect(listArchived(archived).map(({ id }) => id)).toEqual(['campuses', 'b']);
});
