import { type CSSProperties, type RefObject, useMemo, useState } from 'react';
import { columnHeading, columnOf, columnStart, positionInColumn } from '../../domain/columns';
import { formatDayMonth } from '../../domain/dates';
import type { Facet, RowId } from '../../domain/facets';
import { buildRows, type ColumnRange, visibleMilestones } from '../../domain/grid';
import type { IsoDate, Item, Plan, ViewSettings } from '../../domain/types';
import { Cell } from './Cell';
import { FacetPicker } from './FacetPicker';
import styles from './Grid.module.css';
import type { Columns } from './useColumns';

const ROW_HEADING_WIDTH = 128;

interface GridProps {
  plan: Plan;
  settings: ViewSettings;
  today: IsoDate;
  facets: readonly Facet[];
  rowFacet: Facet;
  scroller: RefObject<HTMLDivElement | null>;
  columns: Columns;
  /** Where the card being dragged came from. */
  draggedColumn: number | undefined;
  onPickRows: (facetId: string) => void;
  onAdd: (title: string, rowId: RowId, date: IsoDate) => void;
  onOpenItem: (itemId: string) => void;
  onOpenYear: (date: IsoDate) => void;
}

export function Grid(props: GridProps) {
  const { plan, settings, today, facets, rowFacet, scroller, columns } = props;
  const { onPickRows, onAdd, onOpenItem, onOpenYear } = props;
  const { scale } = settings;
  const { width, offsetOf } = columns;
  const [adding, setAdding] = useState<{ rowId: RowId; column: number } | null>(null);
  const range = useStretchedRange(columns.range, props.draggedColumn, adding?.column);
  const rows = useMemo(() => buildRows(plan, settings, range), [plan, settings, range]);
  const milestones = useMemo(() => milestonesByColumn(plan, settings), [plan, settings]);

  const drawn = Array.from({ length: range.last - range.first + 1 }, (_, index) => range.first + index);
  const todayColumn = columnOf(today, scale);
  const sizes = {
    '--column-width': `${width}px`,
    '--row-heading-width': `${ROW_HEADING_WIDTH}px`,
    '--before': `${offsetOf(range.first)}px`,
    width: columns.totalWidth + ROW_HEADING_WIDTH,
  } as CSSProperties;

  return (
    <div ref={scroller} className={styles.scroller} onScroll={columns.onScroll}>
      <div className={styles.sheet} style={sizes}>
        <div className={styles.headings}>
          <div className={styles.corner}>
            <FacetPicker label="Rows" facets={facets} value={rowFacet} onPick={onPickRows} />
          </div>
          {drawn.map((column) => {
            const { title, subtitle } = columnHeading(column, scale);
            return (
              <div key={column} className={styles.heading} data-today={column === todayColumn}>
                <h3>
                  {title} <small>{subtitle}</small>
                </h3>
                {milestones.get(column)?.map((milestone) => (
                  <MilestoneFlag key={milestone.id} milestone={milestone} scale={scale} onOpen={onOpenItem} />
                ))}
              </div>
            );
          })}
        </div>

        <div className={styles.rows}>
          {rows.map(({ option, cells }) => {
            const rowId = option?.id ?? null;
            const rowName = option?.name ?? 'Unassigned';
            return (
              <section key={rowId} className={styles.row} aria-label={rowName}>
                <h3
                  className={styles.rowHeading}
                  data-unassigned={!option}
                  title={option?.description || undefined}
                >
                  {rowName}
                </h3>
                {drawn.map((column) => {
                  const items = cells.get(column) ?? [];
                  const start = columnStart(column, scale);
                  if (scale === 'year') {
                    return (
                      <div key={column} className={styles.cell} data-today={column === todayColumn}>
                        {items.length > 0 && (
                          <button type="button" className={styles.count} onClick={() => onOpenYear(start)}>
                            {items.length} {items.length === 1 ? 'item' : 'items'}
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
                      items={items}
                      isToday={column === todayColumn}
                      addLabel={`Add to ${rowName}, ${formatDayMonth(start)}`}
                      isAdding={adding?.rowId === rowId && adding.column === column}
                      onStartAdding={() => setAdding({ rowId, column })}
                      onStopAdding={() =>
                        // She may already have opened another cell.
                        setAdding((now) => (now?.rowId === rowId && now.column === column ? null : now))
                      }
                      onAdd={(title) => onAdd(title, rowId, start)}
                    />
                  );
                })}
              </section>
            );
          })}
          {drawn.flatMap((column) =>
            (milestones.get(column) ?? []).map(({ id, date }) => (
              <div
                key={id}
                className={styles.milestoneLine}
                style={{
                  left: ROW_HEADING_WIDTH + offsetOf(column) + positionInColumn(date, scale) * width,
                }}
              />
            )),
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Keeps the columns in use drawn after they scroll away: a touch drag stops if its card is removed,
 * and a half-typed name would be lost with its box.
 */
function useStretchedRange(range: ColumnRange, dragged = range.first, adding = range.first): ColumnRange {
  const first = Math.min(range.first, dragged, adding);
  const last = Math.max(range.last, dragged, adding);
  return useMemo(() => ({ first, last }), [first, last]);
}

type DatedItem = Item & { readonly date: IsoDate };

function MilestoneFlag({
  milestone,
  scale,
  onOpen,
}: {
  milestone: DatedItem;
  scale: ViewSettings['scale'];
  onOpen: (itemId: string) => void;
}) {
  // The flag hangs from its line, on whichever side has more room.
  const position = positionInColumn(milestone.date, scale);
  const style =
    position < 0.5
      ? { marginLeft: `${position * 100}%`, borderTopLeftRadius: 0, borderBottomLeftRadius: 0 }
      : { marginRight: `${(1 - position) * 100}%`, marginLeft: 'auto', borderRadius: '6px 0 0 6px' };
  return (
    <button type="button" className={styles.flag} style={style} onClick={() => onOpen(milestone.id)}>
      {milestone.title}
      {scale !== 'day' && <small> {formatDayMonth(milestone.date)}</small>}
    </button>
  );
}

function milestonesByColumn(plan: Plan, settings: ViewSettings): Map<number, DatedItem[]> {
  const byColumn = new Map<number, DatedItem[]>();
  for (const milestone of visibleMilestones(plan, settings)) {
    const { date } = milestone;
    if (!date) continue;
    const column = columnOf(date, settings.scale);
    byColumn.set(column, [...(byColumn.get(column) ?? []), { ...milestone, date }]);
  }
  return byColumn;
}
