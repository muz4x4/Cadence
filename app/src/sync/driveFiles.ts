import type { OwnPlanKind, Plan } from '../domain/types';
import { type Drive, DriveError, type DriveFile } from '../google/drive';
import { readPlanFile, writePlanFile } from './planFile';

/** The file in Drive that a plan is synced with. */
export interface PlanFile {
  /** Finds the file, first making it from this plan if there isn't one. */
  open(plan: Plan): Promise<DriveFile>;
  /** Finds the file without ever making one. */
  find(): Promise<DriveFile | undefined>;
  /** The file as it is now, without its contents. */
  check(id: string): Promise<DriveFile>;
  read(id: string): Promise<Plan>;
  /** Missing for a plan that this device may only look at. */
  readonly write?: (id: string, plan: Plan) => Promise<DriveFile>;
}

export class UnreadableFileError extends Error {}

const NAMES: Record<OwnPlanKind, string> = {
  demo: 'Cadence – Demo plan.json',
  real: 'Cadence – Real plan.json',
};

/** Her own plan. Every device finds the same file by its mark, whatever it is called. */
export function ownPlanFile(drive: Drive, kind: OwnPlanKind): PlanFile {
  const marks = { cadencePlan: kind };
  // Two devices could each make one at the same moment. Both then settle on the older.
  const find = async () => (await drive.find(marks))[0];
  return {
    find,
    open: async (plan) => (await find()) ?? drive.create(NAMES[kind], marks, writePlanFile(kind, plan)),
    check: (id) => checkFile(drive, id),
    read: (id) => readFile(drive, id, [kind]),
    write: (id, plan) => drive.replace(id, writePlanFile(kind, plan)),
  };
}

/** Someone else's plan. There is no way to write to it from here. */
export function sharedPlanFile(drive: Drive, fileId: string): PlanFile {
  return {
    find: () => checkFile(drive, fileId),
    open: () => checkFile(drive, fileId),
    check: (id) => checkFile(drive, id),
    read: (id) => readFile(drive, id, ['real', 'demo']),
  };
}

async function checkFile(drive: Drive, id: string): Promise<DriveFile> {
  const file = await drive.getFile(id);
  if (file.trashed) throw new DriveError('missing');
  return file;
}

async function readFile(drive: Drive, id: string, kinds: readonly OwnPlanKind[]): Promise<Plan> {
  const plan = await readPlanFile(await drive.read(id), kinds);
  if (!plan) throw new UnreadableFileError();
  return plan;
}
