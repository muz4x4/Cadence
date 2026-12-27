import { expect, it } from 'vitest';
import { deleteRecord, updateRecord } from './records';
import { testPlan, weekView } from './testPlan';
import { defaultView, withoutDeleted } from './views';

it('starts with the first two groups that aren’t archived', () => {
  const plan = testPlan();
  expect(defaultView(plan)).toMatchObject({ rowsBy: 'campuses', colourBy: 'channels' });
  const archived = updateRecord(plan, 'groups', 'campuses', { archived: true });
  expect(defaultView(archived)).toMatchObject({ rowsBy: 'channels', colourBy: 'channels' });
});

it('unticks what has been deleted, and otherwise leaves the view as it is', () => {
  const view = { ...weekView, filterIds: ['mackenzie', 'carols'] };
  const plan = testPlan();
  expect(withoutDeleted(plan, view)).toBe(view);
  expect(withoutDeleted(deleteRecord(plan, 'labels', 'mackenzie'), view).filterIds).toEqual(['carols']);
});
