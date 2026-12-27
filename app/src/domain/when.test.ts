import { expect, it } from 'vitest';
import { BLANK_ITEM } from './itemActions';
import { describeDays, describeWhen } from './when';

const FRIDAY = '2027-02-12';
const SUNDAY = '2027-02-14';

it.each([
  [{}, '', ''],
  [{ date: FRIDAY }, 'Fri 12 Feb', 'Fri 12 Feb'],
  [{ date: FRIDAY, endDate: SUNDAY }, 'Fri 12 Feb – Sun 14 Feb', 'Fri 12 Feb – Sun 14 Feb'],
  [{ date: FRIDAY, time: '18:00' }, 'Fri 12 Feb, 6 pm', 'Fri 12 Feb'],
  [{ date: FRIDAY, time: '18:00', endTime: '19:30' }, 'Fri 12 Feb, 6 pm – 7:30 pm', 'Fri 12 Feb'],
  [
    { date: FRIDAY, endDate: SUNDAY, time: '18:00', endTime: '14:00' },
    'Fri 12 Feb, 6 pm – Sun 14 Feb, 2 pm',
    'Fri 12 Feb – Sun 14 Feb',
  ],
])('describes %o', (fields, when, days) => {
  expect(describeWhen({ ...BLANK_ITEM, ...fields })).toBe(when);
  expect(describeDays({ ...BLANK_ITEM, ...fields })).toBe(days);
});
