import { columnStart } from '../../domain/columns';
import { formatDayMonth } from '../../domain/dates';
import { type Bar, type ColumnRange, countInColumn, type GridRow as Row } from '../../domain/grid';
import type { IsoDate, TimeScale } from '../../domain/types';
import { Card } from '../cards/Card';
import { DROP_SURFACE } from '../cards/dropZones';
import { Cell } from './Cell';
import styles from './Grid.module.css';
import type { Landing } from './landing';

interface GridRowProps {
  row: Row;
  scale: TimeScale;
  /** The columns that are drawn. */
  drawn: readonly number[];
  /** The columns she can see. */
  inView: ColumnRange;
  todayColumn: number;
  landing: Landing | null;
  /** The column being added to, if it is in this row. */
  addingColumn: number | undefined;
  onStartAdding: (column: number) => void;
  onStopAdding: (column: number) => void;
  onAdd: (title: string, date: IsoDate) => void;
  onOpenYear: (date: IsoDate) => void;
}

/** One label's row. Bars are laid over the cells, and each cell's own cards start below them. */
export function GridRow(props: GridRowProps) {
  const { row, scale, drawn, inView, todayColumn, landing, addingColumn } = props;
  const { onStartAdding, onStopAdding, onAdd, onOpenYear } = props;
  const { option, bars, cells } = row;
  const rowId = option?.id ?? null;
  const name = option?.name ?? 'Unassigned';
  const [firstDrawn = 0] = drawn;
  const lastDrawn = drawn.at(-1) ?? firstDrawn;
  const laneCount = lanesIn(bars);

  return (
    <section className={styles.row} aria-label={name}>
      <h3 className={styles.rowHeading} data-unassigned={!option} title={option?.description || undefined}>
        {name}
      </h3>
      <div
        className={styles.track}
        style={{ gridTemplateRows: laneCount ? `repeat(${laneCount}, auto) 1fr` : '1fr' }}
        {...DROP_SURFACE}
      >
        {drawn.map((column, index) => {
          const start = columnStart(column, scale);
          const gridColumn = index + 1;
          if (scale === 'year') {
            const count = countInColumn(row, column);
            return (
              <div
                key={column}
                className={styles.cell}
                style={{ gridColumn }}
                data-today={column === todayColumn}
              >
                {count > 0 && (
                  <button type="button" className={styles.count} onClick={() => onOpenYear(start)}>
                    {count} {count === 1 ? 'item' : 'items'}
                  </button>
                )}
              </div>
            );
          }
          return (
            <Cell
              key={column}
              rowId={rowId}
              column={column}
              gridColumn={gridColumn}
              items={cells.get(column) ?? []}
              lanes={lanesIn(bars.filter((bar) => bar.from <= column && bar.to >= column))}
              isToday={column === todayColumn}
              isLanding={landing?.rowId === rowId && landing.first <= column && landing.last >= column}
              addLabel={`Add to ${name}, ${formatDayMonth(start)}`}
              isAdding={addingColumn === column}
              onStartAdding={() => onStartAdding(column)}
              onStopAdding={() => onStopAdding(column)}
              onAdd={(title) => onAdd(title, start)}
            />
          );
        })}
        {scale !== 'year' &&
          bars.map(({ item, from, to, lane }) => (
            <div
              key={item.id}
              className={styles.bar}
              style={{
                gridRow: lane + 1,
                gridColumn: `${Math.max(from, firstDrawn) - firstDrawn + 1} / ${Math.min(to, lastDrawn) - firstDrawn + 2}`,
              }}
            >
              <Card
                item={item}
                cell={{ rowId, column: from }}
                bar={{ to, comesFromBefore: from < inView.first, goesOnAfter: to > inView.last }}
              />
            </div>
          ))}
      </div>
    </section>
  );
}

const lanesIn = (bars: readonly Bar[]): number => Math.max(0, ...bars.map((bar) => bar.lane + 1));
