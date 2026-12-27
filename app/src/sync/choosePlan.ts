import { isUntouched } from '../domain/merging';
import type { PlanKind } from '../domain/types';
import { pickSharedFile } from '../google/picker';
import { forgetLastSynced } from '../storage/lastSynced';
import { savePlanKind } from '../storage/planKind';
import { loadPlan, savePlan } from '../storage/planStorage';
import { saveSharedPlan } from '../storage/sharedPlan';
import { sharedPlanFile } from './driveFiles';
import { GOOGLE_PROJECT } from './googleProject';
import { drive, readFromDrive, signIn } from './services';

/** Changing which plan is open, and whether this device is connected to Google Drive. */

/** Whether anything has been done to this account's real plan, here or on another device. */
export async function isRealPlanUsed(): Promise<boolean> {
  const here = await loadPlan('real');
  if (here.status === 'unreadable' || (here.status === 'loaded' && !isUntouched(here.plan))) return true;
  if (!signIn.getToken()) return false;
  const plan = await readFromDrive('real');
  return plan !== null && !isUntouched(plan);
}

/** Opens another plan. The page loads again, so that nothing of this one is left in memory. */
export function switchPlan(kind: PlanKind): void {
  savePlanKind(kind);
  window.location.reload();
}

export function disconnect(): void {
  signIn.disconnect();
  forgetLastSynced();
  window.location.reload();
}

/** Lets her pick a plan that someone has shared, and opens it to look at. */
export async function openSharedPlan(): Promise<void> {
  const token = signIn.getToken();
  if (!token) {
    if (!(await signIn.begin())) throw new Error('Google can’t be reached');
    return;
  }
  const fileId = await pickSharedFile({
    token,
    apiKey: GOOGLE_PROJECT.apiKey,
    projectNumber: GOOGLE_PROJECT.number,
    title: 'Choose the Cadence plan shared with you',
  });
  if (!fileId) return;
  const file = await drive.getFile(fileId);
  await savePlan('shared', await sharedPlanFile(drive, fileId).read(fileId));
  saveSharedPlan({ fileId, owner: file.owners?.[0]?.displayName ?? 'Someone' });
  switchPlan('shared');
}
