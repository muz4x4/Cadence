import { useDroppable } from '@dnd-kit/core';
import { type CSSProperties, type RefObject, useMemo, useState } from 'react';
import { columnHeading, columnOf, positionInColumn } from '../../domain/columns';
import { formatDayMonth } from '../../domain/dates';
import type { Facet, RowId } from '../../domain/facets';
import { buildRows, type ColumnRange, visibleMilestones } from '../../domain/grid';
import { findLive } from '../../domain/records';
import type { IsoDate, Item, Plan, ViewSettings } from '../../domain/types';
import { useDragState } from '../cards/DragContext';
import type { CellRef } from '../cards/dragTypes';
import { GRID_AREA } from '../cards/dropZones';
import { FacetPicker } from './FacetPicker';
import styles from './Grid.module.css';
import { GridRow } from './GridRow';
import { landingOf } from './landing';
import type { Columns } from './useColumns';

const ROW_HEADING_WIDTH = 152;

interface GridProps {
  plan: Plan;
  settings: ViewSettings;
  today: IsoDate;
  facets: readonly Facet[];
  rowFacet: Facet;
  colourFacet: Facet;
  scroller: RefObject<HTMLDivElement | null>;
  columns: Columns;
  onChange: (changes: Partial<ViewSettings>) => void;
  onAdd: (title: string, rowId: RowId, date: IsoDate) => void;
  onOpenItem: (itemId: string) => void;
  onOpenYear: (date: IsoDate) => void;
}

export function Grid(props: GridProps) {
  const { plan, settings, today, facets, rowFacet, colourFacet, scroller, columns } = props;
  const { onChange, onAdd, onOpenItem, onOpenYear } = props;
  const { scale } = settings;
  const { width, offsetOf } = columns;
  const [adding, setAdding] = useState<CellRef | null>(null);
  const drag = useDragState();
  const heldColumn = drag.source?.kind === 'sub-item' ? undefined : drag.source?.cell?.column;
  const range = useStretchedRange(columns.range, heldColumn, adding?.column);
  const rows = useMemo(() => buildRows(plan, settings, range), [plan, settings, range]);
  const milestones = useMemo(() => milestonesByColumn(plan, settings), [plan, settings]);

  const { setNodeRef } = useDroppable({ id: GRID_AREA });

  const dragged = drag.source && findLive(plan, 'items', drag.source.itemId);
  const landing = dragged ? landingOf(drag, dragged, scale) : null;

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
      <div ref={setNodeRef} className={styles.sheet} style={sizes}>
        <div className={styles.headings}>
          <div className={styles.corner}>
            <FacetPicker
              label="Rows"
              facets={facets}
              value={rowFacet}
              onPick={(rowsBy) => onChange({ rowsBy })}
            />
            <FacetPicker
              label="Colour"
              showColours
              facets={facets}
              value={colourFacet}
              onPick={(colourBy) => onChange({ colourBy })}
            />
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
          {rows.map((row) => {
            const rowId = row.option?.id ?? null;
            return (
              <GridRow
                key={rowId}
                row={row}
                scale={scale}
                drawn={drawn}
                inView={columns.inView}
                todayColumn={todayColumn}
                landing={landing}
                addingColumn={adding?.rowId === rowId ? adding.column : undefined}
                onStartAdding={(column) => setAdding({ rowId, column })}
                onStopAdding={(column) =>
                  // She may already have opened another cell.
                  setAdding((now) => (now?.rowId === rowId && now.column === column ? null : now))
                }
                onAdd={(title, date) => onAdd(title, rowId, date)}
                onOpenYear={onOpenYear}
              />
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
