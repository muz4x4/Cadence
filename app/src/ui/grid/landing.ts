import type { RowId } from '../../domain/facets';
import { type ColumnRange, columnsOf } from '../../domain/grid';
import type { Item, TimeScale } from '../../domain/types';
import type { DragState } from '../cards/DragContext';

/** The cells a dragged card would fill if she let go now. */
export interface Landing extends ColumnRange {
  readonly rowId: RowId;
}

export function landingOf({ source, target }: DragState, item: Item, scale: TimeScale): Landing | null {
  if (!source || target?.kind !== 'cell') return null;
  const { rowId, column } = target;
  const now = columnsOf(item, scale);
  if (source.kind === 'sub-item' || !source.cell || !now) return { rowId, first: column, last: column };

  const moved = column - source.cell.column;
  if (source.kind === 'item') return { rowId, first: now.first + moved, last: now.last + moved };
  const { first, last } = now;
  return source.edge === 'start'
    ? { rowId: source.cell.rowId, first: Math.min(first + moved, last), last }
    : { rowId: source.cell.rowId, first, last: Math.max(last + moved, first) };
}
