/** Boxes that save when she leaves them do so now. iPhones don't always leave a box on a tap elsewhere. */
export function leaveBox() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}
