import type { Facet } from '../../domain/facets';
import styles from './FacetPicker.module.css';

interface FacetPickerProps {
  label: string;
  facets: readonly Facet[];
  value: Facet;
  onPick: (facetId: string) => void;
}

/** Chooses the group, or projects, that a part of the grid goes by. */
export function FacetPicker({ label, facets, value, onPick }: FacetPickerProps) {
  return (
    <label className={styles.picker}>
      {label}
      <select value={value.id} onChange={(event) => onPick(event.target.value)}>
        {facets.map((facet) => (
          <option key={facet.id} value={facet.id}>
            {facet.name}
          </option>
        ))}
      </select>
    </label>
  );
}
