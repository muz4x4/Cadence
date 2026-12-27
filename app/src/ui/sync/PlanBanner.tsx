import { useSyncServices } from '../../state/SyncContext';
import { loadSharedPlan } from '../../storage/sharedPlan';
import styles from './PlanBanner.module.css';

/** Says so whenever this isn't her real plan, and frames the whole screen in the same colour. */
export function PlanBanner({ onSwitch }: { onSwitch: () => void }) {
  const { kind } = useSyncServices();
  if (kind === 'real') return null;
  return (
    <aside className={styles.banner} data-kind={kind} aria-label="Which plan this is">
      <p>
        {kind === 'demo' ? (
          <>
            <strong>Demo plan</strong> for practice only
          </>
        ) : (
          <>
            <strong>View only</strong> {loadSharedPlan()?.owner}’s plan
          </>
        )}
      </p>
      <button type="button" onClick={onSwitch}>
        Switch plan
      </button>
    </aside>
  );
}
