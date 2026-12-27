import { expect, it } from 'vitest';
import { labelsIn } from './facets';
import { addLabel, deleteGroup, nextColour, reorderLabels } from './labelActions';
import { findLive, liveRecords } from './records';
import { testPlan } from './testPlan';

const plan = testPlan();

it('adds a label last, in a colour the group hasn’t used', () => {
  const added = addLabel(plan, 'city', 'campuses', 'City');
  expect(labelsIn(added, 'campuses').map((label) => label.name)).toEqual([
    'Mackenzie',
    'Ormeau',
    'Logan',
    'City',
  ]);
  expect(findLive(added, 'labels', 'city')?.colour).toBe('red');
});

it('falls back to grey when every colour is used', () => {
  let used: Parameters<typeof nextColour>[0] = [];
  for (let count = 0; count < 12; count++) used = [...used, { colour: nextColour(used) }];
  expect(new Set(used.map(({ colour }) => colour)).size).toBe(12);
  expect(nextColour(used)).toBe('grey');
});

it('reorders labels, touching only the ones that move', () => {
  const reordered = reorderLabels(plan, ['ormeau', 'mackenzie', 'logan']);
  expect(labelsIn(reordered, 'campuses').map(({ id }) => id)).toEqual(['ormeau', 'mackenzie', 'logan']);
  expect(reordered.labels.logan).toBe(plan.labels.logan);
});

it('deletes a group with its labels, and no others', () => {
  const deleted = deleteGroup(plan, 'campuses');
  expect(findLive(deleted, 'groups', 'campuses')).toBeUndefined();
  expect(liveRecords(deleted, 'labels').map(({ id }) => id)).toEqual(['facebook', 'email']);
});
