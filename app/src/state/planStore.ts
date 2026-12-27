import { redoStep, type Step, stepBetween, undoStep } from '../domain/history';
import { mergePlans } from '../domain/records';
import type { Plan } from '../domain/types';

/** A change to the plan: one of the domain actions with its details filled in. */
export type PlanChange = (plan: Plan) => Plan;

const MAX_STEPS = 50;

/**
 * Holds the current plan, saves every change, and remembers the last ones so they can be undone. It
 * knows nothing about React or where the plan is kept, so sync can be added around it.
 */
export class PlanStore {
  private readonly listeners = new Set<() => void>();
  private saveFailed = false;
  private undoable: readonly Step[] = [];
  private redoable: readonly Step[] = [];

  constructor(
    private plan: Plan,
    private readonly save: (plan: Plan) => void,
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
    const next = change(before);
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

  /** Takes in the plan that another tab has saved. */
  readonly receive = (saved: Plan): void => {
    // Changes that couldn't be saved here exist nowhere else, so they are joined in, not replaced.
    if (this.saveFailed) this.keep(mergePlans(saved, this.plan));
    else this.show(saved);
  };

  private keep(plan: Plan): void {
    try {
      this.save(plan);
      this.saveFailed = false;
    } catch {
      this.saveFailed = true;
    }
    this.show(plan);
  }

  private show(plan: Plan): void {
    this.plan = plan;
    for (const listener of this.listeners) listener();
  }
}
