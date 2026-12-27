import { ChevronRight } from 'lucide-react';
import { addGroup, moveInList } from '../../domain/listActions';
import { byOrder } from '../../domain/order';
import { activeRecords, newId } from '../../domain/records';
import { usePlan, useRun } from '../../state/PlanContext';
import { QuickAdd } from '../common/QuickAdd';
import { RemoveButton } from '../common/RemoveButton';
import { SortableList, SortableRow } from '../common/SortableList';
import styles from './Settings.module.css';

export function GroupList({ onOpen }: { onOpen: (groupId: string) => void }) {
  const run = useRun();
  const groups = activeRecords(usePlan(), 'groups').sort(byOrder);
  const ids = groups.map((group) => group.id);

  return (
    <section className={styles.section}>
      <h3>Label groups</h3>
      <SortableList
        ids={ids}
        onMove={(id, beforeId) => run((plan) => moveInList(plan, 'groups', ids, id, beforeId))}
      >
        {groups.map(({ id, name }) => (
          <SortableRow
            key={id}
            id={id}
            name={name}
            actions={<RemoveButton target={{ collection: 'groups', id }} name={name} />}
          >
            <button type="button" className={styles.line} onClick={() => onOpen(id)}>
              <span className={styles.name}>{name}</span>
              <ChevronRight size={16} />
            </button>
          </SortableRow>
        ))}
      </SortableList>
      <QuickAdd label="Add a group" onAdd={(name) => run((plan) => addGroup(plan, newId(), name))} />
    </section>
  );
}
