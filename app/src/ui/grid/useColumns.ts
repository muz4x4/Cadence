import {
  type RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { columnOf, columnStart } from '../../domain/columns';
import { FIRST_DATE, LAST_DATE } from '../../domain/dates';
import type { ColumnRange } from '../../domain/grid';
import type { IsoDate, TimeScale } from '../../domain/types';

const COLUMN_WIDTH: Record<TimeScale, number> = { day: 170, week: 230, month: 250, year: 170 };

/** Columns drawn past each edge of the screen, so scrolling doesn't outrun them. */
const SPARE_COLUMNS = 2;

export interface Columns {
  readonly width: number;
  readonly totalWidth: number;
  /** The columns in view, and a few either side. */
  readonly range: ColumnRange;
  /** Only the columns in view. */
  readonly inView: ColumnRange;
  /** The first day in view. */
  readonly firstDate: IsoDate;
  /** Pixels from the start of the grid to the start of a column. */
  readonly offsetOf: (column: number) => number;
  readonly scrollToDate: (date: IsoDate) => void;
  readonly onScroll: () => void;
}

/**
 * Draws only the columns in view, from a range long enough to feel endless. Switching between day,
 * week, month and year keeps the same date on the left.
 */
export function useColumns(
  scroller: RefObject<HTMLElement | null>,
  scale: TimeScale,
  today: IsoDate,
): Columns {
  const width = COLUMN_WIDTH[scale];
  const start = columnOf(FIRST_DATE, scale);
  const end = columnOf(LAST_DATE, scale);

  const [firstDate, setFirstDate] = useState(today);
  const [columnsInView, setColumnsInView] = useState(0);

  const first = columnOf(firstDate, scale);

  const scrollToDate = useCallback(
    (date: IsoDate) => {
      setFirstDate(date);
      scroller.current?.scrollTo({ left: (columnOf(date, scale) - start) * width });
    },
    [scroller, scale, start, width],
  );

  const keepDateInView = useEffectEvent(() => scrollToDate(firstDate));
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new scale is what moves the columns
  useLayoutEffect(() => keepDateInView(), [scale]);

  const onScroll = useCallback(() => {
    if (!scroller.current) return;
    // A column counts as first until most of it has gone. Rounding also absorbs part pixels.
    const column = start + Math.round(scroller.current.scrollLeft / width);
    // Within the same column the exact date is kept, so changing scale and back doesn't lose it.
    setFirstDate((date) => (columnOf(date, scale) === column ? date : columnStart(column, scale)));
  }, [scroller, scale, start, width]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setColumnsInView(Math.ceil(element.clientWidth / width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [scroller, width]);

  const range = useMemo(
    () => ({
      first: Math.max(start, first - SPARE_COLUMNS),
      last: Math.min(end, first + columnsInView + SPARE_COLUMNS),
    }),
    [first, columnsInView, start, end],
  );

  const inView = useMemo(() => ({ first, last: first + columnsInView - 2 }), [first, columnsInView]);

  return {
    width,
    totalWidth: (end - start + 1) * width,
    range,
    inView,
    firstDate,
    offsetOf: (column) => (column - start) * width,
    scrollToDate,
    onScroll,
  };
}
