import { doneLabel, priorityGroup } from '../../domain/dashboard';
import { listFacets, PROJECTS } from '../../domain/facets';
import { chooseDoneLabel, choosePriorityGroup } from '../../domain/listActions';
import { usePlan, useRun } from '../../state/PlanContext';
import controls from '../common/controls.module.css';
import { Field } from '../common/Field';
import styles from './Settings.module.css';

/** Labels are hers to name, so she says which ones the dashboards should go by. */
export function DashboardSettings() {
  const plan = usePlan();
  const run = useRun();
  const groups = listFacets(plan).filter((facet) => facet.id !== PROJECTS);

  return (
    <section className={styles.section}>
      <h3>Dashboards</h3>
      <Field label="Label that means done" hint="The other labels in its group count as not done.">
        <select
          className={controls.input}
          value={doneLabel(plan)?.id ?? ''}
          onChange={(event) => {
            const id = event.target.value || null;
            run((current) => chooseDoneLabel(current, id));
          }}
        >
          <option value="">None</option>
          {groups.map((group) => (
            <optgroup key={group.id} label={group.name}>
              {group.options.map((label) => (
                <option key={label.id} value={label.id}>
                  {label.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label="Priorities group" hint="The first label in it counts as high priority.">
        <select
          className={controls.input}
          value={priorityGroup(plan)?.id ?? ''}
          onChange={(event) => {
            const id = event.target.value || null;
            run((current) => choosePriorityGroup(current, id));
          }}
        >
          <option value="">None</option>
          {groups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
      </Field>
    </section>
  );
}
