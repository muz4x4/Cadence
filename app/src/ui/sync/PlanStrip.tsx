import { useSyncServices } from '../../state/SyncContext';
import { loadSharedPlan } from '../../storage/sharedPlan';
import styles from './PlanStrip.module.css';

/** Says so whenever this isn't her real plan. Pressing it opens the place to change plans. */
export function PlanStrip({ onSwitch }: { onSwitch: () => void }) {
  const { kind } = useSyncServices();
  if (kind === 'real') return null;
  return (
    <button type="button" className={styles.strip} data-kind={kind} onClick={onSwitch}>
      {kind === 'demo' ? (
        <strong>Demo plan: for practice</strong>
      ) : (
        <strong>View only: {loadSharedPlan()?.owner}’s plan</strong>
      )}
      <span>Switch</span>
    </button>
  );
}
