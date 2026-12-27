import { useState } from 'react';
import { labelsIn } from '../../domain/facets';
import { addLabel, moveInList } from '../../domain/listActions';
import { newId, updateRecord } from '../../domain/records';
import type { Group } from '../../domain/types';
import { usePlan, useRun } from '../../state/PlanContext';
import { CommitInput } from '../common/CommitInput';
import { leaveBox } from '../common/leaveBox';
import { QuickAdd } from '../common/QuickAdd';
import { SortableList } from '../common/SortableList';
import { BackButton } from './BackButton';
import { LabelRow } from './LabelRow';
import styles from './Settings.module.css';

/** A group's name and its labels. One label at a time opens for editing. */
export function GroupPage({ group, onBack }: { group: Group; onBack: () => void }) {
  const run = useRun();
  const labels = labelsIn(usePlan(), group.id);
  const ids = labels.map((label) => label.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <>
      <BackButton onBack={onBack} />
      <section className={styles.section}>
        <h3>Group name</h3>
        <CommitInput
          label="Group name"
          value={group.name}
          required
          onCommit={(name) => run((plan) => updateRecord(plan, 'groups', group.id, { name }))}
        />
      </section>
      <section className={styles.section}>
        <h3>Labels</h3>
        <SortableList
          ids={ids}
          onMove={(id, beforeId) => run((plan) => moveInList(plan, 'labels', ids, id, beforeId))}
        >
          {labels.map((label) => (
            <LabelRow
              key={label.id}
              label={label}
              isSelected={label.id === selectedId}
              onSelect={() => {
                leaveBox();
                setSelectedId(label.id === selectedId ? null : label.id);
              }}
            />
          ))}
        </SortableList>
        <QuickAdd
          label="Add a label"
          onAdd={(name) => run((plan) => addLabel(plan, newId(), group.id, name))}
        />
      </section>
    </>
  );
}
