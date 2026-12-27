import { expect, it } from 'vitest';
import { redoStep, stepBetween, undoStep } from './history';
import { addItem, BLANK_ITEM, deleteItem, updateItem } from './itemActions';
import { findLive } from './records';
import { testPlan } from './testPlan';
import type { Plan } from './types';

const plan = testPlan({ post: {}, other: {} });
const titles = (from: Plan) => ['post', 'other', 'new'].map((id) => findLive(from, 'items', id)?.title);

it.each<[string, (from: Plan) => Plan]>([
  ['an edit', (from) => updateItem(from, 'post', { title: 'Edited' })],
  ['an addition', (from) => addItem(from, 'new', { ...BLANK_ITEM, title: 'New' })],
  ['a deletion', (from) => deleteItem(from, 'post')],
])('undoes and redoes %s, each time with a later change time', (_, action) => {
  const after = action(plan);
  const step = stepBetween(plan, after);
  const undone = undoStep(after, step);
  const redone = redoStep(undone, step);
  expect(titles(undone)).toEqual(titles(plan));
  expect(titles(redone)).toEqual(titles(after));
  expect(titles(undoStep(redone, step))).toEqual(titles(plan));

  const [changed] = step;
  const timeIn = (from: Plan) => from.items[changed?.after.id ?? '']?.updatedAt ?? 0;
  expect(timeIn(undone)).toBeGreaterThan(timeIn(after));
  expect(timeIn(redone)).toBeGreaterThan(timeIn(undone));
});

it('remembers only what changed', () => {
  const step = stepBetween(plan, updateItem(plan, 'post', { title: 'Edited' }));
  expect(step.map(({ collection, after }) => [collection, after.id])).toEqual([['items', 'post']]);
});

it('leaves a field alone if it has been changed again since', () => {
  const after = updateItem(plan, 'post', { title: 'Mine', description: 'Mine' });
  const since = updateItem(after, 'post', { title: 'Theirs' });
  const undone = undoStep(since, stepBetween(plan, after));
  expect(findLive(undone, 'items', 'post')).toMatchObject({ title: 'Theirs', description: '' });
});
