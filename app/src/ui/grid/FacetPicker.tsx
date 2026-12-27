import { Check, ChevronDown, Palette, Rows3 } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import type { Facet } from '../../domain/facets';
import { ColourDot } from '../common/ColourDot';
import { useDismiss } from '../common/useDismiss';
import styles from './FacetPicker.module.css';

interface FacetPickerProps {
  label: 'Rows' | 'Colour';
  facets: readonly Facet[];
  value: Facet;
  /** Shows a taste of each choice's colours. */
  showColours?: boolean;
  onPick: (facetId: string) => void;
}

const ICONS = { Rows: Rows3, Colour: Palette };
const COLOURS_SHOWN = 4;

/** Chooses the group, or projects, that a part of the grid goes by. */
export function FacetPicker({ label, facets, value, showColours = false, onPick }: FacetPickerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  useDismiss(
    ref,
    isOpen,
    useCallback(() => setIsOpen(false), []),
  );
  const Icon = ICONS[label];

  return (
    <div ref={ref} className={styles.picker}>
      <button
        type="button"
        className={styles.current}
        aria-label={`${label}: ${value.name}`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Icon size={14} />
        <span className={styles.label}>{label}</span>
        <strong>{value.name}</strong>
        <ChevronDown size={14} />
      </button>
      {isOpen && (
        <ul className={styles.choices} aria-label={label}>
          {facets.map((facet) => (
            <li key={facet.id}>
              <button
                type="button"
                aria-pressed={facet.id === value.id}
                onClick={() => {
                  onPick(facet.id);
                  setIsOpen(false);
                }}
              >
                <Check size={14} />
                <span className={styles.name}>{facet.name}</span>
                {showColours &&
                  facet.options
                    .slice(0, COLOURS_SHOWN)
                    .map((option) => <ColourDot key={option.id} colour={option.colour} />)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
