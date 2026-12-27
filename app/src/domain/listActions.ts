import { COLOUR_IDS, type ColourId } from './colours';
import { labelsIn } from './facets';
import { byOrder, lastOrder, moveBefore } from './order';
import { activeRecords, createRecord, liveRecords, updateRecord } from './records';
import type { Plan, ViewSettings } from './types';

/** What can be done to the lists: groups, their labels, projects and saved views. */

export type ListName = 'groups' | 'labels' | 'projects' | 'views';

export const addGroup = (plan: Plan, id: string, name: string): Plan =>
  createRecord(plan, 'groups', id, {
    name,
    order: lastOrder(plan, 'groups'),
    archived: false,
    isPriorities: false,
  });

/** Adds a label to the end of its group, in the first colour the group hasn't used. */
export const addLabel = (plan: Plan, id: string, groupId: string, name: string): Plan =>
  createRecord(plan, 'labels', id, {
    groupId,
    name,
    description: '',
    colour: nextColour(labelsIn(plan, groupId)),
    order: lastOrder(plan, 'labels'),
    archived: false,
    meansDone: false,
  });

export const addProject = (plan: Plan, id: string, name: string): Plan =>
  createRecord(plan, 'projects', id, {
    name,
    colour: nextColour(activeRecords(plan, 'projects')),
    start: null,
    end: null,
    order: lastOrder(plan, 'projects'),
    archived: false,
  });

export const addView = (plan: Plan, id: string, name: string, settings: ViewSettings): Plan =>
  createRecord(plan, 'views', id, {
    name,
    starred: false,
    settings,
    order: lastOrder(plan, 'views'),
    archived: false,
  });

/** Puts a record just before another in the list of `ids` she is looking at, or last in it. */
export function moveInList(
  plan: Plan,
  list: ListName,
  ids: readonly string[],
  id: string,
  beforeId: string | null,
): Plan {
  const siblings = activeRecords(plan, list)
    .filter((record) => ids.includes(record.id))
    .sort(byOrder)
    .map((record) => ({ id: record.id, position: record.order }));
  return moveBefore(plan, list, siblings, id, beforeId);
}

/** Chooses the label that means finished, or none. */
export const chooseDoneLabel = (plan: Plan, labelId: string | null): Plan =>
  liveRecords(plan, 'labels').reduce(
    (next, { id }) => updateRecord(next, 'labels', id, { meansDone: id === labelId }),
    plan,
  );

/** Chooses the group that holds her priorities, or none. */
export const choosePriorityGroup = (plan: Plan, groupId: string | null): Plan =>
  liveRecords(plan, 'groups').reduce(
    (next, { id }) => updateRecord(next, 'groups', id, { isPriorities: id === groupId }),
    plan,
  );

function nextColour(used: readonly { colour: ColourId }[]): ColourId {
  const free = COLOUR_IDS.find((colour) => !used.some((record) => record.colour === colour));
  return free ?? 'grey';
}
