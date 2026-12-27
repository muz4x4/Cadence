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
      shared: { date: '2027-02-11', labelIds: ['mackenzie', 'logan'] },
      loose: { date: '2027-02-11', labelIds: ['facebook'] },
    });
    expect(shown(plan)).toEqual({
      Mackenzie: { 0: ['shared'] },
      Ormeau: {},
      Logan: { 0: ['shared'] },
      Unassigned: { 0: ['loose'] },
    });
    expect(Object.keys(shown(plan)).at(-1)).toBe('Unassigned');
  });

  it('joins a span across every week it touches, even one that started long ago', () => {
    const plan = testPlan({
      span: { date: '2027-02-14', endDate: '2027-02-22', labelIds: ['ormeau'] },
      long: { date: '2020-01-01', endDate: '2027-01-12', labelIds: ['logan'] },
    });
    expect(bars(plan).Ormeau).toEqual([{ title: 'span', from: 0, to: 2, lane: 0 }]);
    expect(bars(plan).Logan).toMatchObject([{ title: 'long', to: -4 }]);
    expect(shown(plan)).toMatchObject({ Ormeau: {}, Logan: {} });
  });

  it('joins only what crosses columns: three days in one week are a bar by day, a card by week', () => {
    const plan = testPlan({ camp: { date: '2027-02-10', endDate: '2027-02-12', labelIds: ['logan'] } });
    expect(shown(plan).Logan).toEqual({ 0: ['camp'] });
    expect(bars(plan).Logan).toEqual([]);
    const day = columnOf('2027-02-10', 'day');
    const byDay = buildRows(plan, { ...weekView, scale: 'day' }, { first: day, last: day });
    expect(byDay.find((row) => row.option?.id === 'logan')?.bars).toMatchObject([{ from: day, to: day + 2 }]);
  });

  it('gives overlapping bars lanes of their own, and reuses a lane once it is free', () => {
    const span = (date: string, endDate: string) => ({ date, endDate, labelIds: ['logan'] });
    const plan = testPlan({
      a: span('2027-02-08', '2027-02-16'),
      b: span('2027-02-15', '2027-02-28'),
      c: span('2027-02-22', '2027-03-07'),
      same: { ...span('2027-02-08', '2027-02-16'), labelIds: ['ormeau'] },
    });
    expect(bars(plan).Logan?.map(({ title, lane }) => [title, lane])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 0],
    ]);
    expect(bars(plan).Ormeau).toMatchObject([{ lane: 0 }]);
  });

  it('leaves out what falls wholly outside the columns drawn', () => {
    const plan = testPlan({
      before: { date: '2026-01-01', endDate: '2026-02-01', labelIds: ['logan'] },
      after: { date: '2028-01-01', labelIds: ['logan'] },
    });
    expect([bars(plan).Logan, shown(plan).Logan]).toEqual([[], {}]);
  });

  it('matches any tick within a group and every group across them', () => {
    const plan = testPlan({
      a: { date: '2027-02-11', labelIds: ['mackenzie', 'facebook'] },
      b: { date: '2027-02-11', labelIds: ['ormeau', 'facebook'] },
      c: { date: '2027-02-11', labelIds: ['mackenzie', 'email'] },
    });
    const settings = { ...weekView, filterIds: ['mackenzie', 'ormeau', 'facebook'] };
    expect(shown(plan, settings)).toEqual({ Mackenzie: { 0: ['a'] }, Ormeau: { 0: ['b'] } });
  });

  it('sends items to Unassigned when their label is deleted', () => {
    const plan = testPlan({ a: { date: '2027-02-11', labelIds: ['logan'] } });
    expect(shown(deleteRecord(plan, 'labels', 'logan')).Unassigned).toEqual({ 0: ['a'] });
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
    kept: { date: '2027-02-11', labelIds: ['logan'] },
    away: { date: '2027-02-11', labelIds: ['mackenzie'] },
  });
  const put = (collection: 'items' | 'labels' | 'groups', id: string) =>
    updateRecord(plan, collection, id, { archived: true });

  expect(shown(put('items', 'away')).Mackenzie).toEqual({});
  const noLogan = put('labels', 'logan');
  expect(Object.keys(shown(noLogan))).toEqual(['Mackenzie', 'Ormeau', 'Unassigned']);
  expect(shown(noLogan).Unassigned).toEqual({ 0: ['kept'] });
  expect(shown(noLogan, { ...weekView, filterIds: ['logan'] })).toEqual({ Logan: { 0: ['kept'] } });
  expect(Object.keys(shown(put('groups', 'campuses')))).toEqual(['Facebook', 'Email', 'Unassigned']);
});

it('keeps undated items in the inbox and out of the grid', () => {
  const plan = testPlan({ idea: { labelIds: ['mackenzie'] } });
  expect(inboxItems(plan).map((item) => item.title)).toEqual(['idea']);
  expect(shown(plan).Mackenzie).toEqual({});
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
  const settings = { ...weekView, filterIds: ['mackenzie', 'facebook', 'carols'] };
  expect(defaultsFor(testPlan(), settings)).toEqual({
    labelIds: ['mackenzie', 'facebook'],
    projectIds: ['carols'],
  });
});
