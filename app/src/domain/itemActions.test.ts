import { describe, expect, it } from 'vitest';
import { columnOf } from './columns';
import { inboxItems, subItemsOf } from './grid';
import {
  addSubItem,
  BLANK_ITEM,
  deleteItem,
  duplicateItem,
  editItem,
  freeOrphans,
  makeOwnItem,
  moveInside,
  moveOnGrid,
  moveToInbox,
  placeOnGrid,
  problemWith,
  reorderItem,
  type Stretch,
  separateRow,
  stretchItem,
  updateItem,
} from './itemActions';
import { mergePlans } from './merging';
import { byPosition } from './order';
import { findLive, liveRecords, updateRecord } from './records';
import { testPlan } from './testPlan';
import type { Item, Plan, TimeScale } from './types';

const THURSDAY = '2027-02-11';

function item(plan: Plan, id: string): Item {
  const found = findLive(plan, 'items', id);
  if (!found) throw new Error(`No item ${id}`);
  return found;
}

function move(
  plan: Plan,
  id: string,
  to: { fromRow?: string | null; toRow?: string | null; columns?: number; scale?: 'day' | 'week' | 'month' },
) {
  const { fromRow = 'mackenzie', toRow = fromRow, columns = 0, scale = 'week' } = to;
  const fromColumn = columnOf(THURSDAY, scale);
  const toColumn = fromColumn + columns;
  return moveOnGrid(plan, { itemId: id, rowsBy: 'campuses', scale, fromRow, toRow, fromColumn, toColumn });
}

describe('moveOnGrid', () => {
  const plan = testPlan({
    post: { date: THURSDAY, endDate: '2027-02-13', labelIds: ['facebook', 'mackenzie'] },
    shared: { date: THURSDAY, labelIds: ['mackenzie', 'ormeau'] },
  });

  it('keeps the weekday and the length', () => {
    expect(item(move(plan, 'post', { columns: 1 }), 'post')).toMatchObject({
      date: '2027-02-18',
      endDate: '2027-02-20',
    });
    expect(item(move(plan, 'post', { columns: 2, scale: 'month' }), 'post')).toMatchObject({
      date: '2027-04-08',
      endDate: '2027-04-10',
    });
  });

  it('swaps the row label and leaves the others', () => {
    expect(item(move(plan, 'post', { toRow: 'logan' }), 'post').labelIds).toEqual(['facebook', 'logan']);
  });

  it('removes the label in Unassigned, and adds one on the way out', () => {
    const unassigned = move(plan, 'post', { toRow: null });
    expect(item(unassigned, 'post').labelIds).toEqual(['facebook']);
    const back = move(unassigned, 'post', { fromRow: null, toRow: 'ormeau' });
    expect(item(back, 'post').labelIds).toEqual(['facebook', 'ormeau']);
  });

  it('keeps the other campuses of a shared item', () => {
    expect(item(move(plan, 'shared', { toRow: 'logan' }), 'shared').labelIds).toEqual(['ormeau', 'logan']);
    expect(item(move(plan, 'shared', { toRow: 'ormeau' }), 'shared').labelIds).toEqual(['ormeau']);
  });
});

describe('placeOnGrid', () => {
  const place = (plan: Plan, id: string, toRow: string | null, scale: Exclude<TimeScale, 'year'> = 'month') =>
    item(
      placeOnGrid(plan, {
        itemId: id,
        rowsBy: 'campuses',
        scale,
        toRow,
        toColumn: columnOf(THURSDAY, scale),
      }),
      id,
    );

  it('gives an inbox item the first day of the column and the row label', () => {
    const plan = testPlan({ idea: { labelIds: ['facebook'] } });
    expect(place(plan, 'idea', 'logan')).toMatchObject({
      date: '2027-02-01',
      labelIds: ['facebook', 'logan'],
    });
  });

  it('keeps both campuses when dropped on one of them', () => {
    const plan = testPlan({ idea: { labelIds: ['mackenzie', 'ormeau'] } });
    expect(place(plan, 'idea', 'ormeau').labelIds).toEqual(['mackenzie', 'ormeau']);
  });

  it('adds the row to a shared item, and swaps a single label', () => {
    const plan = testPlan({
      shared: { labelIds: ['mackenzie', 'ormeau'] },
      single: { labelIds: ['mackenzie'] },
    });
    expect(place(plan, 'shared', 'logan').labelIds).toEqual(['mackenzie', 'ormeau', 'logan']);
    expect(place(plan, 'single', 'logan').labelIds).toEqual(['logan']);
  });

  it('pulls a sub-item out on its parent’s weekday', () => {
    const plan = testPlan({ email: { date: '2027-02-02' }, section: { parentId: 'email' } });
    expect(place(plan, 'section', null, 'week')).toMatchObject({ parentId: null, date: '2027-02-09' });
  });
});

describe('sub-items', () => {
  const plan = testPlan({
    email: { date: THURSDAY, labelIds: ['mackenzie', 'email'] },
    section: { parentId: 'email', date: '2027-02-09', labelIds: ['mackenzie', 'email'] },
    undated: { parentId: 'email', labelIds: ['facebook'] },
    other: { date: THURSDAY },
  });

  it('move and change campus with their parent', () => {
    const moved = move(plan, 'email', { toRow: 'logan', columns: 1 });
    expect(item(moved, 'section')).toMatchObject({ date: '2027-02-16', labelIds: ['email', 'logan'] });
    expect(item(moved, 'undated')).toMatchObject({ date: null, labelIds: ['facebook', 'logan'] });
  });

  it('are untouched when only the parent’s title changes', () => {
    const renamed = updateItem(plan, 'email', { title: 'New' });
    expect(item(renamed, 'section')).toBe(item(plan, 'section'));
  });

  it('are deleted and duplicated with their parent', () => {
    const copied = duplicateItem(plan, 'email', 'copy');
    expect(subItemsOf(copied, 'copy').map((sub) => sub.title)).toEqual(['section', 'undated']);
    expect(liveRecords(deleteItem(plan, 'email'), 'items').map(({ id }) => id)).toEqual(['other']);
  });

  it('go one level deep', () => {
    expect(moveInside(plan, 'email', 'other')).toBe(plan);
    expect(moveInside(plan, 'other', 'section')).toBe(plan);
    expect(moveInside(plan, 'other', 'other')).toBe(plan);
    expect(moveInside(plan, 'section', 'undated')).toBe(plan);
    expect(item(moveInside(plan, 'section', 'other'), 'section').parentId).toBe('other');
    expect(item(makeOwnItem(plan, 'undated'), 'undated')).toMatchObject({
      parentId: null,
      date: THURSDAY,
      order: null,
    });
    expect(makeOwnItem(plan, 'other')).toBe(plan);
  });

  it('start with their parent’s labels', () => {
    expect(item(addSubItem(plan, 'new', 'email', 'New'), 'new')).toMatchObject({
      parentId: 'email',
      labelIds: ['mackenzie', 'email'],
      date: null,
    });
    expect(addSubItem(plan, 'new', 'section', 'Too deep')).toBe(plan);
  });

  it('go to the inbox with their parent', () => {
    expect(item(moveToInbox(plan, 'email'), 'section').date).toBeNull();
  });

  it('take the labels and dates of the item they move into, and go last in it', () => {
    const two = testPlan({
      from: { date: THURSDAY, labelIds: ['mackenzie', 'email'], projectIds: ['carols'] },
      to: { date: '2027-02-18', labelIds: ['ormeau', 'email'], projectIds: ['appeal'] },
      first: { parentId: 'to' },
      section: {
        parentId: 'from',
        date: '2027-02-09',
        labelIds: ['mackenzie', 'email', 'facebook'],
        projectIds: ['carols'],
      },
    });
    const moved = moveInside(two, 'section', 'to');
    expect(item(moved, 'section')).toMatchObject({
      parentId: 'to',
      date: '2027-02-16',
      labelIds: ['email', 'facebook', 'ormeau'],
      projectIds: ['appeal'],
    });
    expect(subItemsOf(moved, 'to').map(({ id }) => id)).toEqual(['first', 'section']);
    expect(subItemsOf(moved, 'from')).toEqual([]);
  });

  it('that are archived still follow their parent, and are deleted with it', () => {
    const archived = updateRecord(plan, 'items', 'section', { archived: true });
    expect(subItemsOf(archived, 'email').map(({ id }) => id)).toEqual(['undated']);
    expect(item(move(archived, 'email', { columns: 1 }), 'section').date).toBe('2027-02-16');
    expect(findLive(deleteItem(archived, 'email'), 'items', 'section')).toBeUndefined();
  });

  it('keep the order they were added in', () => {
    const added = ['Zebra', 'Apple'].reduce((next, title) => addSubItem(next, title, 'other', title), plan);
    expect(subItemsOf(added, 'other').map(({ title }) => title)).toEqual(['Zebra', 'Apple']);
  });
});

describe('stretchItem', () => {
  const plan = testPlan({
    post: { date: THURSDAY },
    span: { date: '2027-02-12', endDate: '2027-02-16', labelIds: ['logan'] },
    evening: { type: 'event', date: THURSDAY, endDate: '2027-02-12', time: '18:00', endTime: '14:00' },
    part: { parentId: 'span', date: '2027-02-13' },
  });
  const stretch = (id: string, edge: Stretch['edge'], columns: number, scale: Stretch['scale'] = 'day') =>
    item(stretchItem(plan, { itemId: id, edge, columns, scale }), id);

  it.each<[string, Parameters<typeof stretch>, string, string | null]>([
    ['a one-day post to three days', ['post', 'end', 2], THURSDAY, '2027-02-13'],
    ['its start two days back', ['post', 'start', -2], '2027-02-09', THURSDAY],
    ['the end by a week, keeping its weekday', ['span', 'end', 1, 'week'], '2027-02-12', '2027-02-23'],
    ['the end by a month, keeping its weekday', ['span', 'end', 1, 'month'], '2027-02-12', '2027-03-16'],
    ['the end past the start, to one day', ['span', 'end', -9], '2027-02-12', null],
    ['the start past the end, to one day', ['span', 'start', 2, 'week'], '2027-02-16', null],
  ])('moves %s', (_, [id, edge, columns, scale], date, endDate) => {
    expect(stretch(id, edge, columns, scale)).toMatchObject({ date, endDate });
  });

  it('drops an end time that would come before the start on the same day', () => {
    expect(stretch('evening', 'end', 1).endTime).toBe('14:00');
    expect(stretch('evening', 'end', -1)).toMatchObject({ endDate: null, time: '18:00', endTime: null });
  });

  it('leaves the sub-items where they are', () => {
    const stretched = stretchItem(plan, { itemId: 'span', edge: 'start', columns: -3, scale: 'day' });
    expect(item(stretched, 'part')).toBe(item(plan, 'part'));
  });

  it('stays within the years the app covers', () => {
    const change = { itemId: 'post', edge: 'end', columns: 1200, scale: 'month' } as const;
    expect(stretchItem(plan, change)).toBe(plan);
  });
});

describe('an order set by hand', () => {
  const plan = testPlan({
    a: { date: '2027-02-08', labelIds: ['mackenzie'] },
    b: { date: THURSDAY, labelIds: ['mackenzie'] },
  });
  const listed = (from: Plan) => [item(from, 'a'), item(from, 'b')].sort(byPosition).map(({ id }) => id);
  const reordered = reorderItem(plan, [item(plan, 'a'), item(plan, 'b')], 'b', 'a');

  it('puts one before another without changing its date', () => {
    expect(listed(plan)).toEqual(['a', 'b']);
    expect(listed(reordered)).toEqual(['b', 'a']);
    expect(item(reordered, 'b').date).toBe(THURSDAY);
  });

  it('is kept in another row, and dropped on another date', () => {
    expect(item(move(reordered, 'b', { toRow: 'logan' }), 'b').order).not.toBeNull();
    expect(item(updateItem(reordered, 'b', { title: 'New' }), 'b').order).not.toBeNull();
    expect(item(move(reordered, 'b', { columns: 1 }), 'b').order).toBeNull();
    expect(item(updateItem(reordered, 'b', { time: '09:00' }), 'b').order).toBeNull();
  });
});

it('puts the newest idea at the top of the inbox', () => {
  const plan = testPlan({ first: {}, second: {}, post: { date: THURSDAY } });
  const ids = (from: Plan) => inboxItems(from).map(({ id }) => id);
  expect(ids(plan)).toEqual(['second', 'first']);
  expect(ids(moveToInbox(plan, 'post'))).toEqual(['post', 'second', 'first']);
  expect(ids(updateItem(plan, 'first', { title: 'Renamed' }))).toEqual(['second', 'first']);
});

it('separates one campus of a shared item that was dragged', () => {
  const plan = testPlan({
    post: { date: THURSDAY, labelIds: ['facebook', 'mackenzie', 'ormeau'] },
    part: { parentId: 'post', date: THURSDAY, labelIds: ['mackenzie', 'ormeau'] },
  });
  const separated = separateRow(move(plan, 'post', { columns: 1 }), plan, {
    itemId: 'post',
    rowsBy: 'campuses',
    rowId: 'mackenzie',
  });
  expect(item(separated, 'post')).toMatchObject({ date: THURSDAY, labelIds: ['facebook', 'ormeau'] });
  expect(item(separated, 'part')).toMatchObject({ date: THURSDAY, labelIds: ['ormeau'] });

  const copy = liveRecords(separated, 'items').find(({ id, title }) => title === 'post' && id !== 'post');
  expect(copy).toMatchObject({ date: '2027-02-18', labelIds: ['facebook', 'mackenzie'] });
  expect(subItemsOf(separated, copy?.id ?? '')).toMatchObject([
    { date: '2027-02-18', labelIds: ['mackenzie'] },
  ]);
});

it('puts back what a stretch did to the other rows when it is separated', () => {
  const plan = testPlan({
    post: { date: THURSDAY, labelIds: ['mackenzie', 'ormeau'] },
    part: { parentId: 'post', date: THURSDAY },
  });
  const stretch: Stretch = { itemId: 'post', edge: 'start', columns: -1, scale: 'week' };
  const separated = separateRow(stretchItem(plan, stretch), plan, {
    itemId: 'post',
    rowsBy: 'campuses',
    rowId: 'mackenzie',
  });
  expect(item(separated, 'post')).toMatchObject({ date: THURSDAY, endDate: null, labelIds: ['ormeau'] });
  expect(item(separated, 'part').date).toBe(THURSDAY);
  const copy = liveRecords(separated, 'items').find(({ id, title }) => title === 'post' && id !== 'post');
  expect(copy).toMatchObject({ date: '2027-02-04', endDate: THURSDAY, labelIds: ['mackenzie'] });
});

it('keeps an idea’s place in the inbox when only its time changes', () => {
  const plan = testPlan({ first: {}, second: {} });
  const { order } = item(plan, 'first');
  expect(item(updateItem(plan, 'first', { time: '10:00' }), 'first').order).toBe(order);
});

it('marks every change with a later time, and keeps deleted items as marks', () => {
  const plan = testPlan({ post: { date: THURSDAY } });
  const before = item(plan, 'post').updatedAt;
  expect(item(updateItem(plan, 'post', { title: 'New' }), 'post').updatedAt).toBeGreaterThan(before);
  expect(updateItem(plan, 'post', { title: 'post' })).toBe(plan);
  expect(deleteItem(plan, 'post').items.post?.deletedAt).not.toBeNull();
});

it('says why an item can’t be saved', () => {
  const fields = { ...BLANK_ITEM, title: 'Carols' };
  expect(problemWith(fields)).toBeNull();
  expect(problemWith({ ...fields, title: ' ' })).toMatch(/title/);
  expect(problemWith({ ...fields, type: 'event', date: THURSDAY })).toMatch(/time/);
  expect(problemWith({ ...fields, type: 'milestone' })).toMatch(/date/);
  expect(problemWith({ ...fields, date: THURSDAY, endDate: '2027-02-10' })).toMatch(/end date/);
  expect(problemWith({ ...fields, date: THURSDAY, endTime: '18:00' })).toMatch(/start time/);
});

it('checks an end time against the start only when both are on one day', () => {
  const evening = { ...BLANK_ITEM, title: 'Carols', date: THURSDAY, time: '18:00' };
  expect(problemWith({ ...evening, endTime: '20:00' })).toBeNull();
  expect(problemWith({ ...evening, endTime: '18:00' })).toMatch(/end time/);
  expect(problemWith({ ...evening, endDate: THURSDAY, endTime: '14:00' })).toMatch(/end time/);
  expect(problemWith({ ...evening, endDate: '2027-02-12', endTime: '14:00' })).toBeNull();
});

it('keeps events and milestones out of the inbox', () => {
  const plan = testPlan({
    event: { type: 'event', date: THURSDAY, time: '18:00' },
    milestone: { type: 'milestone', date: THURSDAY },
  });
  expect(moveToInbox(plan, 'event')).toBe(plan);
  expect(moveToInbox(plan, 'milestone')).toBe(plan);
});

describe('editItem', () => {
  const plan = testPlan({ post: { date: THURSDAY, endDate: '2027-02-12', labelIds: ['mackenzie'] } });
  const before = item(plan, 'post');

  it('changes only what was edited, so changes made meanwhile are kept', () => {
    const meanwhile = updateItem(plan, 'post', { labelIds: ['logan'] });
    const edited = editItem(meanwhile, 'post', before, { ...before, title: ' New title ' });
    expect(item(edited, 'post')).toMatchObject({ title: 'New title', labelIds: ['logan'] });
  });

  it('drops the end date with the date', () => {
    expect(item(editItem(plan, 'post', before, { ...before, date: null }), 'post').endDate).toBeNull();
  });

  it('refuses a year typed with two digits', () => {
    const after = { ...before, date: '0027-02-11', endDate: null };
    expect(problemWith(after)).toMatch(/year/);
    expect(editItem(plan, 'post', before, after)).toBe(plan);
  });
});

describe('freeOrphans', () => {
  it('makes a sub-item its own item once its parent has gone', () => {
    const plan = testPlan({ parent: { date: '2027-02-11' }, kept: {} });
    const withSub = addSubItem(plan, 'sub', 'parent', 'Added elsewhere');
    // Another device deleted the parent before it knew of the sub-item.
    const merged = freeOrphans(mergePlans(withSub, deleteItem(plan, 'parent')));
    expect(findLive(merged, 'items', 'sub')).toMatchObject({ parentId: null, title: 'Added elsewhere' });
    expect(freeOrphans(merged)).toBe(merged);
    expect(freeOrphans(withSub)).toBe(withSub);
  });
});
