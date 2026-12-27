import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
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
import { GripVertical, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { addLabel, reorderLabels } from '../../domain/labelActions';
import { deleteRecord, findLive, liveRecords, newId, updateRecord } from '../../domain/records';
import type { Label } from '../../domain/types';
import { usePlan, useRun } from '../../state/PlanContext';
import { ColourPicker } from '../common/ColourPicker';
import { CommitInput } from '../common/CommitInput';
import { ConfirmButton } from '../common/ConfirmButton';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import { QuickAdd } from '../common/QuickAdd';
import styles from './Editors.module.css';

/** Edits a group and its labels. Each change is saved as it is made. */
export function GroupEditor({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const plan = usePlan();
  const run = useRun();
  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const group = findLive(plan, 'groups', groupId);
  if (!group) return null;
  const labels = liveRecords(plan, 'labels')
    .filter((label) => label.groupId === groupId)
    .sort((a, b) => a.order - b.order);
  const labelIds = labels.map((label) => label.id);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = labelIds.indexOf(String(active.id));
    const to = labelIds.indexOf(String(over.id));
    run((current) => reorderLabels(current, arrayMove(labelIds, from, to)));
  };

  return (
    <Dialog title="Label group" onClose={onClose}>
      <CommitInput
        label="Group name"
        value={group.name}
        required
        onCommit={(name) => run((current) => updateRecord(current, 'groups', groupId, { name }))}
      />

      <section className={styles.section} aria-label="Labels">
        <h3>Labels</h3>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={labelIds} strategy={verticalListSortingStrategy}>
            <ul>
              {labels.map((label) => (
                <LabelRow key={label.id} label={label} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
        <QuickAdd
          label="Add a label"
          onAdd={(name) => run((current) => addLabel(current, newId(), groupId, name))}
        />
      </section>

      <footer className={styles.footer}>
        <ConfirmButton
          className={controls.danger}
          question="Delete the group and its labels?"
          onConfirm={() => {
            run((current) => deleteRecord(current, 'groups', groupId));
            onClose();
          }}
        >
          Delete group
        </ConfirmButton>
      </footer>
    </Dialog>
  );
}

function LabelRow({ label }: { label: Label }) {
  const run = useRun();
  const [isPickingColour, setIsPickingColour] = useState(false);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: label.id });
  const update = (changes: Partial<Pick<Label, 'name' | 'description' | 'colour'>>) =>
    run((plan) => updateRecord(plan, 'labels', label.id, changes));

  return (
    <li
      ref={setNodeRef}
      className={styles.label}
      data-dragging={isDragging}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <div className={styles.labelRow}>
        <button
          ref={setActivatorNodeRef}
          type="button"
          className={`${controls.iconButton} ${styles.handle}`}
          {...attributes}
          {...listeners}
          aria-label={`Move ${label.name}`}
        >
          <GripVertical size={16} />
        </button>
        <button
          type="button"
          className={styles.swatch}
          data-colour={label.colour}
          aria-label={`Colour of ${label.name}`}
          aria-expanded={isPickingColour}
          onClick={() => setIsPickingColour(!isPickingColour)}
        />
        <CommitInput label="Name" value={label.name} required onCommit={(name) => update({ name })} />
        <CommitInput
          label="Description"
          value={label.description}
          onCommit={(description) => update({ description })}
        />
        <ConfirmButton
          className={controls.iconButton}
          question="Delete?"
          label={`Delete ${label.name}`}
          onConfirm={() => run((plan) => deleteRecord(plan, 'labels', label.id))}
        >
          <Trash2 size={16} />
        </ConfirmButton>
      </div>
      {isPickingColour && (
        <ColourPicker
          value={label.colour}
          onPick={(colour) => {
            update({ colour });
            setIsPickingColour(false);
          }}
        />
      )}
    </li>
  );
}
