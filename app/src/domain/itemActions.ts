import { columnOf, columnStart, shiftByColumns } from './columns';
import { addDays, daysBetween, isInRange } from './dates';
import { type Labelled, listFacets, optionsOf, pickFacet, type RowId, withOptions } from './facets';
import { moveBefore, positionOf } from './order';
import {
  createRecord,
  deleteRecord,
  type Fields,
  findLive,
  liveRecords,
  newId,
  updateRecord,
} from './records';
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
  endTime: null,
  labelIds: [],
  projectIds: [],
  parentId: null,
  showEverywhere: false,
  order: null,
  archived: false,
};

/** Why an item can't be saved as it stands, or null if it can. */
export function problemWith(draft: ItemFields): string | null {
  const fields = tidy(draft);
  if (!fields.title) return 'Give it a title.';
  if (fields.type === 'event' && !(fields.date && fields.time)) return 'An event needs a date and a time.';
  if (fields.type === 'milestone' && !fields.date) return 'A milestone needs a date.';
  if (![fields.date, fields.endDate].every((date) => !date || isInRange(date))) {
    return 'Check the year: dates run from 2000 to 2099.';
  }
  if (fields.date && fields.endDate && fields.endDate < fields.date) {
    return 'The end date must be on or after the start date.';
  }
  if (fields.endTime && !fields.time) return 'Give it a start time as well as an end time.';
  if (endsTooSoon(fields)) return 'The end time must be after the start time.';
  return null;
}

/** An end time with no end date means the same day. */
const endsTooSoon = ({ date, endDate, time, endTime }: ItemFields): boolean =>
  Boolean(time && endTime && endTime <= time && (!endDate || endDate === date));

/** Adds an item, unless there is a problem with it. */
export function addItem(plan: Plan, id: string, fields: ItemFields): Plan {
  if (problemWith(fields)) return plan;
  const tidied = tidy(fields);
  return createRecord(plan, 'items', id, { ...tidied, order: startingOrder(plan, tidied) });
}

/** Adds an undated sub-item, labelled like its parent. */
export function addSubItem(plan: Plan, id: string, parentId: string, title: string): Plan {
  const parent = findLive(plan, 'items', parentId);
  if (!parent || !canHoldSubItems(parent)) return plan;
  return addItem(plan, id, { ...BLANK_ITEM, title, parentId, ...labelsOf(parent) });
}

/**
 * Saves edits made to a copy of an item. Only what differs from `before` is changed, so an edit
 * made elsewhere in the meantime is kept.
 */
export function editItem(plan: Plan, id: string, before: ItemFields, after: ItemFields): Plan {
  if (problemWith(after)) return plan;
  const { parentId: _parentId, ...changes } = changesBetween(before, tidy(after));
  return updateItem(plan, id, changes);
}

export function changesBetween(before: ItemFields, after: ItemFields): Partial<ItemFields> {
  const keys = Object.keys(BLANK_ITEM) as (keyof ItemFields)[];
  const changed = keys.filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  return Object.fromEntries(changed.map((key) => [key, after[key]]));
}

/** Without a date there is nothing to end, and an end on the same day needs no date of its own. */
const tidy = (fields: ItemFields): ItemFields => ({
  ...fields,
  title: fields.title.trim(),
  endDate: fields.date && fields.endDate !== fields.date ? fields.endDate : null,
  endTime: fields.date ? fields.endTime : null,
});

/** Sub-items go last, new ideas go to the top of the inbox, and anything with a date goes by it. */
function startingOrder(plan: Plan, { parentId, date }: ItemFields): number | null {
  if (parentId) return Math.max(-1, ...allSubItems(plan, parentId).map(positionOf)) + 1;
  if (date) return null;
  const inbox = liveRecords(plan, 'items').filter((item) => !item.parentId && !item.date);
  return Math.min(1, ...inbox.map(positionOf)) - 1;
}

/** Archived ones too, so that whatever happens to an item happens to everything inside it. */
const allSubItems = (plan: Plan, parentId: string): Item[] =>
  liveRecords(plan, 'items').filter((item) => item.parentId === parentId);

/**
 * Changes an item. Its sub-items follow: they move by as many days and take the same label changes.
 * `moveInside` and `makeOwnItem` move it into and out of another.
 */
export function updateItem(plan: Plan, id: string, changes: Partial<Omit<ItemFields, 'parentId'>>): Plan {
  const before = findLive(plan, 'items', id);
  if (!before) return plan;
  const after = { ...before, ...changes };
  return allSubItems(plan, id).reduce(
    (next, subItem) => updateRecord(next, 'items', subItem.id, followParent(subItem, before, after)),
    updateRecord(plan, 'items', id, { ...changes, order: orderAfter(plan, before, after) }),
  );
}

/** An item she has placed by hand keeps its place until its date changes, or its time on that date. */
function orderAfter(plan: Plan, before: Item, after: Item): number | null {
  const stays = before.date === after.date && (!after.date || before.time === after.time);
  return stays || after.parentId ? before.order : startingOrder(plan, after);
}

export function deleteItem(plan: Plan, id: string): Plan {
  return allSubItems(plan, id).reduce(
    (next, subItem) => deleteRecord(next, 'items', subItem.id),
    deleteRecord(plan, 'items', id),
  );
}

export function duplicateItem(plan: Plan, id: string, copyId: string): Plan {
  const original = findLive(plan, 'items', id);
  if (!original) return plan;
  return allSubItems(plan, id).reduce(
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

  const facet = pickFacet(listFacets(plan, item.projectIds), drop.rowsBy);
  const kept = optionsOf(item, facet)
    .map((option) => option.id)
    .filter((id) => id !== drop.fromRow && id !== drop.toRow);
  const relabelled =
    drop.fromRow === drop.toRow ? item : withOptions(item, facet, drop.toRow ? [...kept, drop.toRow] : kept);

  return updateItem(plan, item.id, { ...labelsOf(relabelled), ...reschedule(item, date) });
}

/** Moves one end of an item by whole columns. It can't become shorter than a day. */
export function stretchItem(plan: Plan, { itemId, edge, columns, scale }: Stretch): Plan {
  const item = findLive(plan, 'items', itemId);
  if (!item?.date) return plan;
  const { date, time, endTime } = item;
  const endDate = item.endDate ?? date;
  const start = edge === 'start' ? earlier(shiftByColumns(date, columns, scale), endDate) : date;
  const end = edge === 'end' ? later(shiftByColumns(endDate, columns, scale), date) : endDate;
  if (!isInRange(start) || !isInRange(end)) return plan;

  const stretched = tidy({ ...item, date: start, endDate: end });
  const changes = { date: start, endDate: stretched.endDate };
  // Two times that made sense on different days may not on the same one.
  const times = { time, endTime: endsTooSoon(stretched) ? null : endTime };
  const order = start === date ? item.order : null;
  return updateRecord(plan, 'items', itemId, { ...changes, ...times, order });
}

export interface Stretch {
  readonly itemId: string;
  readonly edge: 'start' | 'end';
  readonly columns: number;
  readonly scale: Exclude<TimeScale, 'year'>;
}

const earlier = (a: IsoDate, b: IsoDate): IsoDate => (a < b ? a : b);
const later = (a: IsoDate, b: IsoDate): IsoDate => (a > b ? a : b);

/** Moves an item to just before one of its neighbours, or to the end. Its date doesn't change. */
export function reorderItem(
  plan: Plan,
  neighbours: readonly Item[],
  id: string,
  beforeId: string | null,
): Plan {
  const placed = neighbours.map((item) => ({ id: item.id, position: positionOf(item) }));
  return moveBefore(plan, 'items', placed, id, beforeId);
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

  const facet = pickFacet(listFacets(plan, item.projectIds), drop.rowsBy);
  const own = optionsOf(item, facet).map((option) => option.id);
  // One label is swapped for the row's. A shared item gains it, so no campus is dropped unseen.
  const kept = drop.toRow && own.length > 1 ? own.filter((id) => id !== drop.toRow) : [];
  const relabelled = withOptions(item, facet, drop.toRow ? [...kept, drop.toRow] : []);

  const freed = updateRecord(plan, 'items', item.id, { parentId: null, order: null });
  return updateItem(freed, item.id, { ...labelsOf(relabelled), ...reschedule(item, date) });
}

const canBeUndated = (item: Item): boolean => item.type === 'item';

/** Takes an item's date away. Events and milestones must have one, so they stay put. */
export function moveToInbox(plan: Plan, id: string): Plan {
  const item = findLive(plan, 'items', id);
  if (!item || !canBeUndated(item)) return plan;
  const freed = updateRecord(plan, 'items', id, { parentId: null });
  const undated = updateItem(freed, id, { date: null, endDate: null, time: null, endTime: null });
  // A sub-item may have had no date to lose, but it still has to join the inbox's order.
  return updateRecord(undated, 'items', id, { order: startingOrder(plan, { ...BLANK_ITEM }) });
}

/** Moves a sub-item into another item, where it takes on that item's labels and dates. */
export function moveInside(plan: Plan, id: string, parentId: string): Plan {
  const subItem = findLive(plan, 'items', id);
  const oldParent = subItem?.parentId ? findLive(plan, 'items', subItem.parentId) : undefined;
  const parent = findLive(plan, 'items', parentId);
  if (!subItem || !oldParent || !parent || oldParent.id === parentId || !canHoldSubItems(parent)) return plan;
  const order = startingOrder(plan, { ...subItem, parentId });
  return updateRecord(plan, 'items', id, { ...followParent(subItem, oldParent, parent), parentId, order });
}

/** Makes a sub-item an item of its own, on its parent's day if it had none. */
export function makeOwnItem(plan: Plan, id: string): Plan {
  const subItem = findLive(plan, 'items', id);
  if (!subItem?.parentId) return plan;
  const date = subItem.date ?? findLive(plan, 'items', subItem.parentId)?.date ?? null;
  const order = startingOrder(plan, { ...subItem, parentId: null, date });
  return updateRecord(plan, 'items', id, { parentId: null, date, order });
}

/**
 * Frees sub-items whose parent has gone, which would otherwise show nowhere. It happens when one
 * device deletes an item while another is adding to it.
 */
export function freeOrphans(plan: Plan): Plan {
  const orphans = liveRecords(plan, 'items').filter(({ parentId }) => {
    const parent = parentId && findLive(plan, 'items', parentId);
    return parentId && (!parent || parent.parentId);
  });
  return orphans.reduce((next, { id }) => makeOwnItem(next, id), plan);
}

export const canHoldSubItems = (item: Pick<Item, 'type' | 'parentId'>): boolean =>
  item.type === 'item' && !item.parentId;

/**
 * After a shared item has been moved or stretched, does so for one row only: the item goes back to
 * the dates it had in the plan `before`, without that row, and a copy for that row keeps the new ones.
 */
export function separateRow(
  plan: Plan,
  before: Plan,
  { itemId, rowsBy, rowId }: { itemId: string; rowsBy: string; rowId: string },
): Plan {
  const item = findLive(plan, 'items', itemId);
  if (!item) return plan;
  const facet = pickFacet(listFacets(plan, item.projectIds), rowsBy);
  const others = optionsOf(item, facet)
    .map((option) => option.id)
    .filter((id) => id !== rowId);

  const copyId = newId();
  const copied = duplicateItem(plan, itemId, copyId);
  const separated = updateItem(copied, copyId, labelsOf(withOptions(item, facet, [rowId])));
  const relabelled = updateItem(separated, itemId, labelsOf(withOptions(item, facet, others)));
  return [item, ...allSubItems(plan, itemId)].reduce((next, { id }) => {
    const old = findLive(before, 'items', id);
    if (!old) return next;
    const { date, endDate, time, endTime, order } = old;
    return updateRecord(next, 'items', id, { date, endDate, time, endTime, order });
  }, relabelled);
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

function followDates(subItem: Item, before: IsoDate | null, after: IsoDate | null): Partial<ItemFields> {
  const { date } = subItem;
  if (!date || !before || before === after) return {};
  if (!after) return { date: null, endDate: null, time: null, endTime: null };
  return reschedule(subItem, addDays(date, daysBetween(before, after)));
}

const labelsOf = ({ labelIds, projectIds }: Labelled): Labelled => ({
  labelIds,
  projectIds,
});

function fieldsOf({ id: _id, updatedAt: _updatedAt, deletedAt: _deletedAt, ...fields }: Item): ItemFields {
  return fields;
}
