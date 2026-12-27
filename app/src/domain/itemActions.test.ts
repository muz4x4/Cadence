import { describe, expect, it } from 'vitest';
import { columnOf } from './columns';
import { subItemsOf } from './grid';
import {
  addSubItem,
  BLANK_ITEM,
  deleteItem,
  duplicateItem,
  editItem,
  moveOnGrid,
  moveToInbox,
  placeOnGrid,
  problemWith,
  separateRow,
  setParent,
  updateItem,
} from './itemActions';
import { findLive, liveRecords } from './records';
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
    expect(subItemsOf(copied, 'copy').map((sub) => sub.title)).toEqual(['undated', 'section']);
    expect(liveRecords(deleteItem(plan, 'email'), 'items').map(({ id }) => id)).toEqual(['other']);
  });

  it('go one level deep', () => {
    expect(setParent(plan, 'email', 'other')).toBe(plan);
    expect(setParent(plan, 'other', 'section')).toBe(plan);
    expect(setParent(plan, 'other', 'other')).toBe(plan);
    expect(item(setParent(plan, 'section', 'other'), 'section').parentId).toBe('other');
    expect(item(setParent(plan, 'undated', null), 'undated')).toMatchObject({
      parentId: null,
      date: THURSDAY,
    });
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
});

it('separates one campus of a shared item that was dragged', () => {
  const plan = testPlan({
    post: { date: THURSDAY, labelIds: ['facebook', 'mackenzie', 'ormeau'] },
    part: { parentId: 'post', date: THURSDAY, labelIds: ['mackenzie', 'ormeau'] },
  });
  const separated = separateRow(move(plan, 'post', { columns: 1 }), {
    itemId: 'post',
    rowsBy: 'campuses',
    rowId: 'mackenzie',
    oldDate: THURSDAY,
  });
  expect(item(separated, 'post')).toMatchObject({ date: THURSDAY, labelIds: ['facebook', 'ormeau'] });
  expect(item(separated, 'part')).toMatchObject({ date: THURSDAY, labelIds: ['ormeau'] });

  const copy = liveRecords(separated, 'items').find(({ id, title }) => title === 'post' && id !== 'post');
  expect(copy).toMatchObject({ date: '2027-02-18', labelIds: ['facebook', 'mackenzie'] });
  expect(subItemsOf(separated, copy?.id ?? '')).toMatchObject([
    { date: '2027-02-18', labelIds: ['mackenzie'] },
  ]);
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
