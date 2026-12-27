import { useState } from 'react';
import type { Plan, PlanKind } from '../domain/types';
import { replaceUnreadablePlan } from '../storage/planStorage';
import { type Backups, readFromDrive, signIn } from '../sync/services';
import controls from './common/controls.module.css';
import { BackupList } from './sync/BackupList';
import { useSignIn } from './sync/useSignIn';

/**
 * Shown instead of the app, so that nothing can overwrite a plan that couldn't be read. Any good copy
 * she chooses takes its place.
 */
export function UnreadablePlan({ kind, backups }: { kind: PlanKind; backups: Backups }) {
  const google = useSignIn();
  const [problem, setProblem] = useState<string | null>(null);

  const restore = async (plan: Plan) => {
    try {
      await replaceUnreadablePlan(kind, plan);
      window.location.reload();
    } catch {
      setProblem('That copy couldn’t be saved on this device. Nothing has changed.');
    }
  };
  const openDriveCopy = async () => {
    try {
      const plan = await readFromDrive(kind);
      if (plan) await restore(plan);
      else setProblem('There is no copy of this plan in Google Drive.');
    } catch {
      setProblem('The copy in Google Drive couldn’t be opened. Check that you’re online, then try again.');
    }
  };

  return (
    <main className="notice">
      <h1>Your plan couldn’t be opened</h1>
      <p>
        Nothing has been changed or deleted. Please don’t clear any browser data. Tell Muz what you see here,
        or choose a good copy below.
      </p>
      {signIn.isConnected() && (
        <button
          type="button"
          className={controls.primary}
          onClick={signIn.getToken() ? openDriveCopy : google.begin}
        >
          {signIn.getToken() ? 'Get it from Google Drive' : 'Sign in to get it from Google Drive'}
        </button>
      )}
      {(problem ?? google.problem) && <p role="alert">{problem ?? google.problem}</p>}
      {kind !== 'shared' && <BackupList kind={kind} backups={backups} onRestore={restore} />}
    </main>
  );
}
