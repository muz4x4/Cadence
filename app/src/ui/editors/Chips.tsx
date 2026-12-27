import { type Facet, optionsOf, withOptions } from '../../domain/facets';
import type { ItemFields } from '../../domain/itemActions';
import styles from './Editors.module.css';

interface ChipsProps {
  facet: Facet;
  fields: ItemFields;
  onChange: (fields: ItemFields) => void;
}

/** A group's labels, or the projects, as buttons that turn on and off. */
export function Chips({ facet, fields, onChange }: ChipsProps) {
  const selectedIds = optionsOf(fields, facet).map((option) => option.id);
  const select = (ids: string[]) => onChange(withOptions(fields, facet, ids));
  return (
    <fieldset className={styles.chips}>
      <legend>{facet.name}</legend>
      {facet.options.map(({ id, name, description, colour }) => {
        const isSelected = selectedIds.includes(id);
        return (
          <button
            key={id}
            type="button"
            className={styles.chip}
            data-colour={colour}
            aria-pressed={isSelected}
            title={description || undefined}
            onClick={() =>
              select(isSelected ? selectedIds.filter((other) => other !== id) : [...selectedIds, id])
            }
          >
            {name}
          </button>
        );
      })}
    </fieldset>
  );
}
