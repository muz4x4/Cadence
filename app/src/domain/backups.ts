import { daysBetween } from './dates';
import type { IsoDate } from './types';

/** Which backups to let go of, so that they reach a long way back without piling up. */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Up to two backups are kept between each of these ages and the next. */
const AGES = [
  0,
  5 * MINUTE,
  HOUR,
  3 * HOUR,
  DAY,
  3 * DAY,
  7 * DAY,
  14 * DAY,
  30 * DAY,
  91 * DAY,
  182 * DAY,
  213 * DAY,
];

/**
 * On a device: keeps the newest, and the oldest and newest between each age and the next. The oldest
 * is about to reach the next age, and the newest takes its place, so no age is left empty for long.
 */
export function agedOut<T extends { readonly takenAt: number }>(backups: readonly T[], now: number): T[] {
  const newestFirst = [...backups].sort((a, b) => b.takenAt - a.takenAt);
  const kept = new Set(newestFirst.slice(0, 1));
  AGES.slice(0, -1).forEach((from, index) => {
    const to = AGES[index + 1] ?? from;
    const inBand = newestFirst.filter(({ takenAt }) => now - takenAt >= from && now - takenAt < to);
    for (const backup of [...inBand.slice(0, 1), ...inBand.slice(-1)]) kept.add(backup);
  });
  return backups.filter((backup) => !kept.has(backup));
}

const KEEP_BY_HAND = 20;

/** The ones she takes herself, in either place: keeps only the newest. */
export const tooManyByHand = <T extends { readonly takenAt: number }>(backups: readonly T[]): T[] =>
  [...backups].sort((a, b) => b.takenAt - a.takenAt).slice(KEEP_BY_HAND);

const DAILY_FOR = 31;
const MONTHLY_FOR = 186;

/** In Drive: keeps one for each day of the last month, then the last of each month for six months. */
export function daysOut<T extends { readonly day: IsoDate }>(backups: readonly T[], today: IsoDate): T[] {
  const newestFirst = [...backups].sort((a, b) => b.day.localeCompare(a.day));
  const seen = new Set<string>();
  return newestFirst.filter(({ day }) => {
    const age = daysBetween(day, today);
    if (age > MONTHLY_FOR) return true;
    const period = age <= DAILY_FOR ? day : day.slice(0, 7);
    if (seen.has(period)) return true;
    seen.add(period);
    return false;
  });
}
