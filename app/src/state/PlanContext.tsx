import { createContext, type ReactNode, useContext, useSyncExternalStore } from 'react';
import type { Plan } from '../domain/types';
import type { PlanStore } from './planStore';

const PlanContext = createContext<PlanStore | null>(null);

export function PlanProvider({ store, children }: { store: PlanStore; children: ReactNode }) {
  return <PlanContext value={store}>{children}</PlanContext>;
}

function useStore(): PlanStore {
  const store = useContext(PlanContext);
  if (!store) throw new Error('PlanProvider is missing');
  return store;
}

export function usePlan(): Plan {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getPlan);
}

/** Runs an action on the plan, for example `run((plan) => deleteItem(plan, id))`. */
export const useRun = () => useStore().run;

/** False while looking at someone else's plan. */
export const useCanEdit = (): boolean => useStore().canEdit;

export function useSaveFailed(): boolean {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getSaveFailed);
}

/** Undo and redo, and whether there is anything for them to do. */
export function useHistory() {
  const { subscribe, getCanUndo, getCanRedo, undo, redo } = useStore();
  const canUndo = useSyncExternalStore(subscribe, getCanUndo);
  const canRedo = useSyncExternalStore(subscribe, getCanRedo);
  return { canUndo, canRedo, undo, redo };
}
