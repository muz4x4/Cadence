import { replacePlan } from '../domain/merging';
import type { Plan } from '../domain/types';
import { samplePlan } from '../sample/samplePlan';
import { useHistory, usePlan, useRun } from '../state/PlanContext';
import { useSyncServices } from '../state/SyncContext';
import { openSharedPlan } from '../sync/choosePlan';
import type { ToastMessage } from './common/Toast';
import { useToday } from './useToday';

/** The ways to put another plan in place of the one on the screen, each saying how it went. */
export function useReplacePlan(showToast: (message: ToastMessage) => void) {
  const plan = usePlan();
  const run = useRun();
  const { undo } = useHistory();
  const { backups } = useSyncServices();
  const today = useToday();

  /** Swaps the whole plan for another, on every device. */
  const replaceEverything = (target: Plan) => {
    const replaced = run((current) => replacePlan(current, target));
    showToast({
      text: 'Everything has been replaced.',
      action: { label: 'Undo', lastsUntilAfter: replaced, run: undo },
    });
  };

  /** Backs up what is there first, and asks again if that can't be done. */
  const restore = async (target: Plan) => {
    try {
      await backups.onDevice?.takeBeforeReplacing(plan);
      replaceEverything(target);
    } catch (error) {
      console.warn(error);
      showToast({
        text: 'Nothing has changed, because the plan here couldn’t be backed up first.',
        action: { label: 'Replace anyway', lastsUntilAfter: plan, run: () => replaceEverything(target) },
      });
    }
  };

  const resetToSample = () => restore(samplePlan(today));

  const openShared = async () => {
    try {
      await openSharedPlan();
    } catch (error) {
      console.warn(error);
      showToast({
        text: 'That plan couldn’t be opened. Check that you’re online and that it’s a Cadence plan.',
      });
    }
  };

  return { resetToSample, restore, openShared };
}
