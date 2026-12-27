import { useSyncServices, useSyncStatus } from '../../state/SyncContext';
import type { SyncState } from '../../sync/planSync';
import { formatMoment } from './formatMoment';
import styles from './SyncButton.module.css';
import { useSignIn } from './useSignIn';

type Light = 'green' | 'amber' | 'red' | 'grey';

const LIGHTS: Record<SyncState, { readonly light: Light; readonly text: string }> = {
  synced: { light: 'green', text: 'Synced' },
  syncing: { light: 'amber', text: 'Syncing' },
  waiting: { light: 'amber', text: 'Waiting' },
  'sign in': { light: 'red', text: 'Sign in' },
  problem: { light: 'red', text: 'Problem' },
  offline: { light: 'grey', text: 'Offline' },
  'not connected': { light: 'grey', text: 'Connect' },
};

/** A traffic light for the sync. Pressing it syncs now, or does whatever is needed first. */
export function SyncButton({ onOpenDetails }: { onOpenDetails: () => void }) {
  const { sync } = useSyncServices();
  const { state, syncedAt } = useSyncStatus();
  const { begin } = useSignIn();
  const { light, text } = LIGHTS[state];
  const lastSynced = syncedAt && `Last synced ${formatMoment(syncedAt)}`;

  const press = () => {
    if (state === 'sign in') begin();
    else if (state === 'not connected' || state === 'problem') onOpenDetails();
    else sync.syncNow();
  };

  return (
    <button
      type="button"
      className={styles.button}
      data-light={light}
      title={lastSynced || undefined}
      onClick={press}
    >
      <span className={styles.light} data-busy={state === 'syncing'} />
      <span>{text}</span> {state === 'not connected' && <span className={styles.detail}>Google Drive</span>}
      {syncedAt && state !== 'syncing' && <time className={styles.detail}>{formatMoment(syncedAt)}</time>}
    </button>
  );
}
