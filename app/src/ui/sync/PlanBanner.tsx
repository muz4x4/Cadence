import { useSaveFailed } from '../../state/PlanContext';
import { useSyncServices } from '../../state/SyncContext';
import { loadSharedPlan } from '../../storage/sharedPlan';
import { switchPlan } from '../../sync/choosePlan';
import styles from './PlanBanner.module.css';

/**
 * Says so whenever this isn't her real plan, and frames the whole screen in the same colour. Its button
 * goes straight between the demo and a plan shared with this device, or else opens the choice of plans.
 */
export function PlanBanner({ onChoosePlan }: { onChoosePlan: () => void }) {
  const { kind } = useSyncServices();
  // Changing plans loads the page again, which would lose anything that couldn't be saved.
  const saveFailed = useSaveFailed();
  if (kind === 'real') return null;

  // Their first name is enough, and leaves room on a phone.
  const owner = loadSharedPlan()?.owner.split(' ')[0];
  const button = (text: string, press: () => void) => (
    <button type="button" disabled={saveFailed} onClick={press}>
      {text}
    </button>
  );
  return (
    <aside className={styles.banner} data-kind={kind} aria-label="Which plan this is">
      {kind === 'demo' ? (
        <p>
          <strong>Demo plan</strong> for practice only
        </p>
      ) : (
        <p>
          <strong>View only</strong> {owner}’s plan
        </p>
      )}
      {kind === 'shared'
        ? button('Open the demo', () => switchPlan('demo'))
        : owner
          ? button(`Open ${owner}’s plan`, () => switchPlan('shared'))
          : button('Switch plan', onChoosePlan)}
    </aside>
  );
}
