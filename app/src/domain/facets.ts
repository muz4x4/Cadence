import type { ColourId } from './colours';
import { liveRecords } from './records';
import type { Item, Label, Plan } from './types';

/**
 * A facet is anything that can make the grid's rows, colour its cards or filter it: one of Kate's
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

/** The label groups, then the projects. Archived projects are left out unless their ids are given. */
export function listFacets(plan: Plan, includeArchivedIds: readonly string[] = []): Facet[] {
  const groups = liveRecords(plan, 'groups').map((group) => ({
    id: group.id,
    name: group.name,
    options: labelsIn(plan, group.id),
  }));
  const projects = liveRecords(plan, 'projects')
    .filter((project) => !project.archived || includeArchivedIds.includes(project.id))
    .sort((a, b) => (a.start ?? '9999').localeCompare(b.start ?? '9999') || a.name.localeCompare(b.name))
    .map(({ id, name, colour }) => ({ id, name, colour, description: '' }));
  return [...groups, { id: PROJECTS, name: 'Projects', options: projects }];
}

/** A group's labels, in Kate's order. */
export const labelsIn = (plan: Plan, groupId: string): Label[] =>
  liveRecords(plan, 'labels')
    .filter((label) => label.groupId === groupId)
    .sort((a, b) => a.order - b.order);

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
