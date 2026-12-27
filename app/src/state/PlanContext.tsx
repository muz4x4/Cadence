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

export function useSaveFailed(): boolean {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getSaveFailed);
}
