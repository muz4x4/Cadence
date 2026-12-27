import { Plus } from 'lucide-react';
import type { RowId } from '../../domain/facets';
import type { Item } from '../../domain/types';
import { useCanEdit } from '../../state/PlanContext';
import { Card, insertMark } from '../cards/Card';
import { useDragState } from '../cards/DragContext';
import { isSameCell } from '../cards/dragTypes';
import { dropZone } from '../cards/dropZones';
import { QuickAdd } from '../common/QuickAdd';
import styles from './Grid.module.css';

interface CellProps {
  rowId: RowId;
  column: number;
  /** Where the cell sits among the columns that are drawn, from 1. */
  gridColumn: number;
  items: readonly Item[];
  /** How many lines of bars run through the top of this cell. */
  lanes: number;
  isToday: boolean;
  /** Whether the card being dragged would land here. */
  isLanding: boolean;
  addLabel: string;
  isAdding: boolean;
  onStartAdding: () => void;
  onStopAdding: () => void;
  onAdd: (title: string) => void;
}

/** One row in one period: its cards, and below them empty space that adds another. */
export function Cell(props: CellProps) {
  const { rowId, column, gridColumn, items, lanes, isToday, isLanding, addLabel, isAdding } = props;
  const { onStartAdding, onStopAdding, onAdd } = props;
  const cell = { rowId, column };
  const canEdit = useCanEdit();
  const { target } = useDragState();
  const beforeId = target?.kind === 'place in cell' && isSameCell(target, cell) ? target.beforeId : undefined;

  return (
    <div
      ref={dropZone({ kind: 'cell', ...cell })}
      className={styles.cell}
      style={{ gridColumn }}
      data-today={isToday}
      data-landing={isLanding}
    >
      <div className={styles.stack} style={{ gridRowStart: lanes + 1 }}>
        {items.map((item, index) => (
          <Card key={item.id} item={item} cell={cell} mark={insertMark(items, index, beforeId)} />
        ))}
        {isAdding && <QuickAdd label="Name, then Enter" onAdd={onAdd} onDone={onStopAdding} />}
        {canEdit && !isAdding && (
          <button type="button" className={styles.add} aria-label={addLabel} onClick={onStartAdding}>
            <Plus size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
