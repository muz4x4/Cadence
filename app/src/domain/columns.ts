import {
  addDays,
  addMonthsKeepingWeekday,
  daysBetween,
  formatDayMonth,
  formatMonthYear,
  formatWeekday,
  makeDate,
  monthOf,
  startOfWeek,
  yearOf,
} from './dates';
import type { IsoDate, TimeScale } from './types';

/**
 * The grid's columns are numbered periods: each scale counts days, weeks, months or years from a
 * fixed start. Columns need no storage, so the grid can scroll as far as the owner likes.
 */

/** A Monday, so weeks start on Mondays. */
const WEEK_ZERO: IsoDate = '2024-01-01';

export function columnOf(date: IsoDate, scale: TimeScale): number {
  switch (scale) {
    case 'day':
      return daysBetween(WEEK_ZERO, date);
    case 'week':
      return daysBetween(WEEK_ZERO, startOfWeek(date)) / 7;
    case 'month':
      return yearOf(date) * 12 + monthOf(date);
    case 'year':
      return yearOf(date);
  }
}

/** The first day of a column. */
export function columnStart(column: number, scale: TimeScale): IsoDate {
  switch (scale) {
    case 'day':
      return addDays(WEEK_ZERO, column);
    case 'week':
      return addDays(WEEK_ZERO, column * 7);
    case 'month':
      return makeDate(Math.floor(column / 12), column % 12, 1);
    case 'year':
      return makeDate(column, 0, 1);
  }
}

/** How far through its column a date falls, from 0 up to 1. */
export function positionInColumn(date: IsoDate, scale: TimeScale): number {
  const column = columnOf(date, scale);
  const start = columnStart(column, scale);
  return daysBetween(start, date) / daysBetween(start, columnStart(column + 1, scale));
}

/** Moves a date along by whole columns, keeping its day of the week. */
export function shiftByColumns(date: IsoDate, columns: number, scale: Exclude<TimeScale, 'year'>): IsoDate {
  if (scale === 'month') return addMonthsKeepingWeekday(date, columns);
  return addDays(date, scale === 'week' ? columns * 7 : columns);
}

export interface ColumnHeading {
  readonly title: string;
  readonly subtitle: string;
}

export function columnHeading(column: number, scale: TimeScale): ColumnHeading {
  const start = columnStart(column, scale);
  switch (scale) {
    case 'day':
      return { title: formatDayMonth(start), subtitle: formatWeekday(start) };
    case 'week':
      return { title: formatDayMonth(start), subtitle: `to ${formatDayMonth(addDays(start, 6))}` };
    case 'month': {
      const [month = '', year = ''] = formatMonthYear(start).split(' ');
      return { title: month, subtitle: year };
    }
    case 'year':
      return { title: String(column), subtitle: '' };
  }
}
