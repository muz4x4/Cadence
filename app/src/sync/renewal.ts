import type { PlanStore } from '../state/planStore';
import { signIn } from './services';

/**
 * Renews the sign-in to Google, which lasts an hour. That means leaving the page and coming straight
 * back, so it is only done when it won't interrupt her or lose anything.
 */

/** How long she must have stopped for while the app is open. */
const PAUSE_MS = 60_000;

export function createRenewal(store: PlanStore) {
  let lastTouchedAt = 0;
  for (const event of ['pointerdown', 'keydown', 'wheel', 'touchmove']) {
    window.addEventListener(event, () => (lastTouchedAt = performance.now()), { passive: true });
  }

  // What couldn't be saved here exists only on this page.
  const mayLeave = () => !store.getSaveFailed() && !isBusy();

  /** Renews it if it has run out, unless she starts doing something first. */
  const renew = () => {
    const startedAt = performance.now();
    if (mayLeave()) signIn.renewQuietly(() => mayLeave() && lastTouchedAt < startedAt);
  };
  const renewIfPaused = () => {
    if (performance.now() - lastTouchedAt > PAUSE_MS) renew();
  };
  return { renew, renewIfPaused };
}

const BUSY = 'dialog[open], input:not([type="checkbox"]):focus, textarea:focus';

/** Whether leaving the page now would interrupt her. */
const isBusy = (): boolean => document.hidden || document.querySelector(BUSY) !== null;
