import { useDroppable } from '@dnd-kit/core';
import { Plus } from 'lucide-react';
import type { RowId } from '../../domain/facets';
import type { Item } from '../../domain/types';
import { Card } from '../cards/Card';
import type { DropTarget } from '../cards/dragTypes';
import { QuickAdd } from '../common/QuickAdd';
import styles from './Grid.module.css';

interface CellProps {
  rowId: RowId;
  column: number;
  items: readonly Item[];
  isToday: boolean;
  addLabel: string;
  isAdding: boolean;
  onStartAdding: () => void;
  onStopAdding: () => void;
  onAdd: (title: string) => void;
}

/** One row in one period: its cards, and below them empty space that adds another. */
export function Cell(props: CellProps) {
  const { rowId, column, items, isToday, addLabel, isAdding, onStartAdding, onStopAdding, onAdd } = props;
  const target: DropTarget = { kind: 'cell', rowId, column };
  const { setNodeRef, isOver } = useDroppable({ id: `cell ${rowId} ${column}`, data: target });

  return (
    <div ref={setNodeRef} className={styles.cell} data-today={isToday} data-over={isOver}>
      {items.map((item) => (
        <Card key={item.id} item={item} cell={{ rowId, column }} />
      ))}
      {isAdding ? (
        <QuickAdd label="Name, then Enter" onAdd={onAdd} onDone={onStopAdding} />
      ) : (
        <button type="button" className={styles.add} aria-label={addLabel} onClick={onStartAdding}>
          <Plus size={16} />
        </button>
      )}
    </div>
  );
}
