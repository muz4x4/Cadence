import { columnOf } from './columns';
import {
  type Facet,
  type FacetOption,
  listFacets,
  optionsOf,
  PROJECTS,
  pickFacet,
  withOptions,
} from './facets';
import { liveRecords } from './records';
import type { Item, Plan, ViewSettings } from './types';

/** Works out what a view shows. Nothing here changes the plan. */

export interface ColumnRange {
  readonly first: number;
  readonly last: number;
}

export interface GridRow {
  /** Null for the Unassigned row. */
  readonly option: FacetOption | null;
  readonly cells: ReadonlyMap<number, readonly Item[]>;
}

export function buildRows(plan: Plan, settings: ViewSettings, range: ColumnRange): GridRow[] {
  const facets = listFacets(plan);
  const rowFacet = pickFacet(facets, settings.rowsBy);
  const ticked = tickedOptions(rowFacet, settings);
  const rows = (ticked.length ? ticked : [...rowFacet.options, null]).map((option) => ({
    option,
    cells: new Map<number, Item[]>(),
  }));

  const items = topLevelItems(plan)
    .filter((item) => item.type !== 'milestone' && matchesFilters(item, facets, settings))
    .sort(byDate);

  for (const item of items) {
    if (!item.date) continue;
    const from = Math.max(columnOf(item.date, settings.scale), range.first);
    const to = Math.min(columnOf(item.endDate ?? item.date, settings.scale), range.last);
    const options = optionsOf(item, rowFacet);
    for (const row of rows) {
      const belongs = row.option ? options.includes(row.option) : options.length === 0;
      if (!belongs) continue;
      for (let column = from; column <= to; column++) {
        row.cells.set(column, [...(row.cells.get(column) ?? []), item]);
      }
    }
  }
  return rows;
}

/** Undated items. The inbox ignores filters, so nothing waiting in it can be overlooked. */
export const inboxItems = (plan: Plan): Item[] =>
  topLevelItems(plan)
    .filter((item) => !item.date)
    .sort((a, b) => b.updatedAt - a.updatedAt);

/** Milestones follow projects only: they show unless they are private to a project not being viewed. */
export function visibleMilestones(plan: Plan, settings: ViewSettings): Item[] {
  const projects = pickProjects(plan);
  const viewed = tickedOptions(projects, settings);
  return topLevelItems(plan)
    .filter((item) => item.type === 'milestone')
    .filter((item) => {
      const own = optionsOf(item, projects);
      return item.showEverywhere || !own.length || own.some((project) => viewed.includes(project));
    })
    .sort(byDate);
}

export const subItemsOf = (plan: Plan, parentId: string): Item[] =>
  liveRecords(plan, 'items')
    .filter((item) => item.parentId === parentId)
    .sort(byDate);

export function isShown(plan: Plan, settings: ViewSettings, item: Item): boolean {
  if (item.type === 'milestone') return visibleMilestones(plan, settings).some(({ id }) => id === item.id);
  return matchesFilters(item, listFacets(plan), settings);
}

/** What a new item starts with, so that it matches the view it was added in. */
export function defaultsFor(plan: Plan, settings: ViewSettings): Pick<Item, 'labelIds' | 'projectIds'> {
  return listFacets(plan).reduce(
    (defaults, facet) => {
      const [first] = tickedOptions(facet, settings);
      return first ? withOptions(defaults, facet, [first.id]) : defaults;
    },
    { labelIds: [], projectIds: [] },
  );
}

/** Items that can hold sub-items. */
export const possibleParents = (plan: Plan, exceptId: string): Item[] =>
  topLevelItems(plan)
    .filter((item) => item.type === 'item' && item.id !== exceptId)
    .sort((a, b) => a.title.localeCompare(b.title));

const tickedOptions = (facet: Facet, settings: ViewSettings): FacetOption[] =>
  facet.options.filter((option) => settings.filterIds.includes(option.id));

/** Within a group any tick will do; across groups every one must match. */
function matchesFilters(item: Item, facets: readonly Facet[], settings: ViewSettings): boolean {
  return facets.every((facet) => {
    const ticked = tickedOptions(facet, settings);
    return !ticked.length || optionsOf(item, facet).some((option) => ticked.includes(option));
  });
}

/** Leaves out sub-items, and anything that belongs only to archived projects. */
function topLevelItems(plan: Plan): Item[] {
  const archived = new Set(
    liveRecords(plan, 'projects')
      .filter((project) => project.archived)
      .map((project) => project.id),
  );
  const isArchived = (item: Item) =>
    item.projectIds.length > 0 && item.projectIds.every((id) => archived.has(id));
  return liveRecords(plan, 'items').filter((item) => !item.parentId && !isArchived(item));
}

const pickProjects = (plan: Plan): Facet => pickFacet(listFacets(plan), PROJECTS);

function byDate(a: Item, b: Item): number {
  const key = (item: Item) => `${item.date ?? ''} ${item.time ?? ''} ${item.title}`;
  return key(a).localeCompare(key(b));
}
