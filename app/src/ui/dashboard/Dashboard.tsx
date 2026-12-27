import { ArrowLeft, PanelLeft } from 'lucide-react';
import { useMemo } from 'react';
import { buildTiles, doneLabel, type PressingItem, type Tile, URGENT_DAYS } from '../../domain/dashboard';
import { findLive } from '../../domain/records';
import type { IsoDate } from '../../domain/types';
import { describeDays } from '../../domain/when';
import { usePlan } from '../../state/PlanContext';
import type { Panel } from '../../state/useViewState';
import { ColourDot } from '../common/ColourDot';
import controls from '../common/controls.module.css';
import { PanelButton } from '../common/PanelButton';
import styles from './Dashboard.module.css';

/** How many items a tile names. The counts cover the rest. */
const ITEMS_NAMED = 3;

interface DashboardProps {
  groupId: string;
  today: IsoDate;
  openPanels: readonly Panel[];
  onOpenPanel: (panel: Panel) => void;
  onPickLabel: (labelId: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

/** A group's labels as tiles, the ones needing most attention first. */
export function Dashboard(props: DashboardProps) {
  const { groupId, today, openPanels, onOpenPanel, onPickLabel, onOpenSettings, onClose } = props;
  const plan = usePlan();
  const tiles = useMemo(() => buildTiles(plan, groupId, today), [plan, groupId, today]);
  const group = findLive(plan, 'groups', groupId);
  if (!group) return null;

  return (
    <section className={styles.dashboard} aria-label={`${group.name} dashboard`}>
      <header className={styles.header}>
        <PanelButton panel="menu" label="Menu" openPanels={openPanels} onOpen={onOpenPanel}>
          <PanelLeft size={18} />
        </PanelButton>
        <h2>{group.name}</h2>
        <button type="button" className={controls.button} onClick={onClose}>
          <ArrowLeft size={16} />
          Back to the grid
        </button>
      </header>

      {!doneLabel(plan) && (
        <div className={styles.hint}>
          <p>To see what’s late or due soon, choose which label means an item is done.</p>
          <button type="button" className={controls.button} onClick={onOpenSettings}>
            Open Settings
          </button>
        </div>
      )}

      {tiles.length === 0 && <p className={styles.quiet}>This group has no labels yet.</p>}
      <ul className={styles.tiles}>
        {tiles.map((tile) => (
          <li key={tile.label.id}>
            <TileButton tile={tile} onPick={() => onPickLabel(tile.label.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function TileButton({ tile, onPick }: { tile: Tile; onPick: () => void }) {
  const { label, pressing, lateCount, urgentCount, withoutStatusCount, itemCount } = tile;
  const highCount = pressing.filter(({ isHigh }) => isHigh).length;
  const unnamedCount = pressing.length - ITEMS_NAMED;

  return (
    <button type="button" className={styles.tile} data-late={lateCount > 0} onClick={onPick}>
      <strong className={styles.name}>
        <ColourDot colour={label.colour} />
        {label.name}
      </strong>

      {pressing.length === 0 ? (
        <span className={styles.quiet}>Nothing urgent</span>
      ) : (
        <>
          <span className={styles.reasons}>
            {lateCount > 0 && <span className={styles.late}>{lateCount} late</span>}
            {urgentCount > 0 && (
              <span>
                {urgentCount} due within {URGENT_DAYS} days
              </span>
            )}
            {highCount > 0 && <span>{highCount} high priority</span>}
          </span>
          <span className={styles.quiet}>{countStatuses(pressing)}</span>
          <span className={styles.items}>
            {pressing.slice(0, ITEMS_NAMED).map(({ item, status, isLate }) => (
              <span key={item.id} className={styles.item}>
                <span>{item.title}</span>
                <small className={isLate ? styles.late : undefined}>
                  {describeDays(item)} · {status.name}
                </small>
              </span>
            ))}
            {unnamedCount > 0 && <small>and {unnamedCount} more</small>}
          </span>
        </>
      )}

      <small className={styles.total}>
        {itemCount} {itemCount === 1 ? 'item' : 'items'}
        {withoutStatusCount > 0 && ` · ${withoutStatusCount} without a status`}
      </small>
    </button>
  );
}

/** '3 To write · 1 In review' */
function countStatuses(pressing: readonly PressingItem[]): string {
  const counts = new Map<string, number>();
  for (const { status } of pressing) counts.set(status.name, (counts.get(status.name) ?? 0) + 1);
  return [...counts].map(([name, count]) => `${count} ${name}`).join(' · ');
}
