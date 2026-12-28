import { COLOUR_IDS } from '../domain/colours';
import { isIsoDate } from '../domain/dates';
import type { ViewSettings } from '../domain/types';

/** Small tests for data read back from the browser, which could be damaged or from another version. */

export type Check = (value: unknown) => boolean;

export const isString: Check = (value) => typeof value === 'string';
export const isNumber: Check = (value) => typeof value === 'number';
export const isBoolean: Check = (value) => typeof value === 'boolean';
export const isColour: Check = (value) => COLOUR_IDS.some((colour) => colour === value);
export const isDate: Check = (value) => typeof value === 'string' && isIsoDate(value);
export const oneOf =
  (...allowed: string[]): Check =>
  (value) =>
    allowed.some((option) => option === value);
export const orNull =
  (check: Check): Check =>
  (value) =>
    value === null || check(value);
export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
/** When the parts of a record changed. Records from before version 0.9.0 don't say. */
export const isTimes: Check = (value) =>
  value === undefined || (isObject(value) && Object.values(value).every(isNumber));
/** Checks every field of a type. Leaving one out is a type error, so new fields can't be missed. */
export const hasShape =
  <T>(shape: Record<keyof T, Check>): Check =>
  (value) =>
    isObject(value) && Object.entries<Check>(shape).every(([key, check]) => check(value[key]));
export const isListOf =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(check);

export const isViewSettings = hasShape<ViewSettings>({
  scale: oneOf('day', 'week', 'month', 'year'),
  rowsBy: isString,
  colourBy: isString,
  filterIds: isListOf(isString),
  cardFields: isListOf(oneOf('date', 'labels', 'projects', 'description')),
});
