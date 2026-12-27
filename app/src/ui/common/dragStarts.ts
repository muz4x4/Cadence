/** How a drag starts, so that every list and card feels the same to pick up. */
export const MOUSE_DRAG = { activationConstraint: { distance: 5 } };

/** A short hold, so that a swipe still scrolls. */
export const TOUCH_DRAG = { activationConstraint: { delay: 220, tolerance: 8 } };
