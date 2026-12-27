import { isUntouched } from '../domain/records';
import type { OwnPlanKind, Plan, PlanKind } from '../domain/types';
import { Drive } from '../google/drive';
import { pickSharedFile } from '../google/picker';
import { GoogleSignIn } from '../google/signIn';
import type { PlanStore } from '../state/planStore';
import { forgetLastSynced, loadLastSynced, saveLastSynced } from '../storage/lastSynced';
import { savePlanKind } from '../storage/planKind';
import { loadPlan, savePlan } from '../storage/planStorage';
import { loadSharedPlan, saveSharedPlan } from '../storage/sharedPlan';
import { DeviceBackups } from './deviceBackups';
import { DriveBackups } from './driveBackups';
import { ownPlanFile, type PlanFile, sharedPlanFile } from './driveFiles';
import { DRIVE_SCOPE, GOOGLE_PROJECT } from './googleProject';
import { readPlanFile } from './planFile';
import { type Account, PlanSync, type SyncMemory, WrongAccountError } from './planSync';

/** Puts the parts of syncing and backing up together for the plan that is open. */

export const signIn = new GoogleSignIn({
  clientId: GOOGLE_PROJECT.clientId,
  scope: DRIVE_SCOPE,
  storageKey: 'cadence.grid.google',
});
export const drive = new Drive(signIn);

/** Where backups of the open plan are kept. */
export interface Backups {
  /** None for someone else's plan, which can't be restored here. */
  readonly onDevice: DeviceBackups | null;
  /** For someone else's plan, these are copies in the Drive of whoever is looking at it. */
  readonly inDrive: DriveBackups;
}

const BACKUP_FOLDERS: Record<OwnPlanKind, string> = {
  demo: 'Cadence backups – Demo plan',
  real: 'Cadence backups – Real plan',
};

export function createBackups(kind: PlanKind): Backups {
  if (kind !== 'shared') {
    const inDrive = new DriveBackups(drive, { kind, folder: BACKUP_FOLDERS[kind] });
    return { onDevice: new DeviceBackups(kind), inDrive };
  }
  const { fileId = '', owner } = loadSharedPlan() ?? {};
  const source = { kind, folder: `Cadence backups – ${owner}’s plan`, sharedFileId: fileId };
  return { onDevice: null, inDrive: new DriveBackups(drive, source) };
}

/**
 * The plan in a backup file she has chosen, or null if it can't go in this plan. Someone who looks at her
 * real plan may have sent her their copy of it.
 */
export const readBackupFile = (kind: OwnPlanKind, file: Blob): Promise<Plan | null> =>
  readPlanFile(file, kind === 'real' ? ['real', 'shared'] : [kind]);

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
  new PlanSync(store, planFile(kind), account, memoryOf(kind));

/** Someone else's plan is shown just as it is in Drive, so there is nothing to remember. */
const memoryOf = (kind: PlanKind): SyncMemory =>
  kind === 'shared'
    ? { load: () => null, save: () => {} }
    : { load: () => loadLastSynced(kind), save: (at) => saveLastSynced(kind, at) };

/** The plan as it is in Drive, for when this device's copy can't be read. */
export async function readFromDrive(kind: PlanKind): Promise<Plan | null> {
  await account.confirm();
  const file = await planFile(kind).find();
  return file ? planFile(kind).read(file.id) : null;
}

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
