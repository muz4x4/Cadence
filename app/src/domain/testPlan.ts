import { addItem, BLANK_ITEM, type ItemFields } from './itemActions';
import { createRecord, EMPTY_PLAN } from './records';
import type { Plan, ViewSettings } from './types';

const label = (groupId: string, name: string, order: number) => ({
  groupId,
  name,
  order,
  description: '',
  colour: 'blue' as const,
});

/** Two groups, three campuses, two channels and two projects, with ids that read like names. */
export function testPlan(items: Record<string, Partial<ItemFields>> = {}): Plan {
  let plan = createRecord(EMPTY_PLAN, 'groups', 'campuses', { name: 'Campuses' });
  plan = createRecord(plan, 'groups', 'channels', { name: 'Channels' });
  plan = createRecord(plan, 'labels', 'mackenzie', label('campuses', 'Mackenzie', 0));
  plan = createRecord(plan, 'labels', 'ormeau', label('campuses', 'Ormeau', 1));
  plan = createRecord(plan, 'labels', 'logan', label('campuses', 'Logan', 2));
  plan = createRecord(plan, 'labels', 'facebook', label('channels', 'Facebook', 0));
  plan = createRecord(plan, 'labels', 'email', label('channels', 'Email', 1));
  const project = { colour: 'red' as const, start: null, end: null, archived: false };
  plan = createRecord(plan, 'projects', 'carols', { ...project, name: 'Carols' });
  plan = createRecord(plan, 'projects', 'appeal', { ...project, name: 'Appeal' });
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
