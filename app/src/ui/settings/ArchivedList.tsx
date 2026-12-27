import type { Collection } from '../../domain/records';
import { listArchived, restore } from '../../domain/removal';
import { usePlan, useRun } from '../../state/PlanContext';
import controls from '../common/controls.module.css';
import { RemoveButton } from '../common/RemoveButton';
import styles from './Settings.module.css';

const KINDS: Record<Collection, string> = {
  groups: 'Group',
  labels: 'Label',
  projects: 'Project',
  views: 'Saved view',
  items: 'Item',
};

export function ArchivedList() {
  const run = useRun();
  const archived = listArchived(usePlan());

  return (
    <section className={styles.section}>
      <h3>Archived</h3>
      {archived.length === 0 && <p>Nothing is archived. Things you put away wait here.</p>}
      <ul>
        {archived.map((record) => (
          <li key={record.id} className={styles.archived}>
            <span className={styles.name}>
              {record.name} <small>{KINDS[record.collection]}</small>
            </span>
            <button
              type="button"
              className={controls.button}
              aria-label={`Bring back ${record.name}`}
              onClick={() => run((plan) => restore(plan, record))}
            >
              Bring back
            </button>
            <RemoveButton target={record} name={record.name} text="Delete" />
          </li>
        ))}
      </ul>
    </section>
  );
}
