import type { Collection } from '../domain/records';
import type { Group, Item, Label, Plan, Project, SavedView } from '../domain/types';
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

/** Keeps the plan on this device. The key is this app's own: the first Cadence uses others. */
const KEY = 'cadence.next.plan';

export type LoadResult =
  | { readonly status: 'empty' }
  | { readonly status: 'loaded'; readonly plan: Plan }
  | { readonly status: 'unreadable' };

export function loadPlan(): LoadResult {
  const saved = localStorage.getItem(KEY);
  if (saved === null) return { status: 'empty' };
  const plan = parsePlan(saved);
  return plan ? { status: 'loaded', plan } : { status: 'unreadable' };
}

export function savePlan(plan: Plan): void {
  localStorage.setItem(KEY, JSON.stringify(plan));
}

/** Calls back when another tab of this app has saved the plan. */
export function onPlanSavedElsewhere(callback: () => void): void {
  window.addEventListener('storage', (event) => {
    if (event.key === KEY) callback();
  });
}

/** Null if the text isn't a complete plan that this version understands. */
export function parsePlan(text: string): Plan | null {
  try {
    const plan: unknown = JSON.parse(text);
    return isPlan(plan) ? plan : null;
  } catch {
    return null;
  }
}

const synced = { id: isString, updatedAt: isNumber, deletedAt: orNull(isNumber) };

const RECORD_CHECKS: Record<Collection, Check> = {
  groups: hasShape<Group>({ ...synced, name: isString }),
  labels: hasShape<Label>({
    ...synced,
    groupId: isString,
    name: isString,
    description: isString,
    colour: isColour,
    order: isNumber,
  }),
  projects: hasShape<Project>({
    ...synced,
    name: isString,
    colour: isColour,
    start: orNull(isDate),
    end: orNull(isDate),
    archived: isBoolean,
  }),
  items: hasShape<Item>({
    ...synced,
    type: oneOf('item', 'event', 'milestone'),
    title: isString,
    description: isString,
    date: orNull(isDate),
    endDate: orNull(isDate),
    time: orNull(isString),
    labelIds: isListOf(isString),
    projectIds: isListOf(isString),
    parentId: orNull(isString),
    showEverywhere: isBoolean,
  }),
  views: hasShape<SavedView>({
    ...synced,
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
