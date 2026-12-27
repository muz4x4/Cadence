import { updateRecord } from '../../domain/records';
import type { Label } from '../../domain/types';
import { useRun } from '../../state/PlanContext';
import { ColourDot } from '../common/ColourDot';
import { ColourPicker } from '../common/ColourPicker';
import { CommitInput } from '../common/CommitInput';
import { RemoveButton } from '../common/RemoveButton';
import { SortableRow } from '../common/SortableList';
import styles from './Settings.module.css';

interface LabelRowProps {
  label: Label;
  isSelected: boolean;
  onSelect: () => void;
}

/** One label. Selecting it unfolds what can be changed. */
export function LabelRow({ label, isSelected, onSelect }: LabelRowProps) {
  const run = useRun();
  const { id, name, description, colour } = label;
  const update = (changes: Partial<Pick<Label, 'name' | 'description' | 'colour'>>) =>
    run((plan) => updateRecord(plan, 'labels', id, changes));

  return (
    <SortableRow
      id={id}
      name={name}
      isCurrent={isSelected}
      actions={<RemoveButton target={{ collection: 'labels', id }} name={name} />}
      details={
        isSelected && (
          <div className={styles.labelFields}>
            <CommitInput label="Name" value={name} required onCommit={(text) => update({ name: text })} />
            <CommitInput
              label="Description"
              value={description}
              onCommit={(text) => update({ description: text })}
            />
            <ColourPicker value={colour} onPick={(picked) => update({ colour: picked })} />
          </div>
        )
      }
    >
      <button type="button" className={styles.line} aria-expanded={isSelected} onClick={onSelect}>
        <ColourDot colour={colour} />
        <span className={styles.name}>{name}</span>
      </button>
    </SortableRow>
  );
}
