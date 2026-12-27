import { correctClock } from '../domain/clock';
import type { PlanStore } from '../state/planStore';
import type { PlanSync } from './planSync';
import { createRenewal } from './renewal';
import type { Backups } from './services';
import { fetchTrueTime } from './trueTime';

/** Decides when to sync, back up and renew the sign-in, from the clock and what the browser reports. */

const CHECK_EVERY_MS = 2_000;
const HOUSEKEEPING_EVERY_MS = 60_000;

export function startSync(store: PlanStore, sync: PlanSync, backups: Backups): void {
  const backUpOnDevice = () =>
    backups.onDevice?.takeIfDue(store.getPlan()).catch((error: unknown) => console.warn(error));

  const check = async (syncing: Promise<void>) => {
    await syncing;
    if (sync.getStatus().state !== 'synced') return;
    // The plan itself is safely synced, so a backup that fails can wait for the next one.
    await backups.inDrive.takeIfDue(store.getPlan()).catch((error: unknown) => console.warn(error));
  };

  const renewal = createRenewal(store);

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
    renewal.renew();
  };
  document.addEventListener('visibilitychange', onShownOrHidden);
  setInterval(() => {
    if (!document.hidden) check(sync.check());
  }, CHECK_EVERY_MS);
  setInterval(() => {
    backUpOnDevice();
    renewal.renewIfPaused();
  }, HOUSEKEEPING_EVERY_MS);

  // First, so that there is a copy of this device's plan as it was, and its clock is right.
  Promise.all([backUpOnDevice(), checkClock()]).then(() => check(sync.sync()));
  renewal.renew();
  // Asks the browser not to clear the plan when it runs short of space.
  navigator.storage?.persist?.();
}
