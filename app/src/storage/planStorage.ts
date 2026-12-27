import { mergePlans } from '../domain/merging';
import type { Plan, PlanKind } from '../domain/types';
import { parsePlan, readPlan } from './planFormat';
import { Table } from './table';

/** Keeps the plans on this device. */

interface SavedPlan {
  readonly name: string;
  /** Checked whenever it is read. */
  readonly plan: unknown;
}

const plans = new Table<SavedPlan>('cadence.grid.plans', 'plans', 'name');

/**
 * Where a plan waits, as text, until it is next opened. It gets there if the page closes before it is
 * stored, since only this simpler storage is instant. Versions before 0.6.0 always kept it there.
 */
const WAITING_KEYS: Record<PlanKind, string> = {
  demo: 'cadence.grid.plan',
  real: 'cadence.grid.plan.real',
  shared: 'cadence.grid.plan.shared',
};

export type LoadResult =
  | { readonly status: 'empty' }
  | { readonly status: 'loaded'; readonly plan: Plan }
  | { readonly status: 'unreadable' };

/** Throws if the browser won't open its storage. That says nothing about whether there is a plan. */
export async function loadPlan(kind: PlanKind): Promise<LoadResult> {
  const saved = await plans.get(kind);
  const plan = saved ? readPlan(saved.plan) : null;
  if (saved && !plan) return { status: 'unreadable' };

  const text = localStorage.getItem(WAITING_KEYS[kind]);
  if (text === null) return plan ? { status: 'loaded', plan } : { status: 'empty' };
  const waiting = parsePlan(text);
  if (!waiting) return { status: 'unreadable' };
  const joined = plan ? joinWaiting(kind, plan, waiting) : waiting;
  try {
    await savePlan(kind, joined);
  } catch (error) {
    // The device may be full. The plan is still safe where it was, and she can go on.
    console.warn(error);
    return { status: 'loaded', plan: joined };
  }
  // Another tab may have closed in the meantime, and left something newer.
  if (localStorage.getItem(WAITING_KEYS[kind]) === text) localStorage.removeItem(WAITING_KEYS[kind]);
  return { status: 'loaded', plan: joined };
}

/** Two copies of someone else's plan may not even be of the same one, so those are never joined. */
const joinWaiting = (kind: PlanKind, plan: Plan, waiting: Plan): Plan =>
  kind === 'shared' ? plan : mergePlans(plan, waiting);

let lastSave: Promise<void> = Promise.resolve();
const unsaved = new Map<PlanKind, Plan>();

/** Done once the plan is safely stored. Saves finish in the order they were asked for. */
export function savePlan(kind: PlanKind, plan: Plan): Promise<void> {
  unsaved.set(kind, plan);
  const save = async () => {
    await plans.put({ name: kind, plan });
    if (unsaved.get(kind) === plan) unsaved.delete(kind);
    openChannel().postMessage(kind);
  };
  lastSave = lastSave.then(save, save);
  return lastSave;
}

/** For when the page is closing. Whatever isn't stored yet is left where `loadPlan` will find it. */
export function keepUnsaved(): void {
  for (const [kind, plan] of unsaved) {
    // Another tab may have left something too.
    const waiting = parsePlan(localStorage.getItem(WAITING_KEYS[kind]) ?? '');
    const joined = waiting ? joinWaiting(kind, plan, waiting) : plan;
    try {
      localStorage.setItem(WAITING_KEYS[kind], JSON.stringify(joined));
    } catch (error) {
      console.warn(error);
    }
  }
}

/** Puts a good plan in place of one that couldn't be read, keeping that one to one side. */
export async function replaceUnreadablePlan(kind: PlanKind, plan: Plan): Promise<void> {
  const saved = await plans.get(kind);
  const waiting = localStorage.getItem(WAITING_KEYS[kind]);
  await plans.put({ name: `${kind}, unreadable`, plan: { saved: saved?.plan, waiting } });
  await savePlan(kind, plan);
  localStorage.removeItem(WAITING_KEYS[kind]);
}

let channel: BroadcastChannel | null = null;

/** Tells this app's other tabs which plan has been saved. */
function openChannel(): BroadcastChannel {
  channel ??= new BroadcastChannel('cadence.grid.plans');
  return channel;
}

/** Calls back when another tab of this app has saved the plan. */
export function onPlanSavedElsewhere(kind: PlanKind, callback: () => void): void {
  openChannel().addEventListener('message', ({ data }) => {
    if (data === kind) callback();
  });
}
