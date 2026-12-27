import { useSyncServices } from '../../state/SyncContext';
import { loadSharedPlan } from '../../storage/sharedPlan';
import { signIn } from '../../sync/services';
import { useLoaded } from '../common/useLoaded';
import settings from '../settings/Settings.module.css';
import { formatMoment } from './formatMoment';

/** Explains the copies kept of someone else's plan. They are for its owner to restore, not this device. */
export function SharedCopies() {
  const owner = loadSharedPlan()?.owner;
  return (
    <section className={settings.section}>
      <h3>Your copies of this plan</h3>
      <p>
        Each day you open this plan, a copy goes to your own Google Drive, in “Cadence backups – {owner}’s
        plan”. If {owner} ever needs one, send them the file. They can load it with “Restore from a file”.
      </p>
      {signIn.getToken() && <LatestCopy />}
    </section>
  );
}

function LatestCopy() {
  const { inDrive } = useSyncServices().backups;
  const copies = useLoaded(() => inDrive.list());
  if (copies === 'loading') return <p>Looking…</p>;
  if (copies === 'failed') return <p>Your copies couldn’t be listed. Close this and try again.</p>;
  const [latest] = copies;
  return <p>{latest ? `Last copy: ${formatMoment(latest.takenAt)}.` : 'No copies yet.'}</p>;
}
