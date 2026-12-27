import { daysOut } from '../domain/backups';
import { isIsoDate, today } from '../domain/dates';
import type { IsoDate, Plan, PlanKind } from '../domain/types';
import type { Drive, Marks } from '../google/drive';
import { readPlanFile, writeBackupFile } from './planFile';

/** Backups kept in a folder in her Drive: one file a day, which the day's later ones replace. */

export interface DriveBackup {
  readonly id: string;
  readonly day: IsoDate;
  readonly takenAt: number;
}

const EVERY_MS = 30 * 60_000;
const RETRY_AFTER_MS = 5 * 60_000;

/** Which plan is backed up, and where to. */
export interface BackedUpPlan {
  readonly kind: PlanKind;
  /** The name of the folder. */
  readonly folder: string;
  /** Tells one shared plan from another. */
  readonly sharedFileId?: string;
}

export class DriveBackups {
  /** The last plan backed up from here, and when. */
  private latest: { readonly plan: Plan; readonly takenAt: number } | null = null;
  private isBusy = false;
  /** After a failure, such as a full Drive, when to try again. */
  private retryAt = 0;

  constructor(
    private readonly drive: Drive,
    private readonly source: BackedUpPlan,
  ) {}

  /** Newest first. */
  async list(): Promise<DriveBackup[]> {
    const files = await this.drive.find(this.marksFor('cadenceBackup'));
    return files
      .map(({ id, modifiedTime, appProperties }) => ({
        id,
        day: appProperties?.day ?? '',
        takenAt: Date.parse(modifiedTime),
      }))
      .filter(({ day }) => isIsoDate(day))
      .sort((a, b) => b.takenAt - a.takenAt);
  }

  /** Takes a backup if the plan has changed since the last one and that was a while ago. */
  async takeIfDue(plan: Plan): Promise<void> {
    const { latest } = this;
    if (
      this.isBusy ||
      Date.now() < this.retryAt ||
      latest?.plan === plan ||
      (latest && Date.now() - latest.takenAt < EVERY_MS)
    )
      return;
    this.isBusy = true;
    try {
      await this.take(plan);
      this.latest = { plan, takenAt: Date.now() };
    } catch (error) {
      this.retryAt = Date.now() + RETRY_AFTER_MS;
      throw error;
    } finally {
      this.isBusy = false;
    }
  }

  /** The plan in a backup, or null if it is damaged. */
  readonly read = async ({ id }: DriveBackup): Promise<Plan | null> =>
    readPlanFile(await this.drive.read(id), [this.source.kind]);

  private async take(plan: Plan): Promise<void> {
    const day = today();
    const content = await writeBackupFile(this.source.kind, plan);
    const backups = await this.list();
    const existing = backups.find((backup) => backup.day === day);
    if (existing) await this.drive.replace(existing.id, content);
    else {
      const marks = { ...this.marksFor('cadenceBackup'), day };
      await this.drive.create(`Cadence backup ${day}.json.gz`, marks, content, await this.findFolder());
    }
    for (const { id } of daysOut(backups, day)) await this.drive.bin(id);
  }

  private async findFolder(): Promise<string> {
    const marks = this.marksFor('cadenceBackupFolder');
    const [folder] = await this.drive.find(marks);
    return (folder ?? (await this.drive.createFolder(this.source.folder, marks))).id;
  }

  private marksFor(use: 'cadenceBackup' | 'cadenceBackupFolder'): Marks {
    const { kind, sharedFileId } = this.source;
    return { [use]: kind, ...(sharedFileId && { sharedFileId }) };
  }
}
