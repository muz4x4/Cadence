import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { FIRST_DATE, LAST_DATE } from '../../domain/dates';
import type { ItemFields } from '../../domain/itemActions';
import controls from '../common/controls.module.css';
import { Field } from '../common/Field';
import styles from './Editors.module.css';

interface WhenFieldsProps {
  fields: ItemFields;
  /** The item this one is inside, if any. It lends its date. */
  parentTitle: string | undefined;
  onChange: (changes: Partial<ItemFields>) => void;
}

/** When an item is. Its end stays out of the way until she asks for it. */
export function WhenFields({ fields, parentTitle, onChange }: WhenFieldsProps) {
  const { type, date, time, endDate, endTime } = fields;
  const [hasEnd, setHasEnd] = useState(Boolean(endDate || endTime));
  const isMilestone = type === 'milestone';

  return (
    <>
      <div className={styles.dates}>
        <DateField
          label="Date"
          hint={parentTitle && !date ? `Same day as ${parentTitle}` : undefined}
          value={date}
          // A date box is empty while half typed, so the end is left alone until she saves.
          onChange={(value) => onChange({ date: value })}
        />
        {!isMilestone && (
          <TimeField label="Time" value={time} onChange={(value) => onChange({ time: value })} />
        )}
      </div>
      {!isMilestone && date && !hasEnd && (
        <button
          type="button"
          className={`${controls.button} ${controls.start}`}
          onClick={() => setHasEnd(true)}
        >
          <Plus size={14} />
          End
        </button>
      )}
      {!isMilestone && hasEnd && (
        <div className={`${styles.dates} ${styles.end}`}>
          <DateField label="End date" value={endDate} onChange={(value) => onChange({ endDate: value })} />
          <TimeField label="End time" value={endTime} onChange={(value) => onChange({ endTime: value })} />
          <button
            type="button"
            className={controls.iconButton}
            aria-label="Remove the end"
            onClick={() => {
              onChange({ endDate: null, endTime: null });
              setHasEnd(false);
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
}

interface TimeFieldProps {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
}

function DateField({ label, hint, value, onChange }: TimeFieldProps & { hint?: string | undefined }) {
  return (
    <Field label={label} hint={hint}>
      <input
        type="date"
        min={FIRST_DATE}
        max={LAST_DATE}
        className={controls.input}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
      />
    </Field>
  );
}

function TimeField({ label, value, onChange }: TimeFieldProps) {
  return (
    <Field label={label}>
      <input
        type="time"
        className={controls.input}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
      />
    </Field>
  );
}
