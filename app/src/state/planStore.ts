import { redoStep, type Step, stepBetween, undoStep } from '../domain/history';
import { freeOrphans } from '../domain/itemActions';
import { mergePlans, withoutCleared, withoutOldDeletes, withoutUntouched } from '../domain/records';
import type { Plan } from '../domain/types';

/** A change to the plan: one of the domain actions with its details filled in. */
export type PlanChange = (plan: Plan) => Plan;

const MAX_STEPS = 50;

/**
 * Holds the current plan, saves every change, and remembers the last ones so they can be undone. It
 * knows nothing about React or where the plan is kept, so syncing is built around it.
 */
export class PlanStore {
  private readonly listeners = new Set<() => void>();
  private saveFailed = false;
  private undoable: readonly Step[] = [];
  private redoable: readonly Step[] = [];

  constructor(
    private plan: Plan,
    private readonly save: (plan: Plan) => Promise<void>,
    /** False for someone else's plan. Nothing done here can then change it. */
    readonly canEdit = true,
  ) {}

  readonly getPlan = (): Plan => this.plan;
  readonly getSaveFailed = (): boolean => this.saveFailed;
  readonly getCanUndo = (): boolean => this.undoable.length > 0;
  readonly getCanRedo = (): boolean => this.redoable.length > 0;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Makes a change and returns the plan that results. */
  readonly run = (change: PlanChange): Plan => {
    const before = this.plan;
    const next = this.canEdit ? change(before) : before;
    if (next === before) return next;
    this.undoable = [...this.undoable, stepBetween(before, next)].slice(-MAX_STEPS);
    this.redoable = [];
    this.keep(next);
    return next;
  };

  readonly undo = (): void => {
    const step = this.undoable.at(-1);
    if (!step) return;
    this.undoable = this.undoable.slice(0, -1);
    this.redoable = [...this.redoable, step];
    this.keep(undoStep(this.plan, step));
  };

  readonly redo = (): void => {
    const step = this.redoable.at(-1);
    if (!step) return;
    this.redoable = this.redoable.slice(0, -1);
    this.undoable = [...this.undoable, step];
    this.keep(redoStep(this.plan, step));
  };

  /** Takes in the plan that another tab has saved. Someone else's plan comes only from Drive. */
  readonly receive = (saved: Plan): void => {
    if (!this.canEdit) return;
    // Anything here that the other tab hadn't seen, or that couldn't be saved, is joined in.
    const joined = mergePlans(saved, this.plan);
    if (joined === saved) this.show(saved);
    else this.keep(joined);
  };

  /**
   * Joins in a plan that came from another device. Someone else's plan is simply shown as it is.
   * `lastSyncedAt` is when the plan here last matched the other, if it ever has.
   */
  readonly join = (remote: Plan, lastSyncedAt: number | null): void => {
    if (!this.canEdit) {
      this.keep(remote);
      return;
    }
    const changed = withoutUntouched(this.plan);
    const mine = lastSyncedAt === null ? changed : withoutCleared(changed, remote, lastSyncedAt);
    this.keep(freeOrphans(withoutOldDeletes(mergePlans(remote, mine), remote)));
  };

  /** Shows a plan at once, then says so if it turns out that it couldn't be saved. */
  private async keep(plan: Plan): Promise<void> {
    this.show(plan);
    let failed = false;
    try {
      await this.save(plan);
    } catch (error) {
      console.warn(error);
      failed = true;
    }
    if (failed === this.saveFailed) return;
    this.saveFailed = failed;
    this.tellListeners();
  }

  private show(plan: Plan): void {
    this.plan = plan;
    this.tellListeners();
  }

  private tellListeners(): void {
    for (const listener of this.listeners) listener();
  }
}
