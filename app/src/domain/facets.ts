import type { ColourId } from './colours';
import { byOrder } from './order';
import { activeRecords, liveRecords } from './records';
import type { Item, Label, Plan } from './types';

/**
 * A facet is anything that can make the grid's rows, colour its cards or filter it: one of the owner's
 * label groups, or the projects. Treating them alike keeps one set of rules for all three jobs.
 */
export interface Facet {
  /** The group's id, or PROJECTS. */
  readonly id: string;
  readonly name: string;
  readonly options: readonly FacetOption[];
}

export interface FacetOption {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly colour: ColourId;
}

export const PROJECTS = 'projects';

/** A row's id: an option's id, or null for the Unassigned row. */
export type RowId = string | null;

/**
 * The label groups, then the projects. Archived labels and projects are left out unless they are
 * ticked, so a view saved for last year's open day keeps working.
 */
export function listFacets(plan: Plan, tickedIds: readonly string[] = []): Facet[] {
  const groups = activeRecords(plan, 'groups')
    .sort(byOrder)
    .map(({ id, name }) => ({ id, name, options: labelsIn(plan, id, tickedIds) }));
  const projects = liveRecords(plan, 'projects')
    .filter((project) => !project.archived || tickedIds.includes(project.id))
    .sort(byOrder)
    .map(({ id, name, colour }) => ({ id, name, colour, description: '' }));
  return [...groups, { id: PROJECTS, name: 'Projects', options: projects }];
}

/** A group's labels, in the owner's order. Archived ones are left out unless they are ticked. */
export const labelsIn = (plan: Plan, groupId: string, tickedIds: readonly string[] = []): Label[] =>
  liveRecords(plan, 'labels')
    .filter((label) => label.groupId === groupId && (!label.archived || tickedIds.includes(label.id)))
    .sort(byOrder);

/** The chosen facet, or the first one if it has since been deleted. */
export function pickFacet(facets: readonly Facet[], id: string): Facet {
  const facet = facets.find((candidate) => candidate.id === id) ?? facets[0];
  if (!facet) throw new Error('A plan always has the projects facet');
  return facet;
}

/** What an item is labelled with. */
export type Labelled = Pick<Item, 'labelIds' | 'projectIds'>;

const fieldFor = (facet: Facet) => (facet.id === PROJECTS ? 'projectIds' : 'labelIds');

/** Which of the facet's options an item has. Deleted labels drop out here. */
export function optionsOf(item: Labelled, facet: Facet): FacetOption[] {
  const ids = item[fieldFor(facet)];
  return facet.options.filter((option) => ids.includes(option.id));
}

/** The item with exactly these options in the facet. Its other labels stay. */
export function withOptions<T extends Labelled>(item: T, facet: Facet, optionIds: readonly string[]): T {
  const field = fieldFor(facet);
  const others = item[field].filter((id) => !facet.options.some((option) => option.id === id));
  return { ...item, [field]: [...others, ...optionIds] };
}
