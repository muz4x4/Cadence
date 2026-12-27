import { describe, expect, it } from 'vitest';
import { columnOf } from './columns';
import { buildRows } from './grid';
import { reorderItem } from './itemActions';
import { moveBefore } from './order';
import { activeRecords, findLive } from './records';
import { testPlan, weekView } from './testPlan';
import type { Plan, TimeScale } from './types';

/** The labels in a group, given these positions, after one is moved. */
function moved(positions: Record<string, number>, id: string, beforeId: string | null) {
  const plan = testPlan();
  const siblings = Object.entries(positions).map(([key, position]) => ({ id: key, position }));
  const next = moveBefore(plan, 'labels', siblings, id, beforeId);
  const written = Object.keys(positions).filter((key) => next.labels[key] !== plan.labels[key]);
  const positionIn = (key: string) =>
    written.includes(key) ? (next.labels[key]?.order ?? 0) : (positions[key] ?? 0);
  return { order: Object.keys(positions).sort((a, b) => positionIn(a) - positionIn(b)), written };
}

describe('moveBefore', () => {
  const spread = { mackenzie: 10, ormeau: 20, logan: 30 };

  it.each([
    ['between two', 'logan', 'ormeau', ['mackenzie', 'logan', 'ormeau']],
    ['to the start', 'logan', 'mackenzie', ['logan', 'mackenzie', 'ormeau']],
    ['to the end', 'mackenzie', null, ['ormeau', 'logan', 'mackenzie']],
  ])('moves one %s, and writes nothing else', (_, id, beforeId, order) => {
    expect(moved(spread, id, beforeId)).toEqual({ order, written: [id] });
  });

  it('makes room between neighbours that share a position', () => {
    const tied = { mackenzie: 5, ormeau: 5, facebook: 5, logan: 9 };
    const { order, written } = moved(tied, 'logan', 'ormeau');
    expect(order).toEqual(['mackenzie', 'logan', 'ormeau', 'facebook']);
    expect(written).not.toContain('mackenzie');
  });

  it('still finds room after many moves into the same gap', () => {
    let plan = testPlan();
    const list = () =>
      activeRecords(plan, 'labels')
        .filter((label) => label.groupId === 'campuses')
        .sort((a, b) => a.order - b.order)
        .map(({ id, order }) => ({ id, position: order }));
    for (let count = 0; count < 200; count++) {
      const [first, second, third] = list();
      if (!first || !second || !third) throw new Error('Three campuses');
      plan = moveBefore(plan, 'labels', list(), third.id, second.id);
      expect(list().map(({ id }) => id)).toEqual([first.id, third.id, second.id]);
    }
  });
});

it('keeps an order set in one week sensible in the month', () => {
  const plan = testPlan({
    monday: { date: '2027-02-08' },
    thursday: { date: '2027-02-11' },
    'week after': { date: '2027-02-15' },
    'week before': { date: '2027-02-04' },
  });
  const cell = (from: Plan, scale: TimeScale) => {
    const column = columnOf('2027-02-08', scale);
    const rows = buildRows(from, { ...weekView, scale }, { first: column, last: column });
    return rows.at(-1)?.cells.get(column) ?? [];
  };
  const reordered = reorderItem(plan, cell(plan, 'week'), 'thursday', 'monday');
  expect(cell(reordered, 'week').map(({ id }) => id)).toEqual(['thursday', 'monday']);
  expect(cell(reordered, 'month').map(({ id }) => id)).toEqual([
    'week before',
    'thursday',
    'monday',
    'week after',
  ]);
  expect(findLive(reordered, 'items', 'monday')).toBe(findLive(plan, 'items', 'monday'));
});
