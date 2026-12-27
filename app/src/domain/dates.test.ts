import { describe, expect, it } from 'vitest';
import { columnOf, columnStart, positionInColumn, shiftByColumns } from './columns';
import { addMonthsKeepingWeekday, formatTime, startOfWeek, weekdayOf } from './dates';

describe('dates', () => {
  it('starts weeks on Monday', () => {
    expect(startOfWeek('2026-12-27')).toBe('2026-12-21');
    expect(startOfWeek('2026-12-28')).toBe('2026-12-28');
    expect(weekdayOf('2026-12-28')).toBe(0);
  });

  it('keeps the second Thursday the second Thursday', () => {
    expect(addMonthsKeepingWeekday('2027-02-11', 1)).toBe('2027-03-11');
    expect(addMonthsKeepingWeekday('2027-02-11', 2)).toBe('2027-04-08');
    expect(addMonthsKeepingWeekday('2027-02-11', -2)).toBe('2026-12-10');
  });

  it('uses the last Thursday when there is no fifth', () => {
    expect(addMonthsKeepingWeekday('2026-12-31', 2)).toBe('2027-02-25');
  });

  it('writes times the way people say them', () => {
    expect(['00:00', '09:30', '12:00', '19:00'].map(formatTime)).toEqual([
      '12 am',
      '9:30 am',
      '12 pm',
      '7 pm',
    ]);
  });
});

describe('columns', () => {
  it.each(['day', 'week', 'month', 'year'] as const)('round-trips %s columns', (scale) => {
    for (const date of ['1999-12-31', '2024-02-29', '2026-12-27', '2031-01-01']) {
      const start = columnStart(columnOf(date, scale), scale);
      const next = columnStart(columnOf(date, scale) + 1, scale);
      expect(start <= date && date < next).toBe(true);
    }
  });

  it('places a date within its column', () => {
    expect(positionInColumn('2026-12-21', 'week')).toBe(0);
    expect(positionInColumn('2026-12-27', 'week')).toBeCloseTo(6 / 7);
  });

  it('keeps the weekday when moving by weeks', () => {
    expect(shiftByColumns('2026-12-24', 1, 'week')).toBe('2026-12-31');
  });
});
