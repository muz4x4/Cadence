import { agedOut, tooManyByHand } from '../domain/backups';
import type { OwnPlanKind, Plan } from '../domain/types';
import { readPlan } from '../storage/planFormat';
import { Table } from '../storage/table';

/** Backups kept in this browser. Most are taken by themselves as she works. */

export interface DeviceBackup {
  readonly id: string;
  readonly kind: OwnPlanKind;
  readonly takenAt: number;
  /** Set on one taken just before the whole plan was replaced. */
  readonly isBeforeReplacing: boolean;
  /** Whether she took it herself. Missing on ones from before version 0.7.0. */
  readonly isByHand?: boolean;
  readonly plan: Plan;
}

const EVERY_MS = 5 * 60_000;
const KEEP_BEFORE_REPLACING = 5;

const table = new Table<DeviceBackup>('cadence.grid.backups', 'backups', 'id');

export class DeviceBackups {
  /** Never one she took herself, so that those don't hold up the rest. */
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
    const newest = (await this.list()).find(({ isByHand }) => !isByHand);
    if (newest && JSON.stringify(newest.plan) === JSON.stringify(plan)) this.latest = { ...newest, plan };
    else await this.take(plan);
  }

  /** Takes one now, before the whole plan is replaced. */
  readonly takeBeforeReplacing = (plan: Plan): Promise<void> => this.take(plan, true);

  /** Takes one because she asked for it. */
  async takeByHand(plan: Plan): Promise<void> {
    await this.store(plan, { isBeforeReplacing: false, isByHand: true });
    // Hers is safely stored by now, so this must not make it look as if it failed.
    await this.clearOut().catch((error: unknown) => console.warn(error));
  }

  /** The plan in a backup, or null if it is damaged. */
  readonly read = ({ plan }: DeviceBackup): Plan | null => readPlan(plan);

  private async take(plan: Plan, isBeforeReplacing = false): Promise<void> {
    this.latest = await this.store(plan, { isBeforeReplacing, isByHand: false });
    await this.clearOut();
  }

  private async store(
    plan: Plan,
    reason: Pick<DeviceBackup, 'isBeforeReplacing' | 'isByHand'>,
  ): Promise<DeviceBackup> {
    const id = `${this.kind} ${crypto.randomUUID()}`;
    const backup = { id, kind: this.kind, takenAt: Date.now(), ...reason, plan };
    await table.put(backup);
    return backup;
  }

  private async clearOut(): Promise<void> {
    const backups = await this.list();
    const automatic = backups.filter((backup) => !backup.isBeforeReplacing && !backup.isByHand);
    const finished = [
      ...agedOut(automatic, Date.now()),
      ...backups.filter((backup) => backup.isBeforeReplacing).slice(KEEP_BEFORE_REPLACING),
      ...tooManyByHand(backups.filter((backup) => backup.isByHand)),
    ];
    for (const { id } of finished) await table.delete(id);
  }
}
