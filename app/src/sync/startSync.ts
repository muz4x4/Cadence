import { correctClock } from '../domain/clock';
import type { PlanStore } from '../state/planStore';
import type { PlanSync } from './planSync';
import { type Backups, signIn } from './services';
import { fetchTrueTime } from './trueTime';

/** Decides when to sync, back up and renew the sign-in, from the clock and what the browser reports. */

const CHECK_EVERY_MS = 2_000;
const HOUSEKEEPING_EVERY_MS = 60_000;
/** Renewing the sign-in loads the page again, so it waits until she has paused. */
const PAUSE_MS = 60_000;

export function startSync(store: PlanStore, sync: PlanSync, backups: Backups): void {
  const backUpOnDevice = () =>
    backups.onDevice?.takeIfDue(store.getPlan()).catch((error: unknown) => console.warn(error));

  const check = async (syncing: Promise<void>) => {
    await syncing;
    if (sync.getStatus().state !== 'synced') return;
    // The plan itself is safely synced, so a backup that fails can wait for the next one.
    await backups.inDrive.takeIfDue(store.getPlan()).catch((error: unknown) => console.warn(error));
  };

  let lastTouchedAt = 0;
  for (const event of ['pointerdown', 'keydown', 'wheel', 'touchmove']) {
    window.addEventListener(event, () => (lastTouchedAt = performance.now()), { passive: true });
  }
  // What couldn't be saved here exists only on this page.
  const mayLeave = () => !store.getSaveFailed() && !isBusy();
  /** Renews the sign-in, unless she starts doing something first. */
  const renew = () => {
    const startedAt = performance.now();
    if (mayLeave()) signIn.renewQuietly(() => mayLeave() && lastTouchedAt < startedAt);
  };

  // Offline, the device's own clock has to do.
  const checkClock = () => fetchTrueTime().then(correctClock, () => {});

  store.subscribe(sync.noteChange);
  window.addEventListener('online', () => check(sync.sync()));
  const onShownOrHidden = () => {
    // On the way out as well, so that what she has just done isn't left waiting on this device.
    check(sync.sync());
    backUpOnDevice();
    if (document.hidden) return;
    checkClock();
    renew();
  };
  document.addEventListener('visibilitychange', onShownOrHidden);
  setInterval(() => {
    if (!document.hidden) check(sync.check());
  }, CHECK_EVERY_MS);
  setInterval(() => {
    backUpOnDevice();
    if (performance.now() - lastTouchedAt > PAUSE_MS) renew();
  }, HOUSEKEEPING_EVERY_MS);

  // First, so that there is a copy of this device's plan as it was, and its clock is right.
  Promise.all([backUpOnDevice(), checkClock()]).then(() => check(sync.sync()));
  renew();
  // Asks the browser not to clear the plan when it runs short of space.
  navigator.storage?.persist?.();
}

const BUSY = 'dialog[open], input:not([type="checkbox"]):focus, textarea:focus';

/** Whether leaving the page now would interrupt her. */
const isBusy = (): boolean => document.hidden || document.querySelector(BUSY) !== null;
