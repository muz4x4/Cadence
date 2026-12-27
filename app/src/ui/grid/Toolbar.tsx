import { Inbox, PanelLeft, SlidersHorizontal } from 'lucide-react';
import type { Facet } from '../../domain/facets';
import type { IsoDate, TimeScale, ViewSettings } from '../../domain/types';
import type { Panel } from '../../storage/deviceStorage';
import controls from '../common/controls.module.css';
import { DateJump } from './DateJump';
import { FacetPicker } from './FacetPicker';
import styles from './Toolbar.module.css';

const SCALES: readonly TimeScale[] = ['day', 'week', 'month', 'year'];

interface ToolbarProps {
  settings: ViewSettings;
  facets: readonly Facet[];
  colourFacet: Facet;
  firstDate: IsoDate;
  today: IsoDate;
  openPanels: readonly Panel[];
  inboxCount: number;
  onChange: (changes: Partial<ViewSettings>) => void;
  onGoToDate: (date: IsoDate) => void;
  onOpenPanel: (panel: Panel) => void;
}

export function Toolbar(props: ToolbarProps) {
  const { settings, facets, colourFacet, firstDate, today, openPanels, inboxCount } = props;
  const { onChange, onGoToDate, onOpenPanel } = props;
  const activeFilters = facets
    .flatMap((facet) => facet.options)
    .filter((option) => settings.filterIds.includes(option.id)).length;

  return (
    <header className={styles.toolbar}>
      <PanelButton panel="menu" label="Menu" openPanels={openPanels} onOpen={onOpenPanel}>
        <PanelLeft size={18} />
      </PanelButton>
      <PanelButton
        panel="filters"
        label="Filters"
        count={activeFilters}
        openPanels={openPanels}
        onOpen={onOpenPanel}
      >
        <SlidersHorizontal size={18} />
      </PanelButton>

      <fieldset className={styles.scales} aria-label="Columns">
        {SCALES.map((scale) => (
          <button
            key={scale}
            type="button"
            aria-pressed={scale === settings.scale}
            onClick={() => onChange({ scale })}
          >
            {scale}
          </button>
        ))}
      </fieldset>
      <button type="button" className={controls.button} onClick={() => onGoToDate(today)}>
        Today
      </button>
      <DateJump date={firstDate} today={today} onPick={onGoToDate} />

      <div className={styles.space} />
      <FacetPicker
        label="Colour"
        facets={facets}
        value={colourFacet}
        onPick={(colourBy) => onChange({ colourBy })}
      />
      <PanelButton
        panel="inbox"
        label="Inbox"
        count={inboxCount}
        openPanels={openPanels}
        onOpen={onOpenPanel}
      >
        <Inbox size={18} />
      </PanelButton>
    </header>
  );
}

/** Opens a sidebar. An open one has its own close button. */
interface PanelButtonProps {
  panel: Panel;
  label: string;
  count?: number;
  openPanels: readonly Panel[];
  onOpen: (panel: Panel) => void;
  children: React.ReactNode;
}

function PanelButton({ panel, label, count = 0, openPanels, onOpen, children }: PanelButtonProps) {
  if (openPanels.includes(panel)) return null;
  return (
    <button
      type="button"
      className={`${controls.iconButton} ${styles.panelButton}`}
      aria-label={label}
      title={label}
      onClick={() => onOpen(panel)}
    >
      {children}
      {count > 0 && <span className={styles.badge}>{count}</span>}
    </button>
  );
}
