import { mergePlans } from '../domain/records';
import type { Plan } from '../domain/types';

/** A change to the plan: one of the domain actions with its details filled in. */
export type PlanChange = (plan: Plan) => Plan;

/**
 * Holds the current plan and saves every change. It knows nothing about React or where the plan is
 * kept, so sync and undo can be added around it.
 */
export class PlanStore {
  private readonly listeners = new Set<() => void>();
  private saveFailed = false;

  constructor(
    private plan: Plan,
    private readonly save: (plan: Plan) => void,
  ) {}

  readonly getPlan = (): Plan => this.plan;
  readonly getSaveFailed = (): boolean => this.saveFailed;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Makes a change and returns the plan that results. */
  readonly run = (change: PlanChange): Plan => {
    const next = change(this.plan);
    if (next === this.plan) return next;
    try {
      this.save(next);
      this.saveFailed = false;
    } catch {
      this.saveFailed = true;
    }
    this.show(next);
    return next;
  };

  /** Takes in the plan that another tab has saved. */
  readonly receive = (saved: Plan): void => {
    // Changes that couldn't be saved here exist nowhere else, so they are joined in, not replaced.
    if (this.saveFailed) this.run((unsaved) => mergePlans(saved, unsaved));
    else this.show(saved);
  };

  private show(plan: Plan): void {
    this.plan = plan;
    for (const listener of this.listeners) listener();
  }
}
