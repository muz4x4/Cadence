import { describe, expect, it, vi } from 'vitest';
import { deleteItem, updateItem } from './itemActions';
import { asUntouched, mergePlans, replacePlan, withoutUntouched } from './merging';
import { findLive, liveRecords } from './records';
import { testPlan } from './testPlan';
import type { Plan } from './types';

const titles = (plan: Plan) =>
  liveRecords(plan, 'items')
    .map((item) => item.title)
    .sort();

describe('mergePlans', () => {
  const start = testPlan({ one: {}, two: {} });

  it('keeps the newer version of each record, whichever way round', () => {
    const mine = updateItem(start, 'one', { title: 'Mine' });
    const theirs = deleteItem(start, 'two');
    expect(titles(mergePlans(mine, theirs))).toEqual(['Mine']);
    expect(mergePlans(theirs, mine)).toEqual(mergePlans(mine, theirs));
  });

  it('settles on one version when both were changed in the same millisecond', () => {
    vi.useFakeTimers({ now: Date.now() + 1000 });
    const mine = updateItem(start, 'one', { title: 'Mine' });
    const theirs = updateItem(start, 'one', { title: 'Theirs' });
    vi.useRealTimers();
    expect(mine.items.one?.updatedAt).toBe(theirs.items.one?.updatedAt);
    expect(mergePlans(mine, theirs)).toEqual(mergePlans(theirs, mine));
  });

  it('returns the very same plan when there is nothing to add', () => {
    const newer = updateItem(start, 'one', { title: 'Mine' });
    expect(mergePlans(newer, start)).toBe(newer);
    expect(mergePlans(newer, JSON.parse(JSON.stringify(newer)))).toBe(newer);
  });
});

describe('what a device starts with', () => {
  it('never beats a real change made earlier', () => {
    const start = testPlan({ one: {} });
    const changed = updateItem(asUntouched(start), 'one', { title: 'Changed' });
    expect(titles(mergePlans(asUntouched(start), changed))).toEqual(['Changed']);
  });

  it('is told apart from what has been changed since', () => {
    const plan = updateItem(asUntouched(testPlan({ one: {}, two: {} })), 'one', { title: 'Changed' });
    expect(titles(withoutUntouched(plan))).toEqual(['Changed']);
  });
});

describe('replacePlan', () => {
  const backup = testPlan({ kept: {}, deleted: {} });
  const now = deleteItem(
    updateItem(testPlan({ kept: {}, deleted: {}, added: {} }), 'kept', { title: 'New' }),
    'deleted',
  );

  it('makes the plan look like the backup', () => {
    expect(titles(replacePlan(now, backup))).toEqual(['deleted', 'kept']);
  });

  it('wins over what other devices still have', () => {
    const replaced = replacePlan(now, backup);
    expect(titles(mergePlans(now, replaced))).toEqual(['deleted', 'kept']);
    expect(titles(mergePlans(replaced, now))).toEqual(['deleted', 'kept']);
  });

  it('leaves alone what is the same in both', () => {
    const replaced = replacePlan(now, backup);
    expect(replaced.labels).toEqual(now.labels);
    expect(replacePlan(backup, backup)).toBe(backup);
  });

  it('doesn’t bring back what was already deleted in the backup', () => {
    const replaced = replacePlan(testPlan(), deleteItem(backup, 'deleted'));
    expect(findLive(replaced, 'items', 'deleted')).toBeUndefined();
  });
});
