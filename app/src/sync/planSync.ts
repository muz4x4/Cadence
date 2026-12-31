import { timeNow } from '../domain/clock';
import { mergePlans } from '../domain/merging';
import type { Plan } from '../domain/types';
import { DriveError, type DriveFile } from '../google/drive';
import type { PlanStore } from '../state/planStore';
import { type PlanFile, UnreadableFileError } from './driveFiles';

export type SyncState =
  'not connected' | 'sign in' | 'offline' | 'waiting' | 'syncing' | 'synced' | 'problem';

export interface SyncStatus {
  readonly state: SyncState;
  /** When this device last knew that it matched Drive. */
  readonly syncedAt: number | null;
  /** What to tell her, if something is wrong that signing in won't fix. */
  readonly problem: string | null;
}

/** What the sync needs to know about the Google account. */
export interface Account {
  readonly isConnected: () => boolean;
  readonly getToken: () => string | null;
  readonly isOnline: () => boolean;
  /** Whether Google answers. An iPhone or iPad can wrongly say that it is offline, so this settles it. */
  readonly canReach: () => Promise<boolean>;
  /** Throws WrongAccountError if she has signed in to a different account from last time. */
  confirm(): Promise<void>;
}

/** Remembers, after the app is closed, when the plan here last matched Drive. */
export interface SyncMemory {
  load(): number | null;
  save(at: number): void;
}

export class WrongAccountError extends Error {}

/** How long to leave it after something goes wrong, unless she asks sooner. */
const RETRY_AFTER_MS = 20_000;
/** The time on the button needs no more than this. */
const TIME_STEP_MS = 30_000;
/** Asking Google whether it answers uses data, and the app checks every few seconds. */
const ASK_AGAIN_AFTER_MS = 60_000;

/**
 * Keeps the plan on this device and the file in Drive the same. It never decides which copy wins:
 * each record's newer version does. So nothing is lost if a sync stops halfway, or if two devices
 * write at once: whichever writes last puts back what it wrote over.
 */
export class PlanSync {
  private readonly listeners = new Set<() => void>();
  private status: SyncStatus = { state: 'not connected', syncedAt: null, problem: null };
  private running: Promise<void> | null = null;
  private isAccountConfirmed = false;
  /** What to tell her if she signed in to a different account. It stands until she signs in again. */
  private wrongAccount: string | null = null;
  private fileId: string | null = null;
  /** What the file held when it was last read or written, and its details then. */
  private remote: { readonly plan: Plan; readonly file: DriveFile } | null = null;
  private retryAt = 0;
  /** Whether Google answered when last asked, and when to ask again. */
  private reach = { isThere: false, askAgainAt: 0 };

  constructor(
    private readonly store: Pick<PlanStore, 'getPlan' | 'join'>,
    private readonly file: PlanFile,
    private readonly account: Account,
    private readonly memory: SyncMemory,
  ) {
    if (account.isConnected()) this.status = { ...this.status, state: 'waiting' };
  }

  readonly getStatus = (): SyncStatus => this.status;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Something has changed here, so what's in Drive is now behind. */
  readonly noteChange = (): void => {
    if (this.status.state === 'synced' && !this.isUploaded()) this.show('waiting');
  };

  /** Checks for changes both ways, as often as wanted. Waits a while after a failure. */
  readonly check = (): Promise<void> => (Date.now() < this.retryAt ? Promise.resolve() : this.sync());

  /** Syncs straight away. One already under way is waited for instead. */
  readonly sync = (): Promise<void> => {
    this.running ??= this.syncOnce()
      .catch((error: unknown) => this.handle(error))
      .finally(() => {
        this.running = null;
      });
    return this.running;
  };

  /** Syncs because she asked, and shows that it is happening even if there turns out to be nothing new. */
  readonly syncNow = (): Promise<void> => {
    this.reach.askAgainAt = 0;
    if (this.account.getToken()) this.show('syncing');
    return this.sync();
  };

  private async canReach(): Promise<boolean> {
    if (Date.now() >= this.reach.askAgainAt) {
      const isThere = await this.account.canReach();
      this.reach = { isThere, askAgainAt: Date.now() + ASK_AGAIN_AFTER_MS };
    }
    return this.reach.isThere;
  }

  private async syncOnce(): Promise<void> {
    if (!this.account.isConnected()) {
      this.show('not connected');
      return;
    }
    // Signing in again can wait until she is back online.
    if (!this.account.getToken()) {
      if (this.wrongAccount) this.show('problem', this.wrongAccount);
      else if (this.account.isOnline() || (await this.canReach())) this.show('sign in');
      else this.show('offline');
      return;
    }
    if (!this.isAccountConfirmed) {
      await this.account.confirm();
      this.isAccountConfirmed = true;
    }
    await this.download();
    await this.upload();
    this.retryAt = 0;
    if (this.isUploaded()) this.showSynced();
    else this.show('waiting');
  }

  private async download(): Promise<void> {
    const file = this.fileId
      ? await this.file.check(this.fileId)
      : await this.file.open(this.store.getPlan());
    this.fileId = file.id;
    if (this.remote && fingerprintOf(this.remote.file) === fingerprintOf(file)) return;
    this.show('syncing');
    const plan = await this.file.read(file.id);
    this.store.join(plan, this.memory.load());
    this.remote = { plan, file };
  }

  private async upload(): Promise<void> {
    if (!this.fileId || !this.file.write || this.isUploaded()) return;
    this.show('syncing');
    const plan = this.store.getPlan();
    const seen = this.remote?.file;
    const file = await this.file.write(this.fileId, plan);
    this.remote = { plan, file };
    if (seen) await this.recover(seen, file);
  }

  /**
   * Another device may have saved in the moment between looking at the file and writing it. Its changes
   * are joined in here, and go back with the next upload, so they don't wait until it is next opened.
   */
  private async recover(seen: DriveFile, written: DriveFile): Promise<void> {
    try {
      const plans = (await this.file.readOverwritten?.(seen, written)) ?? [];
      for (const plan of plans) this.store.join(plan, this.memory.load());
    } catch (error) {
      // The upload itself worked, and the other device still has its changes to put back.
      console.warn(error);
    }
  }

  /** Whether Drive has everything that is here. */
  private isUploaded(): boolean {
    if (!this.file.write) return true;
    return this.remote !== null && mergePlans(this.remote.plan, this.store.getPlan()) === this.remote.plan;
  }

  private handle(error: unknown): void {
    this.retryAt = Date.now() + RETRY_AFTER_MS;
    if (error instanceof WrongAccountError) this.wrongAccount = error.message;
    const isMissing = error instanceof DriveError && error.problem === 'missing';
    if (isMissing && this.file.write) {
      // Deleted in Drive, perhaps. The next try looks for it again, or makes a new one.
      this.fileId = null;
      this.remote = null;
      this.show('waiting');
      return;
    }
    if (error instanceof DriveError && error.problem === 'signed out') this.show('sign in');
    else if (error instanceof DriveError && error.problem === 'offline') this.show('offline');
    else this.show('problem', describe(error));
  }

  private showSynced(): void {
    const { state, syncedAt } = this.status;
    if (state === 'synced' && syncedAt !== null && Date.now() - syncedAt < TIME_STEP_MS) return;
    this.memory.save(timeNow());
    this.publish({ state: 'synced', syncedAt: Date.now(), problem: null });
  }

  private show(state: SyncState, problem: string | null = null): void {
    if (this.status.state === state && this.status.problem === problem) return;
    this.publish({ ...this.status, state, problem });
  }

  private publish(status: SyncStatus): void {
    this.status = status;
    for (const listener of this.listeners) listener();
  }
}

function describe(error: unknown): string {
  if (error instanceof WrongAccountError) return error.message;
  if (error instanceof UnreadableFileError) {
    return 'The plan in Google Drive couldn’t be read, so nothing is being synced or changed. Close Cadence and open it again to get the latest version. If this stays, your plan is still safe on this device, so don’t clear any browser data.';
  }
  if (error instanceof DriveError) {
    return error.problem === 'missing'
      ? 'The shared plan can’t be found. Its owner may have stopped sharing it.'
      : `Google Drive said: ${error.message}`;
  }
  console.error(error);
  return 'Something went wrong while syncing. Your plan is safe on this device. Close Cadence and open it again.';
}

/** Tells whether the contents have changed. The time stands in if Drive leaves the fingerprint out. */
const fingerprintOf = ({ md5Checksum, modifiedTime }: DriveFile): string => md5Checksum ?? modifiedTime;
