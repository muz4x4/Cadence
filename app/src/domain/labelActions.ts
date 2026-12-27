import { COLOUR_IDS, type ColourId } from './colours';
import { labelsIn } from './facets';
import { createRecord, deleteRecord, updateRecord } from './records';
import type { Plan } from './types';

/** Adds a label to the end of its group, in the first colour the group hasn't used. */
export function addLabel(plan: Plan, id: string, groupId: string, name: string): Plan {
  const siblings = labelsIn(plan, groupId);
  return createRecord(plan, 'labels', id, {
    groupId,
    name,
    description: '',
    colour: nextColour(siblings),
    order: Math.max(-1, ...siblings.map((label) => label.order)) + 1,
  });
}

export function deleteGroup(plan: Plan, id: string): Plan {
  return labelsIn(plan, id).reduce(
    (next, label) => deleteRecord(next, 'labels', label.id),
    deleteRecord(plan, 'groups', id),
  );
}

/** Puts a group's labels in the given order, touching only the ones that move. */
export function reorderLabels(plan: Plan, orderedIds: readonly string[]): Plan {
  return orderedIds.reduce(
    (next, id, order) =>
      next.labels[id]?.order === order ? next : updateRecord(next, 'labels', id, { order }),
    plan,
  );
}

export function nextColour(used: readonly { colour: ColourId }[]): ColourId {
  const free = COLOUR_IDS.find((colour) => !used.some((record) => record.colour === colour));
  return free ?? 'grey';
}
