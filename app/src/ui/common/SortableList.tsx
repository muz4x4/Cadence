import {
  type Active,
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  type Over,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCanEdit } from '../../state/PlanContext';
import controls from './controls.module.css';
import { MOUSE_DRAG, TOUCH_DRAG } from './dragStarts';
import styles from './SortableList.module.css';

interface SortableListProps {
  /** The rows' ids, in order. */
  ids: readonly string[];
  /** `beforeId` is the row it now comes before, or null if it is last. */
  onMove: (id: string, beforeId: string | null) => void;
  /** One SortableRow for each id. */
  children: ReactNode;
}

/** A list she can drag into her own order: with a mouse, by holding a row, or with the arrow keys. */
export function SortableList({ ids, onMove, children }: SortableListProps) {
  const sensors = useSensors(
    useSensor(MouseSensor, MOUSE_DRAG),
    useSensor(TouchSensor, TOUCH_DRAG),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const id = String(active.id);
    const moved = arrayMove([...ids], ids.indexOf(id), ids.indexOf(String(over.id)));
    onMove(id, moved[moved.indexOf(id) + 1] ?? null);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements: ANNOUNCEMENTS }}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <ul>{children}</ul>
      </SortableContext>
    </DndContext>
  );
}

const nameOf = ({ data }: Active | Over): string => data.current?.name;

/** What a screen reader says as a row is moved. */
const ANNOUNCEMENTS: Announcements = {
  onDragStart: ({ active }) => `Picked up ${nameOf(active)}.`,
  onDragOver: ({ active, over }) => (over ? `${nameOf(active)} is at ${nameOf(over)}’s place.` : undefined),
  onDragEnd: ({ active }) => `Dropped ${nameOf(active)}.`,
  onDragCancel: ({ active }) => `${nameOf(active)} is back where it was.`,
};

interface SortableRowProps {
  id: string;
  name: string;
  isCurrent?: boolean;
  /** What the row shows. Dragging it moves the row. */
  children: ReactNode;
  /** Buttons at the end of the row. */
  actions?: ReactNode;
  /** Shown beneath the row, and no part of what can be dragged. */
  details?: ReactNode;
}

export function SortableRow({ id, name, isCurrent, children, actions, details }: SortableRowProps) {
  const canEdit = useCanEdit();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id, data: { name }, disabled: !canEdit });
  return (
    <li
      ref={setNodeRef}
      className={styles.row}
      data-dragging={isDragging}
      data-current={isCurrent}
      style={{ transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition }}
    >
      {canEdit && (
        <button
          ref={setActivatorNodeRef}
          type="button"
          className={`${controls.iconButton} ${styles.grip}`}
          {...attributes}
          {...listeners}
          aria-label={`Move ${name}`}
        >
          <GripVertical size={14} />
        </button>
      )}
      <div className={styles.content} {...listeners}>
        {children}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
      {details && <div className={styles.details}>{details}</div>}
    </li>
  );
}
