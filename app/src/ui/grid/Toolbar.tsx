import { Inbox, PanelLeft, Redo2, SlidersHorizontal, Undo2 } from 'lucide-react';
import type { Facet } from '../../domain/facets';
import { tickedOptions } from '../../domain/grid';
import type { IsoDate, TimeScale, ViewSettings } from '../../domain/types';
import { useHistory } from '../../state/PlanContext';
import type { Panel } from '../../state/useViewState';
import controls from '../common/controls.module.css';
import { PanelButton } from '../common/PanelButton';
import { SyncButton } from '../sync/SyncButton';
import { DateJump } from './DateJump';
import styles from './Toolbar.module.css';

const SCALES: readonly TimeScale[] = ['day', 'week', 'month', 'year'];

interface ToolbarProps {
  settings: ViewSettings;
  facets: readonly Facet[];
  firstDate: IsoDate;
  today: IsoDate;
  openPanels: readonly Panel[];
  inboxCount: number;
  onChange: (changes: Partial<ViewSettings>) => void;
  onGoToDate: (date: IsoDate) => void;
  onOpenPanel: (panel: Panel) => void;
  onOpenPlanAndDrive: () => void;
}

export function Toolbar(props: ToolbarProps) {
  const { settings, facets, firstDate, today, openPanels, inboxCount } = props;
  const { onChange, onGoToDate, onOpenPanel, onOpenPlanAndDrive } = props;
  const { canUndo, canRedo, undo, redo } = useHistory();
  const activeFilters = facets.flatMap((facet) => tickedOptions(facet, settings)).length;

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
      <button
        type="button"
        className={`${controls.button} ${styles.today}`}
        onClick={() => onGoToDate(today)}
      >
        Today
      </button>
      <DateJump date={firstDate} today={today} onPick={onGoToDate} />

      <div className={styles.changes}>
        <SyncButton onOpenDetails={onOpenPlanAndDrive} />
        <button
          type="button"
          className={`${controls.iconButton} ${styles.step}`}
          aria-label="Undo"
          title="Undo"
          disabled={!canUndo}
          onClick={undo}
        >
          <Undo2 size={18} />
        </button>
        <button
          type="button"
          className={`${controls.iconButton} ${styles.step}`}
          aria-label="Redo"
          title="Redo"
          disabled={!canRedo}
          onClick={redo}
        >
          <Redo2 size={18} />
        </button>
      </div>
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
