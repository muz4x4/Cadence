import { FIRST_DATE, isInRange, LAST_DATE } from '../../domain/dates';
import { findLive, updateRecord } from '../../domain/records';
import type { IsoDate, Project } from '../../domain/types';
import { usePlan, useRun } from '../../state/PlanContext';
import { ColourPicker } from '../common/ColourPicker';
import { CommitInput } from '../common/CommitInput';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import styles from './Editors.module.css';

/** Edits a project. Each change is saved as it is made. */
export function ProjectEditor({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const plan = usePlan();
  const run = useRun();
  const project = findLive(plan, 'projects', projectId);
  if (!project) return null;

  const { name, colour, start, end, archived } = project;
  const update = (changes: Partial<Pick<Project, 'name' | 'colour' | 'start' | 'end' | 'archived'>>) =>
    run((current) => updateRecord(current, 'projects', projectId, changes));

  return (
    <Dialog title="Project" onClose={onClose}>
      <CommitInput label="Project name" value={name} required onCommit={(text) => update({ name: text })} />
      <ColourPicker value={colour} onPick={(picked) => update({ colour: picked })} />
      <div className={styles.columns}>
        <DateField
          label="Starts"
          value={start}
          allows={(date) => !end || date <= end}
          onCommit={(date) => update({ start: date })}
        />
        <DateField
          label="Ends"
          value={end}
          allows={(date) => !start || date >= start}
          onCommit={(date) => update({ end: date })}
        />
      </div>
      <section className={styles.section}>
        <p>
          {archived
            ? 'This project is archived. Reopen it to see its items again.'
            : 'Archiving hides the project and its items until you reopen it. Items that are also in another open project stay.'}
        </p>
        <button
          type="button"
          className={`${controls.button} ${styles.start}`}
          onClick={() => update({ archived: !archived })}
        >
          {archived ? 'Reopen project' : 'Archive project'}
        </button>
      </section>
    </Dialog>
  );
}

interface DateFieldProps {
  label: string;
  value: IsoDate | null;
  allows: (date: IsoDate) => boolean;
  onCommit: (date: IsoDate | null) => void;
}

/** Saves when she leaves it, so half-typed dates never count. One that isn't allowed goes back. */
function DateField({ label, value, allows, onCommit }: DateFieldProps) {
  return (
    <label className={styles.field}>
      {label}
      <input
        // Starts again from the new value if it is changed elsewhere.
        key={value}
        type="date"
        min={FIRST_DATE}
        max={LAST_DATE}
        className={controls.input}
        defaultValue={value ?? ''}
        onBlur={(event) => {
          const date = event.currentTarget.value || null;
          if (date && !(isInRange(date) && allows(date))) event.currentTarget.value = value ?? '';
          else if (date !== value) onCommit(date);
        }}
      />
    </label>
  );
}
