import { describe, expect, it } from 'vitest';
import { agedOut, daysOut, tooManyByHand } from './backups';
import { addDays } from './dates';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

describe('agedOut', () => {
  /** Takes a backup every so often, clearing out each time, and returns the ages of what is left. */
  function agesAfter(days: number, everyMs: number): number[] {
    let kept: { takenAt: number }[] = [];
    let now = 0;
    for (; now <= days * DAY; now += everyMs) {
      kept.push({ takenAt: now });
      const finished = agedOut(kept, now);
      kept = kept.filter((backup) => !finished.includes(backup));
    }
    return kept.map(({ takenAt }) => now - everyMs - takenAt).sort((a, b) => a - b);
  }

  it('reaches back six months with no large gaps, and without piling up', () => {
    const ages = agesAfter(200, 60 * MINUTE);
    expect(ages.length).toBeLessThanOrEqual(20);
    expect(ages.at(-1)).toBeGreaterThan(180 * DAY);
    ages.forEach((age, index) => {
      const next = ages[index + 1];
      if (next && age >= DAY) expect(next / age).toBeLessThanOrEqual(3.5);
    });
  });

  it('always has something from about the last hour while she works', () => {
    const ages = agesAfter(2, 5 * MINUTE);
    expect(ages.some((age) => age >= 5 * MINUTE && age < 3 * 60 * MINUTE)).toBe(true);
  });

  it('keeps the one taken when the app opened, even if it is opened again and again', () => {
    const ages = agesAfter(3 / 24, 4 * MINUTE);
    expect(ages.length).toBeGreaterThanOrEqual(5);
  });

  it('keeps the newest, however old it is', () => {
    expect(agedOut([{ takenAt: 0 }], 900 * DAY)).toEqual([]);
  });
});

it('keeps the newest 20 that she took herself', () => {
  const backups = Array.from({ length: 22 }, (_, takenAt) => ({ takenAt }));
  expect(tooManyByHand(backups)).toEqual([{ takenAt: 1 }, { takenAt: 0 }]);
});

describe('daysOut', () => {
  it('keeps each day for a month, then the last of each month for six', () => {
    const today = '2027-08-31';
    const backups = Array.from({ length: 300 }, (_, age) => ({ day: addDays(today, -age) }));
    const finished = daysOut(backups, today);
    const kept = backups.filter((backup) => !finished.includes(backup)).map(({ day }) => day);
    expect(kept.slice(0, 32)).toEqual(backups.slice(0, 32).map(({ day }) => day));
    expect(kept.slice(32)).toEqual([
      '2027-07-30',
      '2027-06-30',
      '2027-05-31',
      '2027-04-30',
      '2027-03-31',
      '2027-02-28',
    ]);
  });

  it('keeps one when two devices each made one for the same day', () => {
    const [first, second] = [{ day: '2027-08-30' }, { day: '2027-08-30' }];
    expect(daysOut([first, second], '2027-08-31')).toEqual([second]);
  });
});
