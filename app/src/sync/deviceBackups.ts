import { agedOut } from '../domain/backups';
import type { OwnPlanKind, Plan } from '../domain/types';
import { readPlan } from '../storage/planStorage';
import { Table } from '../storage/table';

/** Backups kept in this browser, taken by themselves as she works. */

export interface DeviceBackup {
  readonly id: string;
  readonly kind: OwnPlanKind;
  readonly takenAt: number;
  /** Set on one taken just before the whole plan was replaced. */
  readonly isBeforeReplacing: boolean;
  readonly plan: Plan;
}

const EVERY_MS = 5 * 60_000;
const KEEP_BEFORE_REPLACING = 5;

const table = new Table<DeviceBackup>('cadence.grid.backups', 'backups', 'id');

export class DeviceBackups {
  private latest: DeviceBackup | undefined;

  constructor(private readonly kind: OwnPlanKind) {}

  /** Newest first. */
  async list(): Promise<DeviceBackup[]> {
    const all = await table.getAll();
    return all.filter(({ kind }) => kind === this.kind).sort((a, b) => b.takenAt - a.takenAt);
  }

  /** Takes a backup if the plan has changed since the last one and that was a while ago. */
  async takeIfDue(plan: Plan): Promise<void> {
    if (this.latest?.plan === plan || (this.latest && Date.now() - this.latest.takenAt < EVERY_MS)) return;
    const [newest] = await this.list();
    if (newest && JSON.stringify(newest.plan) === JSON.stringify(plan)) this.latest = { ...newest, plan };
    else await this.take(plan, false);
  }

  /** Takes one now, before the whole plan is replaced. */
  readonly takeBeforeReplacing = (plan: Plan): Promise<void> => this.take(plan, true);

  /** The plan in a backup, or null if it is damaged. */
  readonly read = ({ plan }: DeviceBackup): Plan | null => readPlan(plan);

  private async take(plan: Plan, isBeforeReplacing: boolean): Promise<void> {
    const takenAt = Date.now();
    const backup = {
      id: `${this.kind} ${crypto.randomUUID()}`,
      kind: this.kind,
      takenAt,
      isBeforeReplacing,
      plan,
    };
    await table.put(backup);
    this.latest = backup;
    await this.clearOut(takenAt);
  }

  private async clearOut(now: number): Promise<void> {
    const backups = await this.list();
    const finished = [
      ...agedOut(
        backups.filter((backup) => !backup.isBeforeReplacing),
        now,
      ),
      ...backups.filter((backup) => backup.isBeforeReplacing).slice(KEEP_BEFORE_REPLACING),
    ];
    for (const { id } of finished) await table.delete(id);
  }
}
