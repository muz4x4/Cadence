import type { IsoDate } from './types';

const DAY_MS = 86_400_000;

// Days are counted in UTC, so daylight saving can never add or drop one.
const toDayNumber = (date: IsoDate): number => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const fromDayNumber = (day: number): IsoDate => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** The dates the app works with. The grid scrolls across all of them, so nothing can be out of reach. */
export const FIRST_DATE: IsoDate = '2000-01-01';
export const LAST_DATE: IsoDate = '2099-12-31';

export const isInRange = (date: IsoDate): boolean => date >= FIRST_DATE && date <= LAST_DATE;

/** Whether text is a day that exists, so not '2027-02-30'. */
export function isIsoDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const day = toDayNumber(text);
  return !Number.isNaN(day) && fromDayNumber(day) === text;
}

/** The day it is now where the device is. */
export function today(now = new Date()): IsoDate {
  return makeDate(now.getFullYear(), now.getMonth(), now.getDate());
}

/** `month` counts from 0 and may run past either end of the year. */
export function makeDate(year: number, month: number, day: number): IsoDate {
  return fromDayNumber(Date.UTC(year, month, day) / DAY_MS);
}

export const addDays = (date: IsoDate, days: number): IsoDate => fromDayNumber(toDayNumber(date) + days);

export const daysBetween = (from: IsoDate, to: IsoDate): number => toDayNumber(to) - toDayNumber(from);

export const yearOf = (date: IsoDate): number => Number(date.slice(0, 4));
/** Counts from 0. */
export const monthOf = (date: IsoDate): number => Number(date.slice(5, 7)) - 1;
export const dayOfMonth = (date: IsoDate): number => Number(date.slice(8, 10));

/** Monday is 0. */
export const weekdayOf = (date: IsoDate): number => (((toDayNumber(date) + 3) % 7) + 7) % 7;

export const startOfWeek = (date: IsoDate): IsoDate => addDays(date, -weekdayOf(date));

/**
 * Moves a date by whole months, keeping its weekday and position: the second Thursday stays the
 * second Thursday. A fifth Thursday becomes the last one if the new month has only four.
 */
export function addMonthsKeepingWeekday(date: IsoDate, months: number): IsoDate {
  const position = Math.floor((dayOfMonth(date) - 1) / 7);
  const target = monthOf(date) + months;
  const first = makeDate(yearOf(date), target, 1);
  const last = makeDate(yearOf(date), target + 1, 0);
  const firstMatch = addDays(first, (weekdayOf(date) - weekdayOf(first) + 7) % 7);
  const moved = addDays(firstMatch, position * 7);
  return moved > last ? addDays(moved, -7) : moved;
}

const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-AU', { ...options, timeZone: 'UTC' });
  return (date: IsoDate) => format.format(new Date(`${date}T00:00:00Z`));
};

/** '12 Feb' */
export const formatDayMonth = formatter({ day: 'numeric', month: 'short' });
/** 'Thu' */
export const formatWeekday = formatter({ weekday: 'short' });
/** 'Feb 2027' */
export const formatShortMonthYear = formatter({ month: 'short', year: 'numeric' });
/** 'February 2027' */
export const formatMonthYear = formatter({ month: 'long', year: 'numeric' });

/** '7 pm' or '9:30 am', from 'HH:MM'. */
export function formatTime(time: string): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const past = minutes ? `:${String(minutes).padStart(2, '0')}` : '';
  return `${hours % 12 || 12}${past} ${hours < 12 ? 'am' : 'pm'}`;
}
