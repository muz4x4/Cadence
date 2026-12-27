import { formatDayMonth, formatTime, formatWeekday } from './dates';
import type { IsoDate, Item } from './types';

type Dates = Pick<Item, 'date' | 'endDate' | 'time' | 'endTime'>;

const formatDay = (date: IsoDate): string => `${formatWeekday(date)} ${formatDayMonth(date)}`;

/** 'Thu 11 Feb', 'Fri 12 Feb – Sun 14 Feb', 'Sat 13 Feb, 6 pm – 8 pm' or 'Fri 12 Feb, 6 pm – Sun 14 Feb, 2 pm'. */
export function describeWhen({ date, endDate, time, endTime }: Dates): string {
  if (!date) return '';
  const start = [formatDay(date), time && formatTime(time)];
  const end = [endDate && endDate !== date && formatDay(endDate), endTime && formatTime(endTime)];
  const write = (parts: (string | null | false)[]) => parts.filter(Boolean).join(', ');
  return [write(start), write(end)].filter(Boolean).join(' – ');
}

/** Only the days, for where space is short: 'Thu 11 Feb' or 'Fri 12 Feb – Sun 14 Feb'. */
export const describeDays = ({ date, endDate }: Dates): string =>
  describeWhen({ date, endDate, time: null, endTime: null });
