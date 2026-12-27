import { subItemsOf } from '../../domain/grid';
import { addSubItem, reorderItem } from '../../domain/itemActions';
import { newId } from '../../domain/records';
import { useCanEdit, usePlan, useRun } from '../../state/PlanContext';
import { QuickAdd } from '../common/QuickAdd';
import { RemoveButton } from '../common/RemoveButton';
import { SortableList, SortableRow } from '../common/SortableList';
import styles from './Editors.module.css';

/** What is inside an item. Changes here are saved as they are made. */
export function SubItemList({ parentId, onOpen }: { parentId: string; onOpen: (itemId: string) => void }) {
  const run = useRun();
  const subItems = subItemsOf(usePlan(), parentId);

  const canEdit = useCanEdit();
  if (!canEdit && !subItems.length) return null;

  return (
    <section className={styles.section} aria-label="Sub-items">
      <h3>Sub-items</h3>
      <SortableList
        ids={subItems.map((subItem) => subItem.id)}
        onMove={(id, beforeId) => run((plan) => reorderItem(plan, subItemsOf(plan, parentId), id, beforeId))}
      >
        {subItems.map(({ id, title }) => (
          <SortableRow
            key={id}
            id={id}
            name={title}
            actions={<RemoveButton target={{ collection: 'items', id }} name={title} />}
          >
            <button type="button" className={styles.subItem} onClick={() => onOpen(id)}>
              {title}
            </button>
          </SortableRow>
        ))}
      </SortableList>
      <QuickAdd
        label="Add a sub-item"
        onAdd={(title) => run((plan) => addSubItem(plan, newId(), parentId, title))}
      />
    </section>
  );
}
