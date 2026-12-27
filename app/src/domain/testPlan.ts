import { addItem, BLANK_ITEM, type ItemFields } from './itemActions';
import { addGroup, addLabel, addProject } from './listActions';
import { EMPTY_PLAN } from './records';
import type { Plan, ViewSettings } from './types';

/** Two groups, three campuses, two channels and two projects, with ids that read like names. */
export function testPlan(items: Record<string, Partial<ItemFields>> = {}): Plan {
  let plan = addGroup(EMPTY_PLAN, 'campuses', 'Campuses');
  plan = addGroup(plan, 'channels', 'Channels');
  for (const name of ['Mackenzie', 'Ormeau', 'Logan']) {
    plan = addLabel(plan, name.toLowerCase(), 'campuses', name);
  }
  for (const name of ['Facebook', 'Email']) plan = addLabel(plan, name.toLowerCase(), 'channels', name);
  for (const name of ['Carols', 'Appeal']) plan = addProject(plan, name.toLowerCase(), name);
  return Object.entries(items).reduce(
    (next, [id, fields]) => addItem(next, id, { ...BLANK_ITEM, title: id, ...fields }),
    plan,
  );
}

export const weekView: ViewSettings = {
  scale: 'week',
  rowsBy: 'campuses',
  colourBy: 'channels',
  filterIds: [],
  cardFields: [],
};
