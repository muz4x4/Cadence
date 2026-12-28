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
  isTimes,
  isViewSettings,
  oneOf,
  orNull,
} from './checks';

/** Checks that something read from a file or the browser is a whole plan, before anything uses it. */

/** Null if the text isn't a complete plan that this version understands. */
export function parsePlan(text: string): Plan | null {
  try {
    return readPlan(JSON.parse(text));
  } catch {
    return null;
  }
}

export const readPlan = (value: unknown): Plan | null => (isPlan(value) ? value : null);

const archivable = {
  id: isString,
  updatedAt: isNumber,
  deletedAt: orNull(isNumber),
  changedAt: isTimes,
  archived: isBoolean,
};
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
