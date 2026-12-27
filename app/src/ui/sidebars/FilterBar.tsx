import { Bookmark } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ColourId } from '../../domain/colours';
import { type Facet, listFacets } from '../../domain/facets';
import { findLive } from '../../domain/records';
import type { CardField, ViewSettings } from '../../domain/types';
import { sameSettings } from '../../domain/views';
import { usePlan } from '../../state/PlanContext';
import { ColourDot } from '../common/ColourDot';
import controls from '../common/controls.module.css';
import styles from './FilterBar.module.css';
import { Fold } from './Fold';
import { NameButton } from './NameButton';
import { Sidebar } from './Sidebar';

const CARD_FIELDS: readonly { readonly id: CardField; readonly name: string }[] = [
  { id: 'date', name: 'Date' },
  { id: 'labels', name: 'Labels' },
  { id: 'projects', name: 'Projects' },
  { id: 'description', name: 'Description' },
];

interface FilterBarProps {
  settings: ViewSettings;
  viewId: string | null;
  onChange: (changes: Partial<ViewSettings>) => void;
  onSaveView: (name: string) => void;
  onUpdateView: () => void;
  onClose: () => void;
}

/** Which items to show, what their cards show, and saving the result as a view. */
export function FilterBar({ settings, viewId, onChange, onSaveView, onUpdateView, onClose }: FilterBarProps) {
  const plan = usePlan();
  const facets = listFacets(plan, settings.filterIds);
  const { filterIds, cardFields } = settings;
  const view = viewId ? findLive(plan, 'views', viewId) : undefined;
  const isTicked = (facet: Facet) => facet.options.some((option) => filterIds.includes(option.id));

  return (
    <Sidebar title="Filters" side="left" onClose={onClose}>
      <div className={styles.actions}>
        <NameButton className={controls.button} prompt="Name this view" onAdd={onSaveView}>
          <Bookmark size={16} />
          Save view
        </NameButton>
        {view && !sameSettings(view.settings, settings) && (
          <button type="button" className={`${controls.button} ${styles.update}`} onClick={onUpdateView}>
            Save changes to {view.name}
          </button>
        )}
        {facets.some(isTicked) && (
          <button type="button" className={controls.button} onClick={() => onChange({ filterIds: [] })}>
            Clear filters
          </button>
        )}
      </div>

      <div>
        {facets.map((facet, index) => (
          <Fold key={facet.id} title={facet.name} startOpen={index === 0 || isTicked(facet)}>
            <Checkbox
              checked={!isTicked(facet)}
              onToggle={() => onChange({ filterIds: withoutOptions(filterIds, facet) })}
            >
              All
            </Checkbox>
            {facet.options.map((option) => (
              <Checkbox
                key={option.id}
                colour={option.colour}
                checked={filterIds.includes(option.id)}
                onToggle={() => onChange({ filterIds: toggled(filterIds, option.id) })}
              >
                {option.name}
              </Checkbox>
            ))}
          </Fold>
        ))}
      </div>

      <section>
        <h3 className={styles.heading}>Show on cards</h3>
        <Checkbox checked>Title</Checkbox>
        {CARD_FIELDS.map(({ id, name }) => (
          <Checkbox
            key={id}
            checked={cardFields.includes(id)}
            onToggle={() => onChange({ cardFields: toggled(cardFields, id) })}
          >
            {name}
          </Checkbox>
        ))}
      </section>
    </Sidebar>
  );
}

interface CheckboxProps {
  checked: boolean;
  colour?: ColourId;
  /** Without it, the box can't be changed. */
  onToggle?: () => void;
  children: ReactNode;
}

function Checkbox({ checked, colour, onToggle, children }: CheckboxProps) {
  return (
    <label className={styles.checkbox}>
      <input type="checkbox" checked={checked} disabled={!onToggle} onChange={onToggle} />
      {colour && <ColourDot colour={colour} />}
      {children}
    </label>
  );
}

function toggled<T>(list: readonly T[], value: T): readonly T[] {
  return list.includes(value) ? list.filter((other) => other !== value) : [...list, value];
}

const withoutOptions = (ids: readonly string[], facet: Facet) =>
  ids.filter((id) => !facet.options.some((option) => option.id === id));
