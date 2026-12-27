import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { columnOf, columnStart } from '../../domain/columns';
import { addDays, dayOfMonth, formatMonthYear, formatShortMonthYear, startOfWeek } from '../../domain/dates';
import type { IsoDate } from '../../domain/types';
import controls from '../common/controls.module.css';
import { useDismiss } from '../common/useDismiss';
import styles from './DateJump.module.css';

interface DateJumpProps {
  /** The first date in view. */
  date: IsoDate;
  today: IsoDate;
  onPick: (date: IsoDate) => void;
}

/** Names the month in view, and opens a small calendar for jumping through the year. */
export function DateJump({ date, today, onPick }: DateJumpProps) {
  const ref = useRef<HTMLDivElement>(null);
  /** The month being shown, or null while closed. */
  const [month, setMonth] = useState<number | null>(null);
  useDismiss(
    ref,
    month !== null,
    useCallback(() => setMonth(null), []),
  );

  return (
    <div ref={ref} className={styles.jump}>
      <button
        type="button"
        className={styles.label}
        aria-expanded={month !== null}
        onClick={() => setMonth(month === null ? columnOf(date, 'month') : null)}
      >
        {formatShortMonthYear(date)}
        <ChevronDown size={16} />
      </button>
      {month !== null && (
        <div className={styles.calendar}>
          <button
            type="button"
            className={controls.iconButton}
            aria-label="Previous month"
            onClick={() => setMonth(month - 1)}
          >
            <ChevronLeft size={20} />
          </button>
          <Month
            month={month}
            today={today}
            onPick={(day) => {
              setMonth(null);
              onPick(day);
            }}
          />
          <button
            type="button"
            className={controls.iconButton}
            aria-label="Next month"
            onClick={() => setMonth(month + 1)}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      )}
    </div>
  );
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function Month({ month, today, onPick }: { month: number; today: IsoDate; onPick: (date: IsoDate) => void }) {
  const first = columnStart(month, 'month');
  const start = startOfWeek(first);
  // Six weeks always fit a month, and keep the calendar one height.
  const days = Array.from({ length: 42 }, (_, index) => addDays(start, index));
  return (
    <div>
      <h3 className={styles.name}>{formatMonthYear(first)}</h3>
      <div className={styles.days}>
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday.slice(0, 1)}</span>
        ))}
        {days.map((day) => (
          <button
            key={day}
            type="button"
            data-outside={columnOf(day, 'month') !== month}
            aria-current={day === today ? 'date' : undefined}
            onClick={() => onPick(day)}
          >
            {dayOfMonth(day)}
          </button>
        ))}
      </div>
    </div>
  );
}
