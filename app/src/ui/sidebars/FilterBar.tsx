import { Bookmark } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ColourId } from '../../domain/colours';
import type { Facet } from '../../domain/facets';
import { tickedOptions } from '../../domain/grid';
import { findLive } from '../../domain/records';
import type { CardField, ViewSettings } from '../../domain/types';
import { sameSettings } from '../../domain/views';
import { useCanEdit, usePlan } from '../../state/PlanContext';
import { ColourDot } from '../common/ColourDot';
import controls from '../common/controls.module.css';
import { NameButton } from '../common/NameButton';
import styles from './FilterBar.module.css';
import { Fold } from './Fold';
import { Sidebar } from './Sidebar';

const CARD_FIELDS: readonly { readonly id: CardField; readonly name: string }[] = [
  { id: 'date', name: 'Date' },
  { id: 'labels', name: 'Labels' },
  { id: 'projects', name: 'Projects' },
  { id: 'description', name: 'Description' },
];

interface FilterBarProps {
  settings: ViewSettings;
  facets: readonly Facet[];
  viewId: string | null;
  openFolds: ReadonlySet<string>;
  onToggleFold: (id: string) => void;
  onChange: (changes: Partial<ViewSettings>) => void;
  onSaveView: (name: string) => void;
  onUpdateView: () => void;
  onClose: () => void;
}

/**
 * Which items to show, what they show, and saving the result as a view. Buttons that don't apply are
 * greyed rather than hidden, so nothing moves when she ticks a box.
 */
export function FilterBar(props: FilterBarProps) {
  const { settings, facets, viewId, openFolds, onToggleFold, onChange, onSaveView, onUpdateView, onClose } =
    props;
  const plan = usePlan();
  const { filterIds, cardFields } = settings;
  const view = viewId ? findLive(plan, 'views', viewId) : undefined;
  const canUpdate = useCanEdit() && view !== undefined && !sameSettings(view.settings, settings);
  const tickCount = (facet: Facet) => tickedOptions(facet, settings).length;

  return (
    <Sidebar title="Filters" side="left" onClose={onClose}>
      <div className={styles.actions}>
        <NameButton className={controls.button} prompt="Name this view" onAdd={onSaveView}>
          <Bookmark size={16} />
          Save view
        </NameButton>
        <button
          type="button"
          className={controls.button}
          aria-label="Clear filters"
          disabled={!facets.some(tickCount)}
          onClick={() => onChange({ filterIds: [] })}
        >
          Clear
        </button>
        <button
          type="button"
          className={`${controls.button} ${styles.update}`}
          disabled={!canUpdate}
          onClick={onUpdateView}
        >
          <span>{view ? `Update ${view.name}` : 'Update view'}</span>
        </button>
      </div>

      <div>
        {facets.map((facet) => (
          <Fold
            key={facet.id}
            title={facet.name}
            count={tickCount(facet)}
            isOpen={openFolds.has(`filters ${facet.id}`)}
            onToggle={() => onToggleFold(`filters ${facet.id}`)}
          >
            <Checkbox
              checked={!tickCount(facet)}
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
        <h3 className={styles.heading}>Show on items</h3>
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
