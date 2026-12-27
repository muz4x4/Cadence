import { describe, expect, it } from 'vitest';
import { columnOf } from './columns';
import { buildRows, defaultsFor, inboxItems, isShown, visibleMilestones } from './grid';
import { deleteRecord, updateRecord } from './records';
import { testPlan, weekView } from './testPlan';
import type { Plan, ViewSettings } from './types';

const WEEK = columnOf('2027-02-11', 'week');
const RANGE = { first: WEEK - 5, last: WEEK + 5 };

/** The grid as { row name: { weeks from the test week: titles } }. */
function shown(plan: Plan, settings: ViewSettings = weekView) {
  return Object.fromEntries(
    buildRows(plan, settings, RANGE).map((row) => [
      row.option?.name ?? 'Unassigned',
      Object.fromEntries([...row.cells].map(([column, items]) => [column - WEEK, items.map((i) => i.title)])),
    ]),
  );
}

/** The joined items as { row name: bars }, in weeks from the test week. */
function bars(plan: Plan) {
  return Object.fromEntries(
    buildRows(plan, weekView, RANGE).map((row) => [
      row.option?.name ?? 'Unassigned',
      row.bars.map(({ item, from, to, lane }) => ({
        title: item.title,
        from: from - WEEK,
        to: to - WEEK,
        lane,
      })),
    ]),
  );
}

describe('buildRows', () => {
  it('shows an item in every row it is labelled for, and Unassigned last', () => {
    const plan = testPlan({
      shared: { date: '2027-02-11', labelIds: ['north', 'west'] },
      loose: { date: '2027-02-11', labelIds: ['facebook'] },
    });
    expect(shown(plan)).toEqual({
      North: { 0: ['shared'] },
      South: {},
      West: { 0: ['shared'] },
      Unassigned: { 0: ['loose'] },
    });
    expect(Object.keys(shown(plan)).at(-1)).toBe('Unassigned');
  });

  it('joins a span across every week it touches, even one that started long ago', () => {
    const plan = testPlan({
      span: { date: '2027-02-14', endDate: '2027-02-22', labelIds: ['south'] },
      long: { date: '2020-01-01', endDate: '2027-01-12', labelIds: ['west'] },
    });
    expect(bars(plan).South).toEqual([{ title: 'span', from: 0, to: 2, lane: 0 }]);
    expect(bars(plan).West).toMatchObject([{ title: 'long', to: -4 }]);
    expect(shown(plan)).toMatchObject({ South: {}, West: {} });
  });

  it('joins only what crosses columns: three days in one week are a bar by day, a card by week', () => {
    const plan = testPlan({ camp: { date: '2027-02-10', endDate: '2027-02-12', labelIds: ['west'] } });
    expect(shown(plan).West).toEqual({ 0: ['camp'] });
    expect(bars(plan).West).toEqual([]);
    const day = columnOf('2027-02-10', 'day');
    const byDay = buildRows(plan, { ...weekView, scale: 'day' }, { first: day, last: day });
    expect(byDay.find((row) => row.option?.id === 'west')?.bars).toMatchObject([{ from: day, to: day + 2 }]);
  });

  it('gives overlapping bars lanes of their own, and reuses a lane once it is free', () => {
    const span = (date: string, endDate: string) => ({ date, endDate, labelIds: ['west'] });
    const plan = testPlan({
      a: span('2027-02-08', '2027-02-16'),
      b: span('2027-02-15', '2027-02-28'),
      c: span('2027-02-22', '2027-03-07'),
      same: { ...span('2027-02-08', '2027-02-16'), labelIds: ['south'] },
    });
    expect(bars(plan).West?.map(({ title, lane }) => [title, lane])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 0],
    ]);
    expect(bars(plan).South).toMatchObject([{ lane: 0 }]);
  });

  it('leaves out what falls wholly outside the columns drawn', () => {
    const plan = testPlan({
      before: { date: '2026-01-01', endDate: '2026-02-01', labelIds: ['west'] },
      after: { date: '2028-01-01', labelIds: ['west'] },
    });
    expect([bars(plan).West, shown(plan).West]).toEqual([[], {}]);
  });

  it('matches any tick within a group and every group across them', () => {
    const plan = testPlan({
      a: { date: '2027-02-11', labelIds: ['north', 'facebook'] },
      b: { date: '2027-02-11', labelIds: ['south', 'facebook'] },
      c: { date: '2027-02-11', labelIds: ['north', 'email'] },
    });
    const settings = { ...weekView, filterIds: ['north', 'south', 'facebook'] };
    expect(shown(plan, settings)).toEqual({ North: { 0: ['a'] }, South: { 0: ['b'] } });
  });

  it('sends items to Unassigned when their label is deleted', () => {
    const plan = testPlan({ a: { date: '2027-02-11', labelIds: ['west'] } });
    expect(shown(deleteRecord(plan, 'labels', 'west')).Unassigned).toEqual({ 0: ['a'] });
  });

  it('hides items that belong only to archived projects', () => {
    const plan = testPlan({
      a: { date: '2027-02-11', projectIds: ['carols'] },
      b: { date: '2027-02-11', projectIds: ['carols', 'appeal'] },
    });
    const archived = updateRecord(plan, 'projects', 'carols', { archived: true });
    expect(shown(archived).Unassigned).toEqual({ 0: ['b'] });
    expect(isShown(archived, weekView, 'a')).toBe(false);
    expect(isShown(archived, weekView, 'b')).toBe(true);
  });

  it('still shows an archived project’s items in a view that asks for it', () => {
    const plan = testPlan({
      a: { date: '2027-02-11', projectIds: ['carols'] },
      other: { date: '2027-02-11' },
    });
    const archived = updateRecord(plan, 'projects', 'carols', { archived: true });
    const settings = { ...weekView, filterIds: ['carols'] };
    expect(shown(archived, settings).Unassigned).toEqual({ 0: ['a'] });
    expect(isShown(archived, settings, 'a')).toBe(true);
  });
});

it('hides archived items, labels and groups, and brings back a ticked label', () => {
  const plan = testPlan({
    kept: { date: '2027-02-11', labelIds: ['west'] },
    away: { date: '2027-02-11', labelIds: ['north'] },
  });
  const put = (collection: 'items' | 'labels' | 'groups', id: string) =>
    updateRecord(plan, collection, id, { archived: true });

  expect(shown(put('items', 'away')).North).toEqual({});
  const noWest = put('labels', 'west');
  expect(Object.keys(shown(noWest))).toEqual(['North', 'South', 'Unassigned']);
  expect(shown(noWest).Unassigned).toEqual({ 0: ['kept'] });
  expect(shown(noWest, { ...weekView, filterIds: ['west'] })).toEqual({ West: { 0: ['kept'] } });
  expect(Object.keys(shown(put('groups', 'campuses')))).toEqual(['Facebook', 'Email', 'Unassigned']);
});

it('keeps undated items in the inbox and out of the grid', () => {
  const plan = testPlan({ idea: { labelIds: ['north'] } });
  expect(inboxItems(plan).map((item) => item.title)).toEqual(['idea']);
  expect(shown(plan).North).toEqual({});
});

it('shows a private milestone only when its project is ticked', () => {
  const milestone = { type: 'milestone' as const, date: '2027-02-11' };
  const plan = testPlan({
    'no project': milestone,
    private: { ...milestone, projectIds: ['carols'] },
    public: { ...milestone, projectIds: ['carols'], showEverywhere: true },
  });
  const titles = (filterIds: string[]) =>
    visibleMilestones(plan, { ...weekView, filterIds }).map((item) => item.title);
  expect(titles([])).toEqual(['no project', 'public']);
  expect(titles(['carols'])).toEqual(['no project', 'private', 'public']);
  expect(titles(['appeal'])).toEqual(['no project', 'public']);
});

it('starts a new item with the labels and project being filtered', () => {
  const settings = { ...weekView, filterIds: ['north', 'facebook', 'carols'] };
  expect(defaultsFor(testPlan(), settings)).toEqual({
    labelIds: ['north', 'facebook'],
    projectIds: ['carols'],
  });
});
