import { useDroppable } from '@dnd-kit/core';
import { inboxItems } from '../../domain/grid';
import { usePlan } from '../../state/PlanContext';
import { Card, insertMark } from '../cards/Card';
import { useDragState } from '../cards/DragContext';
import { DROP_SURFACE, dropZone, INBOX_AREA } from '../cards/dropZones';
import { QuickAdd } from '../common/QuickAdd';
import styles from './InboxPanel.module.css';
import { Sidebar } from './Sidebar';

/** Everything without a date. Cards can be dragged from here to the grid, and back. */
export function InboxPanel({ onAdd, onClose }: { onAdd: (title: string) => void; onClose: () => void }) {
  const items = inboxItems(usePlan());
  const { setNodeRef } = useDroppable({ id: INBOX_AREA });
  const { target } = useDragState();
  const isOver = target?.kind === 'inbox';
  const zone = dropZone({ kind: 'inbox' });

  return (
    <Sidebar title="Inbox" side="right" onClose={onClose}>
      <div
        ref={(node) => {
          setNodeRef(node);
          zone(node);
        }}
        className={styles.inbox}
        data-over={isOver}
        {...DROP_SURFACE}
      >
        <QuickAdd label="Add to inbox" onAdd={onAdd} />
        {items.map((item, index) => (
          <Card
            key={item.id}
            item={item}
            cell={null}
            mark={insertMark(items, index, isOver ? target.beforeId : undefined)}
          />
        ))}
        {items.length === 0 && (
          <p className={styles.hint}>Things without a date wait here. Drag one onto the grid.</p>
        )}
      </div>
    </Sidebar>
  );
}
