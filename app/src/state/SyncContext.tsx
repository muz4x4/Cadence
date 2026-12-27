import { createContext, type ReactNode, useContext, useSyncExternalStore } from 'react';
import type { PlanKind } from '../domain/types';
import type { PlanSync, SyncStatus } from '../sync/planSync';
import type { Backups } from '../sync/services';

interface SyncServices {
  readonly kind: PlanKind;
  readonly sync: PlanSync;
  readonly backups: Backups | null;
}

const SyncContext = createContext<SyncServices | null>(null);

export function SyncProvider({ services, children }: { services: SyncServices; children: ReactNode }) {
  return <SyncContext value={services}>{children}</SyncContext>;
}

/** Which plan is open, and what syncs and backs it up. */
export function useSyncServices(): SyncServices {
  const services = useContext(SyncContext);
  if (!services) throw new Error('SyncProvider is missing');
  return services;
}

export function useSyncStatus(): SyncStatus {
  const { sync } = useSyncServices();
  return useSyncExternalStore(sync.subscribe, sync.getStatus);
}
