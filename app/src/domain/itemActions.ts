import { columnOf, columnStart, shiftByColumns } from './columns';
import { addDays, daysBetween } from './dates';
import { listFacets, optionsOf, pickFacet, type RowId, withOptions } from './facets';
import { subItemsOf } from './grid';
import { createRecord, deleteRecord, type Fields, findLive, newId, updateRecord } from './records';
import type { IsoDate, Item, Plan, TimeScale } from './types';

/**
 * Everything that can be done to an item. Each action takes a plan and returns a new one, and knows
 * nothing about the screens, so anything else (such as Claude) can use the same actions later.
 */

export type ItemFields = Fields<'items'>;

export const BLANK_ITEM: ItemFields = {
  type: 'item',
  title: '',
  description: '',
  date: null,
  endDate: null,
  time: null,
  labelIds: [],
  projectIds: [],
  parentId: null,
  showEverywhere: false,
};

/** Why an item can't be saved as it stands, or null if it can. */
export function problemWith(fields: ItemFields): string | null {
  if (!fields.title.trim()) return 'Give it a title.';
  if (fields.type === 'event' && !(fields.date && fields.time)) return 'An event needs a date and a time.';
  if (fields.type === 'milestone' && !fields.date) return 'A milestone needs a date.';
  if (fields.endDate && (!fields.date || fields.endDate < fields.date)) {
    return 'The end date must be on or after the start date.';
  }
  return null;
}

export const addItem = (plan: Plan, id: string, fields: ItemFields): Plan =>
  createRecord(plan, 'items', id, { ...fields, title: fields.title.trim() });

/** Changes an item. Its sub-items follow: they move by as many days and take the same label changes. */
export function updateItem(plan: Plan, id: string, changes: Partial<ItemFields>): Plan {
  const before = findLive(plan, 'items', id);
  if (!before) return plan;
  const after = { ...before, ...changes };
  return subItemsOf(plan, id).reduce(
    (next, subItem) => updateRecord(next, 'items', subItem.id, followParent(subItem, before, after)),
    updateRecord(plan, 'items', id, changes),
  );
}

export function deleteItem(plan: Plan, id: string): Plan {
  return subItemsOf(plan, id).reduce(
    (next, subItem) => deleteRecord(next, 'items', subItem.id),
    deleteRecord(plan, 'items', id),
  );
}

export function duplicateItem(plan: Plan, id: string, copyId: string): Plan {
  const original = findLive(plan, 'items', id);
  if (!original) return plan;
  return subItemsOf(plan, id).reduce(
    (next, subItem) => createRecord(next, 'items', newId(), { ...fieldsOf(subItem), parentId: copyId }),
    createRecord(plan, 'items', copyId, fieldsOf(original)),
  );
}

/** Where a card was dropped on the grid. */
export interface Drop {
  readonly itemId: string;
  readonly rowsBy: string;
  readonly scale: Exclude<TimeScale, 'year'>;
  readonly toRow: RowId;
  readonly toColumn: number;
}

/** Moves a card already on the grid. It keeps its weekday, and swaps the old row's label for the new one. */
export function moveOnGrid(plan: Plan, drop: Drop & { fromRow: RowId; fromColumn: number }): Plan {
  const item = findLive(plan, 'items', drop.itemId);
  if (!item?.date) return plan;
  const date = shiftByColumns(item.date, drop.toColumn - drop.fromColumn, drop.scale);

  const facet = pickFacet(listFacets(plan), drop.rowsBy);
  const kept = optionsOf(item, facet)
    .map((option) => option.id)
    .filter((id) => id !== drop.fromRow && id !== drop.toRow);
  const relabelled =
    drop.fromRow === drop.toRow ? item : withOptions(item, facet, drop.toRow ? [...kept, drop.toRow] : kept);

  return updateItem(plan, item.id, { ...labelsOf(relabelled), ...reschedule(item, date) });
}

/**
 * Puts an inbox item, or a sub-item pulled out of its parent, on the grid. An undated one gets the
 * first day of the column.
 */
export function placeOnGrid(plan: Plan, drop: Drop): Plan {
  const item = findLive(plan, 'items', drop.itemId);
  if (!item) return plan;
  const known = item.date ?? (item.parentId && findLive(plan, 'items', item.parentId)?.date);
  const date = known
    ? shiftByColumns(known, drop.toColumn - columnOf(known, drop.scale), drop.scale)
    : columnStart(drop.toColumn, drop.scale);

  const facet = pickFacet(listFacets(plan), drop.rowsBy);
  const alreadyInRow = optionsOf(item, facet).some((option) => option.id === drop.toRow);
  const relabelled = alreadyInRow ? item : withOptions(item, facet, drop.toRow ? [drop.toRow] : []);

  return updateItem(plan, item.id, {
    ...labelsOf(relabelled),
    ...reschedule(item, date),
    parentId: null,
  });
}

export const moveToInbox = (plan: Plan, id: string): Plan =>
  updateItem(plan, id, { date: null, endDate: null, time: null });

/** Puts an item inside another, or with null makes a sub-item an item of its own. */
export function setParent(plan: Plan, id: string, parentId: string | null): Plan {
  const item = findLive(plan, 'items', id);
  if (!item || item.parentId === parentId) return plan;
  if (parentId) {
    const parent = findLive(plan, 'items', parentId);
    const fits = parent?.type === 'item' && !parent.parentId && parentId !== id;
    // One level deep: an item with sub-items of its own can't go inside another.
    if (!fits || item.type !== 'item' || subItemsOf(plan, id).length) return plan;
    return updateItem(plan, id, { parentId });
  }
  const oldParent = item.parentId ? findLive(plan, 'items', item.parentId) : undefined;
  return updateItem(plan, id, { parentId: null, date: item.date ?? oldParent?.date ?? null });
}

/**
 * After a shared item has been dragged, moves it for one row only: the item goes back to its old
 * date without that row, and a copy for that row alone keeps the new date.
 */
export function separateRow(
  plan: Plan,
  { itemId, rowsBy, rowId, oldDate }: { itemId: string; rowsBy: string; rowId: string; oldDate: IsoDate },
): Plan {
  const item = findLive(plan, 'items', itemId);
  if (!item) return plan;
  const facet = pickFacet(listFacets(plan), rowsBy);
  const others = optionsOf(item, facet)
    .map((option) => option.id)
    .filter((id) => id !== rowId);

  const copyId = newId();
  const copied = duplicateItem(plan, itemId, copyId);
  const separated = updateItem(copied, copyId, labelsOf(withOptions(item, facet, [rowId])));
  return updateItem(separated, itemId, {
    ...labelsOf(withOptions(item, facet, others)),
    ...reschedule(item, oldDate),
  });
}

/** A new start date, with the end date moved by as many days. */
function reschedule(item: Item, date: IsoDate): Pick<ItemFields, 'date' | 'endDate'> {
  const endDate = item.date && item.endDate ? addDays(item.endDate, daysBetween(item.date, date)) : null;
  return { date, endDate };
}

function followParent(subItem: Item, before: Item, after: Item): Partial<ItemFields> {
  const follow = (own: readonly string[], old: readonly string[], now: readonly string[]) => {
    const kept = own.filter((id) => now.includes(id) || !old.includes(id));
    const added = now.filter((id) => !old.includes(id) && !own.includes(id));
    return [...kept, ...added];
  };
  return {
    labelIds: follow(subItem.labelIds, before.labelIds, after.labelIds),
    projectIds: follow(subItem.projectIds, before.projectIds, after.projectIds),
    ...followDates(subItem, before.date, after.date),
  };
}

function followDates(
  subItem: Item,
  before: IsoDate | null,
  after: IsoDate | null,
): Pick<ItemFields, 'date' | 'endDate' | 'time'> {
  const { date, endDate, time } = subItem;
  if (!date || !before || before === after) return { date, endDate, time };
  if (!after) return { date: null, endDate: null, time: null };
  return { ...reschedule(subItem, addDays(date, daysBetween(before, after))), time };
}

const labelsOf = ({ labelIds, projectIds }: Pick<Item, 'labelIds' | 'projectIds'>) => ({
  labelIds,
  projectIds,
});

function fieldsOf({ id: _id, updatedAt: _updatedAt, deletedAt: _deletedAt, ...fields }: Item): ItemFields {
  return fields;
}
