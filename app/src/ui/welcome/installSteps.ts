/**
 * How to keep the app handy, for the device and browser it is open in. Empty once it is opened from its own
 * icon. An iPad says it is a Mac, but only an iPad has a touch screen.
 */
export function installSteps(ua: string, touchPoints: number, hasOwnIcon: boolean): string[] {
  const isMac = ua.includes('Mac');
  const open = 'Open it from the new icon and carry on there';
  if (hasOwnIcon) return [];
  if (/iPhone|iPad/.test(ua) || (isMac && touchPoints > 1)) {
    return [
      'Tap Share. It may be behind the three dots',
      'Tap Add to Home Screen. If it isn’t there, open this page in Safari first',
      open,
    ];
  }
  if (ua.includes('SamsungBrowser')) return ['Tap the ☰ menu', 'Tap Add page to, then Home screen', open];
  if (ua.includes('Android')) return ['Tap the ⋮ menu', 'Tap Add to Home screen', open];
  if (isMac && !/Chrome|Firefox/.test(ua)) return ['Choose File, then Add to Dock', open];
  if (ua.includes('Chrome')) return ['Open the browser’s menu and install the app, or bookmark this page'];
  return [`Bookmark this page: press ${isMac ? '⌘' : 'Ctrl'} D`];
}

/** The steps for this device. */
export const installStepsHere = (): string[] =>
  installSteps(
    navigator.userAgent,
    navigator.maxTouchPoints,
    window.matchMedia('(display-mode: standalone)').matches ||
      ('standalone' in navigator && navigator.standalone === true),
  );
