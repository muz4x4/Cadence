import { daysBetween, FIRST_DATE } from './dates';
import type { Collection } from './records';
import { liveRecords, updateRecord } from './records';
import type { Item, Plan } from './types';

/**
 * The order things are listed in. A position is a number, lowest first. An item with a date sits at
 * that date, counted in days, until she drags it. Its new position still falls among its neighbours'
 * days, so an order set in a week's cell also makes sense in a month's.
 */

interface Placed {
  readonly id: string;
  readonly position: number;
}

/** About a second, in days. Small enough that a card never passes into another day. */
const STEP = 1 / 86_400;

export function positionOf(item: Item): number {
  if (item.order !== null) return item.order;
  if (!item.date) return 0;
  const [hours = 0, minutes = 0] = (item.time ?? '').split(':').map(Number);
  return daysBetween(FIRST_DATE, item.date) + (hours * 60 + minutes) / 1440;
}

export const byPosition = (a: Item, b: Item): number =>
  positionOf(a) - positionOf(b) || a.title.localeCompare(b.title);

export const byOrder = (a: { order: number; name: string }, b: { order: number; name: string }): number =>
  a.order - b.order || a.name.localeCompare(b.name);

/** The position that puts a new record last in its collection. */
export const lastOrder = (plan: Plan, collection: Exclude<Collection, 'items'>): number =>
  Math.max(-1, ...liveRecords(plan, collection).map((record) => record.order)) + 1;

/** Moves one of `siblings` to just before another, or to the end. Changes as few others as it can. */
export function moveBefore(
  plan: Plan,
  collection: Collection,
  siblings: readonly Placed[],
  id: string,
  beforeId: string | null,
): Plan {
  const others = siblings.filter((sibling) => sibling.id !== id);
  const follower = siblings[siblings.findIndex((sibling) => sibling.id === id) + 1]?.id ?? null;
  if (follower === beforeId) return plan;
  const found = others.findIndex((sibling) => sibling.id === beforeId);
  const index = found < 0 ? others.length : found;
  let last = positionBetween(others[index - 1]?.position, others[index]?.position);
  let next = updateRecord(plan, collection, id, { order: last });

  // Neighbours that shared a position are nudged along to make room.
  for (const { id: otherId, position } of others.slice(index)) {
    if (position > last) break;
    last += STEP;
    next = updateRecord(next, collection, otherId, { order: last });
  }
  return next;
}

function positionBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined) return after === undefined ? 0 : after - STEP;
  if (after === undefined) return before + STEP;
  const middle = (before + after) / 2;
  return middle > before ? middle : before + STEP;
}
