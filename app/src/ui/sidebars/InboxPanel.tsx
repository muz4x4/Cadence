import { useDroppable } from '@dnd-kit/core';
import { inboxItems } from '../../domain/grid';
import { usePlan } from '../../state/PlanContext';
import { Card } from '../cards/Card';
import type { DropTarget } from '../cards/dragTypes';
import { QuickAdd } from '../common/QuickAdd';
import styles from './InboxPanel.module.css';
import { Sidebar } from './Sidebar';

/** Everything without a date. Cards can be dragged from here to the grid, and back. */
export function InboxPanel({ onAdd, onClose }: { onAdd: (title: string) => void; onClose: () => void }) {
  const items = inboxItems(usePlan());
  const target: DropTarget = { kind: 'inbox' };
  const { setNodeRef, isOver } = useDroppable({ id: 'inbox', data: target });

  return (
    <Sidebar title="Inbox" side="right" onClose={onClose}>
      <div ref={setNodeRef} className={styles.inbox} data-over={isOver}>
        <QuickAdd label="Add to inbox" onAdd={onAdd} />
        {items.map((item) => (
          <Card key={item.id} item={item} cell={null} />
        ))}
        {items.length === 0 && (
          <p className={styles.hint}>Things without a date wait here. Drag one onto the grid.</p>
        )}
      </div>
    </Sidebar>
  );
}
