import { addDays } from './dates';
import { type FacetOption, labelsIn } from './facets';
import { topLevelItems } from './grid';
import { byPosition } from './order';
import { activeRecords, findLive } from './records';
import type { Group, IsoDate, Item, Label, Plan } from './types';

/** Works out which labels in a group need attention, and why. */

/** An item due within this many days, and not done, is urgent. */
export const URGENT_DAYS = 7;

export interface PressingItem {
  readonly item: Item;
  readonly status: Label;
  readonly isLate: boolean;
  readonly isHigh: boolean;
}

export interface Tile {
  readonly label: FacetOption;
  /** Items whose last day has passed, then those starting soon. High priority ones lead each part. */
  readonly pressing: readonly PressingItem[];
  readonly lateCount: number;
  readonly urgentCount: number;
  readonly withoutStatusCount: number;
  readonly itemCount: number;
}

/** One tile for each of a group's labels, the one needing most attention first. */
export function buildTiles(plan: Plan, groupId: string, today: IsoDate): Tile[] {
  const items = topLevelItems(plan).filter((item) => item.type !== 'milestone');
  const statuses = statusLabels(plan);
  const high = highLabel(plan);
  return labelsIn(plan, groupId)
    .map((label) => buildTile(label, items, statuses, high, today))
    .sort(byAttention);
}

/** The label that means finished, if she has chosen one. */
export const doneLabel = (plan: Plan): Label | undefined =>
  activeRecords(plan, 'labels').find(
    (label) => label.meansDone && findLive(plan, 'groups', label.groupId)?.archived === false,
  );

/** The group whose first label means high priority, if she has chosen one. */
export const priorityGroup = (plan: Plan): Group | undefined =>
  activeRecords(plan, 'groups').find((group) => group.isPriorities);

const statusLabels = (plan: Plan): Label[] => {
  const done = doneLabel(plan);
  return done ? labelsIn(plan, done.groupId) : [];
};

/** The first label in her priority group. */
const highLabel = (plan: Plan): Label | undefined => {
  const group = priorityGroup(plan);
  return group && labelsIn(plan, group.id)[0];
};

function buildTile(
  label: Label,
  items: readonly Item[],
  statuses: readonly Label[],
  high: Label | undefined,
  today: IsoDate,
): Tile {
  const own = items.filter((item) => item.labelIds.includes(label.id));
  const lastUrgentDay = addDays(today, URGENT_DAYS);
  /** Done wins over any status it was given earlier. */
  const statusOf = (item: Item) => {
    const given = statuses.filter((status) => item.labelIds.includes(status.id));
    return given.find((status) => status.meansDone) ?? given[0];
  };

  const pressing = own
    .flatMap((item): PressingItem[] => {
      const status = statusOf(item);
      // Without a status there is no telling whether it is finished, so it raises no alarm.
      if (!item.date || !status || status.meansDone || item.date > lastUrgentDay) return [];
      const isHigh = high !== undefined && item.labelIds.includes(high.id);
      return [{ item, status, isLate: (item.endDate ?? item.date) < today, isHigh }];
    })
    .sort(byPressure);

  const lateCount = pressing.filter(({ isLate }) => isLate).length;
  return {
    label,
    pressing,
    lateCount,
    urgentCount: pressing.length - lateCount,
    withoutStatusCount: statuses.length ? own.filter((item) => !statusOf(item)).length : 0,
    itemCount: own.length,
  };
}

const byPressure = (a: PressingItem, b: PressingItem): number =>
  Number(b.isLate) - Number(a.isLate) || Number(b.isHigh) - Number(a.isHigh) || byPosition(a.item, b.item);

function byAttention(a: Tile, b: Tile): number {
  const highCount = (tile: Tile) => tile.pressing.filter(({ isHigh }) => isHigh).length;
  return b.lateCount - a.lateCount || highCount(b) - highCount(a) || b.urgentCount - a.urgentCount;
}
