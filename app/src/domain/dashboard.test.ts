import { describe, expect, it } from 'vitest';
import { buildTiles, doneLabel } from './dashboard';
import type { ItemFields } from './itemActions';
import { addGroup, addLabel, chooseDoneLabel, choosePriorityGroup } from './listActions';
import { updateRecord } from './records';
import { testPlan } from './testPlan';
import type { Plan } from './types';

const TODAY = '2027-02-10';

/** The test plan with statuses To write and Done, and priorities High and Low. */
function planWith(items: Record<string, Partial<ItemFields>>): Plan {
  let plan = addGroup(testPlan(items), 'status', 'Status');
  plan = addLabel(plan, 'to write', 'status', 'To write');
  plan = addLabel(plan, 'done', 'status', 'Done');
  plan = addGroup(plan, 'priority', 'Priority');
  plan = addLabel(plan, 'high', 'priority', 'High');
  plan = addLabel(plan, 'low', 'priority', 'Low');
  return choosePriorityGroup(chooseDoneLabel(plan, 'done'), 'priority');
}

const tile = (plan: Plan, id = 'mackenzie') => {
  const found = buildTiles(plan, 'campuses', TODAY).find(({ label }) => label.id === id);
  if (!found) throw new Error(`No tile for ${id}`);
  return found;
};

describe('what needs attention', () => {
  it.each([
    ['late yesterday', '2027-02-09', ['to write'], 'late'],
    ['urgent today', TODAY, ['to write'], 'urgent'],
    ['urgent 7 days away', '2027-02-17', ['to write'], 'urgent'],
    ['fine 8 days away', '2027-02-18', ['to write'], 'fine'],
    ['fine when done, even in the past', '2027-02-09', ['done'], 'fine'],
    ['fine when done, though it was never taken off To write', '2027-02-09', ['to write', 'done'], 'fine'],
    ['fine without a status, but counted', '2027-02-09', [], 'no status'],
    ['fine without a date', null, ['to write'], 'fine'],
  ])('is %s', (_, date, labelIds, kind) => {
    const plan = planWith({ post: { date, labelIds: ['mackenzie', ...labelIds] } });
    expect(tile(plan)).toMatchObject({
      itemCount: 1,
      lateCount: kind === 'late' ? 1 : 0,
      urgentCount: kind === 'urgent' ? 1 : 0,
      withoutStatusCount: kind === 'no status' ? 1 : 0,
    });
  });

  it('counts an item as late only once its last day has passed', () => {
    const labelIds = ['mackenzie', 'to write'];
    const running = { running: { date: '2027-02-08', endDate: TODAY, labelIds } };
    expect(tile(planWith(running))).toMatchObject({ lateCount: 0, urgentCount: 1 });
    const over = { over: { date: '2027-02-08', endDate: '2027-02-09', labelIds } };
    expect(tile(planWith(over))).toMatchObject({ lateCount: 1, urgentCount: 0 });
  });

  it('lists late items first, with high priority leading each part', () => {
    const labelIds = ['mackenzie', 'to write'];
    const high = [...labelIds, 'high'];
    const plan = planWith({
      soon: { date: '2027-02-11', labelIds },
      'soon, high': { date: '2027-02-15', labelIds: high },
      late: { date: '2027-02-01', labelIds },
      'late, high': { date: '2027-02-08', labelIds: high },
      'late, low': { date: '2027-02-02', labelIds: [...labelIds, 'low'] },
    });
    expect(tile(plan).pressing.map(({ item }) => item.title)).toEqual([
      'late, high',
      'late',
      'late, low',
      'soon, high',
      'soon',
    ]);
  });
});

it('puts the label needing most attention first: late, then high priority, then urgent', () => {
  const plan = planWith({
    late: { date: '2027-02-09', labelIds: ['logan', 'to write'] },
    urgent1: { date: '2027-02-11', labelIds: ['mackenzie', 'to write'] },
    urgent2: { date: '2027-02-11', labelIds: ['mackenzie', 'to write'] },
    high: { date: '2027-02-11', labelIds: ['ormeau', 'to write', 'high'] },
  });
  const names = buildTiles(plan, 'campuses', TODAY).map(({ label }) => label.name);
  expect(names).toEqual(['Logan', 'Ormeau', 'Mackenzie']);
});

it('leaves out sub-items, milestones and anything archived', () => {
  const labelIds = ['mackenzie', 'to write'];
  const plan = planWith({
    post: { date: TODAY, labelIds },
    inside: { parentId: 'post', date: TODAY, labelIds },
    milestone: { type: 'milestone', date: TODAY, labelIds },
    away: { date: TODAY, labelIds },
    old: { date: TODAY, labelIds, projectIds: ['carols'] },
  });
  let archived = updateRecord(plan, 'items', 'away', { archived: true });
  archived = updateRecord(archived, 'projects', 'carols', { archived: true });
  archived = updateRecord(archived, 'labels', 'logan', { archived: true });
  expect(tile(archived)).toMatchObject({ itemCount: 1, urgentCount: 1 });
  expect(buildTiles(archived, 'campuses', TODAY)).toHaveLength(2);
});

it('raises no alarms until a label means done, or while its group is archived', () => {
  const late = { late: { date: '2027-02-09', labelIds: ['mackenzie', 'to write'] } };
  const unset = chooseDoneLabel(planWith(late), null);
  const away = updateRecord(planWith(late), 'groups', 'status', { archived: true });
  for (const plan of [unset, away]) {
    expect(doneLabel(plan)).toBeUndefined();
    expect(tile(plan)).toMatchObject({ pressing: [], withoutStatusCount: 0, itemCount: 1 });
  }
});
