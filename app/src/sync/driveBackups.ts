import { daysOut, tooManyByHand } from '../domain/backups';
import { isIsoDate, today } from '../domain/dates';
import type { IsoDate, Plan, PlanKind } from '../domain/types';
import type { Drive, Marks } from '../google/drive';
import { readPlanFile, writeBackupFile } from './planFile';

/**
 * Backups kept in a folder in her Drive. The automatic ones are one file a day, which the day's later
 * ones replace. The ones she takes herself have their own mark, as every device, even on an older version,
 * clears out the files with the automatic mark.
 */

export interface DriveBackup {
  readonly id: string;
  readonly takenAt: number;
  /** Whether she took it herself. */
  readonly isByHand: boolean;
}

interface DailyBackup extends DriveBackup {
  readonly day: IsoDate;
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
  private findingFolder: Promise<string> | null = null;

  constructor(
    private readonly drive: Drive,
    private readonly source: BackedUpPlan,
  ) {}

  /** Newest first. */
  async list(): Promise<DriveBackup[]> {
    const lists = await Promise.all([this.listDaily(), this.listByHand()]);
    return lists.flat().sort((a, b) => b.takenAt - a.takenAt);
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

  /** Takes one because she asked for it, even while an automatic one is under way. */
  async takeByHand(plan: Plan): Promise<void> {
    const name = `Cadence backup by you ${today()} ${timeForName()}.json.gz`;
    const content = await writeBackupFile(this.source.kind, plan);
    await this.drive.create(name, this.marksFor('cadenceKeptBackup'), content, await this.findFolder());
    try {
      for (const { id } of tooManyByHand(await this.listByHand())) await this.drive.bin(id);
    } catch (error) {
      // Hers is safely in Drive by now, so this must not make it look as if it failed.
      console.warn(error);
    }
  }

  /** The plan in a backup, or null if it is damaged. */
  readonly read = async ({ id }: DriveBackup): Promise<Plan | null> =>
    readPlanFile(await this.drive.read(id), [this.source.kind]);

  private async take(plan: Plan): Promise<void> {
    const day = today();
    const content = await writeBackupFile(this.source.kind, plan);
    const backups = await this.listDaily();
    const existing = backups.find((backup) => backup.day === day);
    if (existing) await this.drive.replace(existing.id, content);
    else {
      const marks = { ...this.marksFor('cadenceBackup'), day };
      await this.drive.create(`Cadence backup ${day}.json.gz`, marks, content, await this.findFolder());
    }
    for (const { id } of daysOut(backups, day)) await this.drive.bin(id);
  }

  private async listDaily(): Promise<DailyBackup[]> {
    const files = await this.drive.find(this.marksFor('cadenceBackup'));
    return files
      .map(({ id, modifiedTime, appProperties }) => ({
        id,
        day: appProperties?.day ?? '',
        takenAt: Date.parse(modifiedTime),
        isByHand: false,
      }))
      .filter(({ day }) => isIsoDate(day))
      .sort((a, b) => b.takenAt - a.takenAt);
  }

  private async listByHand(): Promise<DriveBackup[]> {
    const files = await this.drive.find(this.marksFor('cadenceKeptBackup'));
    // By when it was made, as renaming a file counts as modifying it.
    return files.map(({ id, createdTime }) => ({ id, takenAt: Date.parse(createdTime), isByHand: true }));
  }

  /** Two backups at the same moment share one search, so that they don't each make a folder. */
  private findFolder(): Promise<string> {
    this.findingFolder ??= this.findOrMakeFolder().finally(() => {
      this.findingFolder = null;
    });
    return this.findingFolder;
  }

  private async findOrMakeFolder(): Promise<string> {
    const marks = this.marksFor('cadenceBackupFolder');
    const [folder] = await this.drive.find(marks);
    return (folder ?? (await this.drive.createFolder(this.source.folder, marks))).id;
  }

  private marksFor(use: 'cadenceBackup' | 'cadenceKeptBackup' | 'cadenceBackupFolder'): Marks {
    const { kind, sharedFileId } = this.source;
    return { [use]: kind, ...(sharedFileId && { sharedFileId }) };
  }
}

/** '14.05'. A colon isn't allowed in a file's name on every computer. */
const timeForName = (now = new Date()): string => now.toTimeString().slice(0, 5).replace(':', '.');
