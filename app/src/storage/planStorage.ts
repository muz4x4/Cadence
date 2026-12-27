import { COLOUR_IDS } from '../domain/colours';
import type { Collection } from '../domain/records';
import type { Plan } from '../domain/types';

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

type Check = (value: unknown) => boolean;

const isString: Check = (value) => typeof value === 'string';
const isNumber: Check = (value) => typeof value === 'number';
const isBoolean: Check = (value) => typeof value === 'boolean';
const isColour: Check = (value) => COLOUR_IDS.some((colour) => colour === value);
const isStringList: Check = (value) => Array.isArray(value) && value.every(isString);
const isDate: Check = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const oneOf =
  (...allowed: string[]): Check =>
  (value) =>
    allowed.some((option) => option === value);
const orNull =
  (check: Check): Check =>
  (value) =>
    value === null || check(value);
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const hasShape =
  (shape: Record<string, Check>): Check =>
  (value) =>
    isObject(value) && Object.entries(shape).every(([key, check]) => check(value[key]));

const synced = { id: isString, updatedAt: isNumber, deletedAt: orNull(isNumber) };

const RECORD_CHECKS: Record<Collection, Check> = {
  groups: hasShape({ ...synced, name: isString }),
  labels: hasShape({
    ...synced,
    groupId: isString,
    name: isString,
    description: isString,
    colour: isColour,
    order: isNumber,
  }),
  projects: hasShape({
    ...synced,
    name: isString,
    colour: isColour,
    start: orNull(isDate),
    end: orNull(isDate),
    archived: isBoolean,
  }),
  items: hasShape({
    ...synced,
    type: oneOf('item', 'event', 'milestone'),
    title: isString,
    description: isString,
    date: orNull(isDate),
    endDate: orNull(isDate),
    time: orNull(isString),
    labelIds: isStringList,
    projectIds: isStringList,
    parentId: orNull(isString),
    showEverywhere: isBoolean,
  }),
  views: hasShape({
    ...synced,
    name: isString,
    starred: isBoolean,
    settings: hasShape({
      scale: oneOf('day', 'week', 'month', 'year'),
      rowsBy: isString,
      colourBy: isString,
      filterIds: isStringList,
      cardFields: isStringList,
    }),
  }),
};

function isPlan(value: unknown): value is Plan {
  if (!isObject(value) || value.schemaVersion !== 1) return false;
  return Object.entries(RECORD_CHECKS).every(([collection, check]) => {
    const records = value[collection];
    return isObject(records) && Object.values(records).every(check);
  });
}
