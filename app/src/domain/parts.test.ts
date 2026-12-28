import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { deleteItem, type ItemFields, updateItem } from './itemActions';
import { mergePlans } from './merging';
import { testPlan } from './testPlan';
import type { Item, Plan } from './types';

/** Two devices with the same plan, which then change it without hearing from each other. */
const start = testPlan({ post: { labelIds: ['north'] } });
beforeEach(() => void vi.useFakeTimers({ now: Date.now() + 1000 }));
afterEach(() => void vi.useRealTimers());

const post = (plan: Plan): Item => {
  const item = plan.items.post;
  if (!item) throw new Error('The post has gone');
  return item;
};
const edit = (plan: Plan, changes: Partial<ItemFields>): Plan => {
  vi.advanceTimersByTime(1000);
  return updateItem(plan, 'post', changes);
};
/** Joins them each way round, and checks that both settle on the same thing. */
function join(a: Plan, b: Plan): Item {
  const [here, there] = [mergePlans(a, b), mergePlans(b, a)];
  expect(post(here)).toEqual(post(there));
  expect(mergePlans(here, there)).toBe(here);
  expect(mergePlans(here, a)).toBe(here);
  return post(here);
}

it('keeps a new title from one device and a new date from the other', () => {
  const joined = join(edit(start, { title: 'New' }), edit(start, { date: '2027-02-08' }));
  expect(joined).toMatchObject({ title: 'New', date: '2027-02-08' });
});

it('keeps the later of two changes to the same field', () => {
  expect(join(edit(start, { title: 'First' }), edit(start, { title: 'Second' })).title).toBe('Second');
});

it('keeps labels added on both devices, and one taken off', () => {
  const added = edit(start, { labelIds: ['north', 'email'] });
  const swapped = edit(start, { labelIds: ['west'] });
  expect(join(added, swapped).labelIds).toEqual(['email', 'west']);
});

it('never makes up a pair of dates that neither device chose', () => {
  const dated = edit(start, { date: '2027-02-01', endDate: '2027-02-05' });
  const moved = edit(dated, { date: '2027-03-01', endDate: '2027-03-05' });
  const shorter = edit(dated, { endDate: '2027-02-03' });
  expect(join(moved, shorter)).toMatchObject({ date: '2027-02-01', endDate: '2027-02-03' });
});

it('lets the last to act decide whether an item is deleted', () => {
  const edited = edit(start, { title: 'New' });
  expect(join(edited, deleteItem(edit(start, { description: 'x' }), 'post')).deletedAt).not.toBeNull();
  const deleted = deleteItem(start, 'post');
  expect(join(deleted, edit(start, { title: 'Newer' }))).toMatchObject({ deletedAt: null, title: 'Newer' });
});

it('counts a change made on an older version as one to the whole item', () => {
  const mine = edit(edit(start, { title: 'Mine' }), { description: 'Mine' });
  vi.advanceTimersByTime(1000);
  const old: Item = { ...post(mine), title: 'Theirs', updatedAt: Date.now() };
  const newest = edit(mine, { date: '2027-02-08' });
  const joined = join({ ...mine, items: { post: old } }, newest);
  expect(joined).toMatchObject({ title: 'Theirs', description: 'Mine', date: '2027-02-08' });
  // An older version keeps whichever is newer, so it must take this one.
  expect(joined.updatedAt).toBeGreaterThan(post(newest).updatedAt);
});

it('settles, whatever three devices do and in whatever order they sync', () => {
  let seed = 7;
  const pick = (count: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % count;
  };
  const labels = ['north', 'south', 'west', 'email'];
  for (let round = 0; round < 300; round++) {
    const devices = [start, start, start];
    for (let step = 0; step < 12; step++) {
      const [at, other] = [pick(3), pick(3)];
      const plan = devices[at] ?? start;
      vi.advanceTimersByTime(pick(2));
      const changes = [
        () => updateItem(plan, 'post', { title: `Title ${step}` }),
        () => updateItem(plan, 'post', { date: `2027-02-1${pick(9)}` }),
        () => updateItem(plan, 'post', { labelIds: labels.filter(() => pick(2)) }),
        () => deleteItem(plan, 'post'),
        () => mergePlans(plan, devices[other] ?? start),
        () => mergePlans(plan, devices[other] ?? start),
      ];
      devices[at] = changes[pick(changes.length)]?.() ?? plan;
    }
    for (let sync = 0; sync < 4; sync++) {
      for (const at of [0, 1, 2]) {
        const [plan, next] = [devices[at] ?? start, devices[(at + 1) % 3] ?? start];
        devices[(at + 1) % 3] = mergePlans(next, plan);
        devices[at] = mergePlans(plan, devices[(at + 1) % 3] ?? start);
      }
    }
    const [a = start, b = start, c = start] = devices;
    const shown = ({ labelIds, changedAt: _changedAt, ...item }: Item) => [item, [...labelIds].sort()];
    expect([shown(post(b)), shown(post(c))]).toEqual([shown(post(a)), shown(post(a))]);
    expect([mergePlans(a, b), mergePlans(a, c)]).toEqual([a, a]);
  }
});
