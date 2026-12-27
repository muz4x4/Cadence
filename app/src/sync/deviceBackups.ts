import { agedOut } from '../domain/backups';
import type { OwnPlanKind, Plan } from '../domain/types';
import { readPlan } from '../storage/planStorage';

/** Backups kept in this browser, taken by themselves as she works. */

export interface DeviceBackup {
  readonly id: string;
  readonly kind: OwnPlanKind;
  readonly takenAt: number;
  /** Set on one taken just before the whole plan was replaced. */
  readonly isBeforeReplacing: boolean;
  readonly plan: Plan;
}

const DATABASE = 'cadence.grid.backups';
const TABLE = 'backups';
const EVERY_MS = 5 * 60_000;
const KEEP_BEFORE_REPLACING = 5;

export class DeviceBackups {
  private latest: DeviceBackup | undefined;

  constructor(private readonly kind: OwnPlanKind) {}

  /** Newest first. */
  async list(): Promise<DeviceBackup[]> {
    const all = await inTable<DeviceBackup[]>('readonly', (table) => table.getAll());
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
    await inTable('readwrite', (table) => table.put(backup));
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
    for (const { id } of finished) await inTable('readwrite', (table) => table.delete(id));
  }
}

let opening: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE, { keyPath: 'id' });
    request.onsuccess = () => {
      // Phones can close it while the app is in the background.
      request.result.onclose = () => {
        opening = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

/** Runs one request, and waits until what it wrote is safely stored. */
async function inTable<T>(mode: IDBTransactionMode, ask: (table: IDBObjectStore) => IDBRequest): Promise<T> {
  const transaction = await startTransaction(mode);
  return new Promise((resolve, reject) => {
    const request = ask(transaction.objectStore(TABLE));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function startTransaction(mode: IDBTransactionMode): Promise<IDBTransaction> {
  try {
    return (await openDatabase()).transaction(TABLE, mode);
  } catch {
    // It may have been closed without saying so. Opening it afresh is worth one more try.
    opening = null;
    return (await openDatabase()).transaction(TABLE, mode);
  }
}
