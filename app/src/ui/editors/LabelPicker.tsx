import { X } from 'lucide-react';
import { useState } from 'react';
import {
  type Facet,
  type FacetOption,
  type Labelled,
  optionsOf,
  PROJECTS,
  withOptions,
} from '../../domain/facets';
import { addLabel, addProject } from '../../domain/listActions';
import { newId } from '../../domain/records';
import { useRun } from '../../state/PlanContext';
import controls from '../common/controls.module.css';
import { NameButton } from '../common/NameButton';
import styles from './LabelPicker.module.css';

interface LabelPickerProps {
  facets: readonly Facet[];
  value: Labelled;
  onChange: (value: Labelled) => void;
}

/** What an item is labelled with, then each group by name only. One group opens at a time. */
export function LabelPicker({ facets, value, onChange }: LabelPickerProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const openFacet = facets.find((facet) => facet.id === openId);

  const toggle = (facet: Facet, id: string) => {
    const ids = optionsOf(value, facet).map((option) => option.id);
    const next = ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
    onChange(withOptions({ labelIds: value.labelIds, projectIds: value.projectIds }, facet, next));
  };

  const chosen = facets.flatMap((facet) => optionsOf(value, facet).map((option) => ({ facet, option })));

  return (
    <section className={styles.picker} aria-label="Labels">
      {chosen.length > 0 && (
        <ul className={styles.tags}>
          {chosen.map(({ facet, option }) => (
            <li key={option.id} className={styles.tag} data-colour={option.colour}>
              {option.name}
              <button
                type="button"
                aria-label={`Remove ${option.name}`}
                onClick={() => toggle(facet, option.id)}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={styles.groups}>
        {facets.map((facet) => {
          const count = optionsOf(value, facet).length;
          const isOpen = facet === openFacet;
          return (
            <button
              key={facet.id}
              type="button"
              className={styles.group}
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : facet.id)}
            >
              {facet.name}
              {!isOpen && count > 0 && <small>{count}</small>}
            </button>
          );
        })}
      </div>

      {openFacet && (
        <Options
          key={openFacet.id}
          facet={openFacet}
          chosen={optionsOf(value, openFacet)}
          onToggle={(id) => toggle(openFacet, id)}
        />
      )}
    </section>
  );
}

interface OptionsProps {
  facet: Facet;
  chosen: readonly FacetOption[];
  onToggle: (id: string) => void;
}

/** The open group's labels, always in the same order, and a way to add one. */
function Options({ facet, chosen, onToggle }: OptionsProps) {
  const run = useRun();
  const isProjects = facet.id === PROJECTS;

  const add = (name: string) => {
    const id = newId();
    run((plan) => (isProjects ? addProject(plan, id, name) : addLabel(plan, id, facet.id, name)));
    onToggle(id);
  };

  return (
    <fieldset className={styles.options} aria-label={facet.name}>
      {facet.options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={styles.option}
          data-colour={option.colour}
          aria-pressed={chosen.includes(option)}
          title={option.description || undefined}
          onClick={() => onToggle(option.id)}
        >
          {option.name}
        </button>
      ))}
      <NameButton
        className={`${controls.button} ${styles.new}`}
        prompt={isProjects ? 'Name the project' : 'Name the label'}
        onAdd={add}
      >
        {isProjects ? 'New project' : 'New label'}
      </NameButton>
    </fieldset>
  );
}
