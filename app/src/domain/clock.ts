/**
 * The time that changes are stamped with. The newer of two changes wins, so a device whose own clock is
 * badly wrong would win or lose every time. It is put right here once the true time is known.
 */

/** Devices that set their own clock are well within this. Theirs is left alone. */
const TOLERANCE_MS = 60_000;

let correction = 0;

export const timeNow = (): number => Date.now() + correction;

export function correctClock(trueTime: number): void {
  const error = trueTime - Date.now();
  correction = Math.abs(error) > TOLERANCE_MS ? error : 0;
}
