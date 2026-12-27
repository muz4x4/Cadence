import { deleteItem } from './itemActions';
import { type Collection, deleteRecord, findLive, liveRecords, updateRecord } from './records';
import type { Plan } from './types';

/** Putting things away, bringing them back, and deleting them. */

export interface RecordRef {
  readonly collection: Collection;
  readonly id: string;
}

/** Hides a record without changing anything that uses it, so it can come back as it was. */
export const archive = (plan: Plan, { collection, id }: RecordRef): Plan =>
  updateRecord(plan, collection, id, { archived: true });

export const restore = (plan: Plan, { collection, id }: RecordRef): Plan =>
  updateRecord(plan, collection, id, { archived: false });

/** Deletes a record. A group takes its labels with it, but items only lose the label. */
export function remove(plan: Plan, { collection, id }: RecordRef): Plan {
  if (collection === 'items') return deleteItem(plan, id);
  const labels = collection === 'groups' ? labelIdsOf(plan, id) : [];
  return labels.reduce(
    (next, labelId) => deleteRecord(next, 'labels', labelId),
    deleteRecord(plan, collection, id),
  );
}

/** How many items use a record. For an item, how many sub-items it holds. */
export function countUses(plan: Plan, { collection, id }: RecordRef): number {
  const items = liveRecords(plan, 'items');
  switch (collection) {
    case 'groups': {
      const labels = labelIdsOf(plan, id);
      return items.filter((item) => item.labelIds.some((labelId) => labels.includes(labelId))).length;
    }
    case 'labels':
      return items.filter((item) => item.labelIds.includes(id)).length;
    case 'projects':
      return items.filter((item) => item.projectIds.includes(id)).length;
    case 'items':
      return items.filter((item) => item.parentId === id).length;
    case 'views':
      return 0;
  }
}

export interface ArchivedRecord extends RecordRef {
  readonly name: string;
}

/** Everything put away, by name. Something inside an archived group or item comes back with it. */
export function listArchived(plan: Plan): ArchivedRecord[] {
  const isArchived = (collection: Collection, id: string | null) =>
    id !== null && findLive(plan, collection, id)?.archived === true;
  const named = (collection: 'groups' | 'projects' | 'views') =>
    liveRecords(plan, collection).map(({ id, name, archived }) => ({ collection, id, name, archived }));

  const labels = liveRecords(plan, 'labels')
    .filter((label) => !isArchived('groups', label.groupId))
    .map(({ id, name, archived }) => ({ collection: 'labels' as const, id, name, archived }));
  const items = liveRecords(plan, 'items')
    .filter((item) => !isArchived('items', item.parentId))
    .map(({ id, title, archived }) => ({ collection: 'items' as const, id, name: title, archived }));

  return [...named('groups'), ...labels, ...named('projects'), ...named('views'), ...items]
    .filter((record) => record.archived)
    .map(({ collection, id, name }) => ({ collection, id, name }));
}

const labelIdsOf = (plan: Plan, groupId: string): string[] =>
  liveRecords(plan, 'labels')
    .filter((label) => label.groupId === groupId)
    .map((label) => label.id);
