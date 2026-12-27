import { expect, it } from 'vitest';
import { COLOUR_IDS } from './colours';
import { labelsIn, listFacets, PROJECTS } from './facets';
import {
  addGroup,
  addLabel,
  addProject,
  addView,
  chooseDoneLabel,
  choosePriorityGroup,
  moveInList,
} from './listActions';
import { findLive, liveRecords } from './records';
import { testPlan, weekView } from './testPlan';

const plan = testPlan();

it('adds a label last, in a colour the group hasn’t used', () => {
  const added = addLabel(plan, 'city', 'campuses', 'City');
  expect(labelsIn(added, 'campuses').map((label) => label.name)).toEqual([
    'Mackenzie',
    'Ormeau',
    'Logan',
    'City',
  ]);
  const used = labelsIn(plan, 'campuses').map(({ colour }) => colour);
  expect(used).not.toContain(findLive(added, 'labels', 'city')?.colour);
});

it('falls back to grey when every colour is used', () => {
  let full = addGroup(plan, 'many', 'Many');
  for (let count = 0; count <= COLOUR_IDS.length; count++)
    full = addLabel(full, `l${count}`, 'many', `${count}`);
  const colours = labelsIn(full, 'many').map(({ colour }) => colour);
  expect(new Set(colours).size).toBe(COLOUR_IDS.length);
  expect(colours.at(-1)).toBe('grey');
});

it('adds groups, projects and views to the end of their lists', () => {
  let added = addGroup(plan, 'aaa', 'Aaa');
  added = addProject(added, 'aab', 'Aab');
  added = addView(added, 'aac', 'Aac', weekView);
  expect(listFacets(added).map(({ id }) => id)).toEqual(['campuses', 'channels', 'aaa', PROJECTS]);
  expect(listFacets(added).at(-1)?.options.at(-1)?.id).toBe('aab');
  expect(findLive(added, 'views', 'aac')).toMatchObject({ starred: false, settings: weekView });
});

it('reorders labels, touching only the one that moves', () => {
  const ids = ['mackenzie', 'ormeau', 'logan'];
  const reordered = moveInList(plan, 'labels', ids, 'ormeau', 'mackenzie');
  expect(labelsIn(reordered, 'campuses').map(({ id }) => id)).toEqual(['ormeau', 'mackenzie', 'logan']);
  expect(reordered.labels.logan).toBe(plan.labels.logan);
  expect(reordered.labels.mackenzie).toBe(plan.labels.mackenzie);
});

it('has at most one label that means done, and one priority group', () => {
  const done = (from: typeof plan) => liveRecords(from, 'labels').filter(({ meansDone }) => meansDone);
  const chosen = chooseDoneLabel(chooseDoneLabel(plan, 'facebook'), 'email');
  expect(done(chosen).map(({ id }) => id)).toEqual(['email']);
  expect(done(chooseDoneLabel(chosen, null))).toEqual([]);

  const priorities = choosePriorityGroup(choosePriorityGroup(plan, 'campuses'), 'channels');
  const groups = liveRecords(priorities, 'groups').filter(({ isPriorities }) => isPriorities);
  expect(groups.map(({ id }) => id)).toEqual(['channels']);
});
