import type { Plan, PlanKind } from '../domain/types';
import { Drive } from '../google/drive';
import { pickSharedFile } from '../google/picker';
import { GoogleSignIn } from '../google/signIn';
import type { PlanStore } from '../state/planStore';
import { savePlanKind } from '../storage/planKind';
import { savePlan } from '../storage/planStorage';
import { loadSharedPlan, saveSharedPlan } from '../storage/sharedPlan';
import { DeviceBackups } from './deviceBackups';
import { DriveBackups } from './driveBackups';
import { ownPlanFile, type PlanFile, sharedPlanFile } from './driveFiles';
import { DRIVE_SCOPE, GOOGLE_PROJECT } from './googleProject';
import { type Account, PlanSync, WrongAccountError } from './planSync';

/** Puts the parts of syncing and backing up together for the plan that is open. */

export const signIn = new GoogleSignIn({
  clientId: GOOGLE_PROJECT.clientId,
  scope: DRIVE_SCOPE,
  storageKey: 'cadence.grid.google',
});
export const drive = new Drive(signIn);

/** Where backups of the open plan are kept. */
export interface Backups {
  readonly onDevice: DeviceBackups;
  readonly inDrive: DriveBackups;
}

/** None for someone else's plan: backing that up is up to them. */
export const createBackups = (kind: PlanKind): Backups | null =>
  kind === 'shared' ? null : { onDevice: new DeviceBackups(kind), inDrive: new DriveBackups(drive, kind) };

const account: Account = {
  isConnected: signIn.isConnected,
  getToken: signIn.getToken,
  isOnline: () => navigator.onLine,
  confirm: async () => {
    const email = await drive.getEmail();
    const usual = signIn.getEmail();
    if (usual && usual !== email) {
      signIn.refuseAccount();
      throw new WrongAccountError(
        `This device syncs with ${usual}, but you signed in as ${email}. Sign in again as ${usual}, or disconnect this device first.`,
      );
    }
    signIn.setEmail(email);
  },
};

const planFile = (kind: PlanKind): PlanFile =>
  kind === 'shared' ? sharedPlanFile(drive, loadSharedPlan()?.fileId ?? '') : ownPlanFile(drive, kind);

export const createSync = (kind: PlanKind, store: PlanStore): PlanSync =>
  new PlanSync(store, planFile(kind), account);

/** The plan as it is in Drive, for when this device's copy can't be read. */
export async function readFromDrive(kind: PlanKind): Promise<Plan | null> {
  await account.confirm();
  const file = await planFile(kind).find();
  return file ? planFile(kind).read(file.id) : null;
}

/** Opens another plan. The page loads again, so that nothing of this one is left in memory. */
export function switchPlan(kind: PlanKind): void {
  savePlanKind(kind);
  window.location.reload();
}

export function disconnect(): void {
  signIn.disconnect();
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
  savePlan('shared', await sharedPlanFile(drive, fileId).read(fileId));
  saveSharedPlan({ fileId, owner: file.owners?.[0]?.displayName ?? 'Someone' });
  switchPlan('shared');
}
