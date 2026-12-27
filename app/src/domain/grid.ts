import { columnOf } from './columns';
import {
  type Facet,
  type FacetOption,
  type Labelled,
  listFacets,
  optionsOf,
  PROJECTS,
  pickFacet,
  type RowId,
  withOptions,
} from './facets';
import { byPosition } from './order';
import { activeRecords, liveRecords } from './records';
import type { Item, Plan, TimeScale, ViewSettings } from './types';

/** Works out what a view shows. Nothing here changes the plan. */

export interface ColumnRange {
  readonly first: number;
  readonly last: number;
}

export interface GridRow {
  /** Null for the Unassigned row. */
  readonly option: FacetOption | null;
  /** Items that run across several columns, each drawn once. */
  readonly bars: readonly Bar[];
  /** Items that fit in one column, by column. */
  readonly cells: ReadonlyMap<number, readonly Item[]>;
}

/** An item joined up across every column it touches. */
export interface Bar {
  readonly item: Item;
  readonly from: number;
  readonly to: number;
  /** Which line of the row it is on, counted from the top, so that bars never overlap. */
  readonly lane: number;
}

export function buildRows(plan: Plan, settings: ViewSettings, range: ColumnRange): GridRow[] {
  const facets = listFacets(plan, settings.filterIds);
  const rowFacet = pickFacet(facets, settings.rowsBy);
  const ticked = tickedOptions(rowFacet, settings);
  const rows = (ticked.length ? ticked : [...rowFacet.options, null]).map((option) => ({
    option,
    bars: [] as Bar[],
    cells: new Map<number, Item[]>(),
  }));

  const items = topLevelItems(plan, settings.filterIds)
    .filter((item) => item.type !== 'milestone' && matchesFilters(item, facets, settings))
    .sort(byPosition);

  for (const item of items) {
    const columns = columnsOf(item, settings.scale);
    if (!columns || columns.last < range.first || columns.first > range.last) continue;
    const { first: from, last: to } = columns;
    const options = optionsOf(item, rowFacet);
    for (const row of rows) {
      const belongs = row.option ? options.includes(row.option) : options.length === 0;
      if (!belongs) continue;
      if (from === to) row.cells.set(from, [...(row.cells.get(from) ?? []), item]);
      else row.bars.push({ item, from, to, lane: freeLane(row.bars, from, to) });
    }
  }
  return rows;
}

/** The first and last column an item touches, or null if it has no date. */
export function columnsOf(item: Item, scale: TimeScale): ColumnRange | null {
  if (!item.date) return null;
  const first = columnOf(item.date, scale);
  // Two tabs can each change one of the dates, and leave the end before the start.
  return { first, last: Math.max(first, columnOf(item.endDate ?? item.date, scale)) };
}

function freeLane(bars: readonly Bar[], from: number, to: number): number {
  const taken = bars.filter((bar) => bar.from <= to && bar.to >= from).map((bar) => bar.lane);
  let lane = 0;
  while (taken.includes(lane)) lane++;
  return lane;
}

/** The items in one cell, in order, leaving out any that run on into other columns. */
export function itemsInCell(
  plan: Plan,
  settings: ViewSettings,
  { rowId, column }: { rowId: RowId; column: number },
): readonly Item[] {
  const rows = buildRows(plan, settings, { first: column, last: column });
  return rows.find((row) => (row.option?.id ?? null) === rowId)?.cells.get(column) ?? [];
}

/** How many of a row's items touch a column. */
export const countInColumn = ({ bars, cells }: GridRow, column: number): number =>
  (cells.get(column)?.length ?? 0) + bars.filter((bar) => bar.from <= column && bar.to >= column).length;

/** Undated items. The inbox ignores filters, so nothing waiting in it can be overlooked. */
export const inboxItems = (plan: Plan): Item[] =>
  topLevelItems(plan)
    .filter((item) => !item.date)
    .sort(byPosition);

/** Milestones follow projects only: they show unless they are private to a project not being viewed. */
export function visibleMilestones(plan: Plan, settings: ViewSettings): Item[] {
  const projects = pickFacet(listFacets(plan, settings.filterIds), PROJECTS);
  const viewed = tickedOptions(projects, settings);
  return topLevelItems(plan, settings.filterIds)
    .filter((item) => item.type === 'milestone')
    .filter((item) => {
      const own = optionsOf(item, projects);
      return item.showEverywhere || !own.length || own.some((project) => viewed.includes(project));
    })
    .sort(byPosition);
}

export const subItemsOf = (plan: Plan, parentId: string): Item[] =>
  activeRecords(plan, 'items')
    .filter((item) => item.parentId === parentId)
    .sort(byPosition);

/** Whether the view would show a dated item, wherever its date is. */
export function isShown(plan: Plan, settings: ViewSettings, itemId: string): boolean {
  const { filterIds } = settings;
  const isWanted = (item: Item) =>
    item.type === 'milestone'
      ? visibleMilestones(plan, settings).includes(item)
      : matchesFilters(item, listFacets(plan, filterIds), settings);
  return topLevelItems(plan, filterIds).some((item) => item.id === itemId && isWanted(item));
}

/** What a new item starts with, so that it matches the view it was added in. */
export function defaultsFor(plan: Plan, settings: ViewSettings): Labelled {
  return listFacets(plan, settings.filterIds).reduce(
    (defaults, facet) => {
      const [first] = tickedOptions(facet, settings);
      return first ? withOptions(defaults, facet, [first.id]) : defaults;
    },
    { labelIds: [], projectIds: [] },
  );
}

export const tickedOptions = (facet: Facet, { filterIds }: ViewSettings): FacetOption[] =>
  facet.options.filter((option) => filterIds.includes(option.id));

/** Within a group any tick will do; across groups every one must match. */
function matchesFilters(item: Item, facets: readonly Facet[], settings: ViewSettings): boolean {
  return facets.every((facet) => {
    const ticked = tickedOptions(facet, settings);
    return !ticked.length || optionsOf(item, facet).some((option) => ticked.includes(option));
  });
}

/**
 * Leaves out sub-items, archived items, and anything that belongs only to archived projects. An
 * archived project that is ticked still counts.
 */
export function topLevelItems(plan: Plan, tickedIds: readonly string[] = []): Item[] {
  const hidden = new Set(
    liveRecords(plan, 'projects')
      .filter((project) => project.archived && !tickedIds.includes(project.id))
      .map((project) => project.id),
  );
  const isHidden = (item: Item) =>
    item.projectIds.length > 0 && item.projectIds.every((id) => hidden.has(id));
  return activeRecords(plan, 'items').filter((item) => !item.parentId && !isHidden(item));
}
