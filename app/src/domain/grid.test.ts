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

  it('shows a span in every week it touches, even one that started long ago', () => {
    const plan = testPlan({
      span: { date: '2027-02-14', endDate: '2027-02-22', labelIds: ['ormeau'] },
      long: { date: '2020-01-01', endDate: '2027-01-12', labelIds: ['logan'] },
    });
    expect(shown(plan).Ormeau).toEqual({ 0: ['span'], 1: ['span'], 2: ['span'] });
    expect(shown(plan).Logan).toEqual({ [-5]: ['long'], [-4]: ['long'] });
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
