import type { Collection } from '../domain/records';
import type { Group, Item, Label, Plan, PlanKind, Project, SavedView } from '../domain/types';
import {
  type Check,
  hasShape,
  isBoolean,
  isColour,
  isDate,
  isListOf,
  isNumber,
  isObject,
  isString,
  isViewSettings,
  oneOf,
  orNull,
} from './checks';

/** Keeps the plans on this device, each under its own key. */
const KEYS: Record<PlanKind, string> = {
  demo: 'cadence.grid.plan',
  real: 'cadence.grid.plan.real',
  shared: 'cadence.grid.plan.shared',
};

export type LoadResult =
  | { readonly status: 'empty' }
  | { readonly status: 'loaded'; readonly plan: Plan }
  | { readonly status: 'unreadable' };

export function loadPlan(kind: PlanKind): LoadResult {
  const saved = localStorage.getItem(KEYS[kind]);
  if (saved === null) return { status: 'empty' };
  const plan = parsePlan(saved);
  return plan ? { status: 'loaded', plan } : { status: 'unreadable' };
}

export function savePlan(kind: PlanKind, plan: Plan): void {
  localStorage.setItem(KEYS[kind], JSON.stringify(plan));
}

/** Puts a good plan in place of one that couldn't be read, keeping the old text to one side. */
export function replaceUnreadablePlan(kind: PlanKind, plan: Plan): void {
  const unreadable = localStorage.getItem(KEYS[kind]);
  if (unreadable !== null) localStorage.setItem(`${KEYS[kind]}.unreadable`, unreadable);
  savePlan(kind, plan);
}

/** Calls back when another tab of this app has saved the plan. */
export function onPlanSavedElsewhere(kind: PlanKind, callback: () => void): void {
  window.addEventListener('storage', (event) => {
    if (event.key === KEYS[kind]) callback();
  });
}

/** Null if the text isn't a complete plan that this version understands. */
export function parsePlan(text: string): Plan | null {
  try {
    return readPlan(JSON.parse(text));
  } catch {
    return null;
  }
}

export const readPlan = (value: unknown): Plan | null => (isPlan(value) ? value : null);

const archivable = { id: isString, updatedAt: isNumber, deletedAt: orNull(isNumber), archived: isBoolean };
const listed = { ...archivable, order: isNumber };

const RECORD_CHECKS: Record<Collection, Check> = {
  groups: hasShape<Group>({ ...listed, name: isString, isPriorities: isBoolean }),
  labels: hasShape<Label>({
    ...listed,
    groupId: isString,
    name: isString,
    description: isString,
    colour: isColour,
    meansDone: isBoolean,
  }),
  projects: hasShape<Project>({
    ...listed,
    name: isString,
    colour: isColour,
    start: orNull(isDate),
    end: orNull(isDate),
  }),
  items: hasShape<Item>({
    ...archivable,
    type: oneOf('item', 'event', 'milestone'),
    title: isString,
    description: isString,
    date: orNull(isDate),
    endDate: orNull(isDate),
    time: orNull(isString),
    endTime: orNull(isString),
    order: orNull(isNumber),
    labelIds: isListOf(isString),
    projectIds: isListOf(isString),
    parentId: orNull(isString),
    showEverywhere: isBoolean,
  }),
  views: hasShape<SavedView>({
    ...listed,
    name: isString,
    starred: isBoolean,
    settings: isViewSettings,
  }),
};

function isPlan(value: unknown): value is Plan {
  if (!isObject(value) || value.schemaVersion !== 1) return false;
  return Object.entries(RECORD_CHECKS).every(([collection, check]) => {
    const records = value[collection];
    return isObject(records) && Object.values(records).every(check);
  });
}
