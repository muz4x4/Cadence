import type { ReactNode } from 'react';
import type { Plan, PlanKind } from '../../domain/types';
import { usePlan, useSaveFailed } from '../../state/PlanContext';
import { useSyncServices, useSyncStatus } from '../../state/SyncContext';
import { loadSharedPlan } from '../../storage/sharedPlan';
import { disconnect, isRealPlanUsed, switchPlan } from '../../sync/choosePlan';
import type { SyncState } from '../../sync/planSync';
import { signIn } from '../../sync/services';
import { ConfirmButton } from '../common/ConfirmButton';
import controls from '../common/controls.module.css';
import { PLAN_NAMES } from '../common/planNames';
import { useLoaded } from '../common/useLoaded';
import settings from '../settings/Settings.module.css';
import { BackupList } from './BackupList';
import { formatMoment } from './formatMoment';
import styles from './PlanAndDrive.module.css';
import { SharedCopies } from './SharedCopies';
import { useSignIn } from './useSignIn';

interface PlanAndDriveProps {
  onRestore: (plan: Plan) => void;
  onOpenShared: () => void;
}

/** Which plan is open, its connection to Google Drive, and its backups. */
export function PlanAndDrive({ onRestore, onOpenShared }: PlanAndDriveProps) {
  const { kind, backups } = useSyncServices();
  const plan = usePlan();
  return (
    <>
      <PlanChoice onOpenShared={onOpenShared} />
      <Connection />
      {kind === 'shared' ? (
        <SharedCopies />
      ) : (
        <BackupList kind={kind} backups={backups} plan={plan} onRestore={onRestore} />
      )}
    </>
  );
}

function PlanChoice({ onOpenShared }: { onOpenShared: () => void }) {
  const { kind } = useSyncServices();
  const shared = loadSharedPlan();
  // Changing plans loads the page again, which would lose anything that couldn't be saved.
  const saveFailed = useSaveFailed();
  // Beside someone else's plan, an empty one of her own called "Real" would only confuse. If that can't
  // be checked, it shows, so that a plan with something in it is never out of reach.
  const isRealUsed = useLoaded(isRealPlanUsed);
  const showsReal = !shared || kind === 'real' || isRealUsed === true || isRealUsed === 'failed';
  const choice = (option: PlanKind, name: string) => (
    <button
      type="button"
      className={controls.button}
      aria-pressed={option === kind}
      disabled={saveFailed}
      onClick={() => option !== kind && switchPlan(option)}
    >
      {name}
    </button>
  );
  return (
    <section className={settings.section}>
      <h3>Plan on this device</h3>
      <div className={styles.plans}>
        {choice('demo', PLAN_NAMES.demo)}
        {showsReal && choice('real', PLAN_NAMES.real)}
        {shared && choice('shared', `${shared.owner}’s plan (view only)`)}
      </div>
      <p>Each plan has its own file and backups, so nothing in one ever reaches another.</p>
      {signIn.isConnected() && (
        <button
          type="button"
          className={`${controls.button} ${controls.start}`}
          disabled={saveFailed}
          onClick={onOpenShared}
        >
          Look at a plan shared with me…
        </button>
      )}
    </section>
  );
}

const EXPLANATIONS: Record<Exclude<SyncState, 'not connected' | 'problem'>, string> = {
  synced: 'Everything here is in Google Drive.',
  syncing: 'Syncing now.',
  waiting: 'Your last changes are saved on this device. They will go to Google Drive in a moment.',
  offline:
    'You’re offline. Your changes are saved on this device, and will go to Google Drive by themselves.',
  'sign in': 'Google needs you to sign in again. Your changes are saved on this device until then.',
};

function Connection() {
  const { sync } = useSyncServices();
  const { state, syncedAt, problem } = useSyncStatus();
  const google = useSignIn();
  const email = signIn.getEmail();

  let content: ReactNode;
  if (state === 'not connected') {
    content = (
      <>
        <p>
          Keep your plan in your own Google Drive, so that it’s the same on all your devices and safe if you
          lose one. Cadence can only see the files it makes and any you choose for it.
        </p>
        <button type="button" className={`${controls.primary} ${controls.start}`} onClick={google.begin}>
          Connect Google Drive
        </button>
      </>
    );
  } else {
    const needsSignIn = state === 'sign in' || !signIn.getToken();
    content = (
      <>
        <p role="status">{state === 'problem' ? problem : EXPLANATIONS[state]}</p>
        <p>
          {email && `Connected as ${email}. `}
          {syncedAt && `Last synced ${formatMoment(syncedAt)}.`}
        </p>
        <div className={styles.plans}>
          <button
            type="button"
            className={controls.primary}
            onClick={needsSignIn ? google.begin : sync.syncNow}
          >
            {needsSignIn ? 'Sign in to Google' : 'Sync now'}
          </button>
          <ConfirmButton className={controls.danger} question="Stop syncing here?" onConfirm={disconnect}>
            Disconnect this device
          </ConfirmButton>
        </div>
      </>
    );
  }
  return (
    <section className={settings.section}>
      <h3>Google Drive</h3>
      {content}
      {google.problem && <p role="alert">{google.problem}</p>}
    </section>
  );
}
