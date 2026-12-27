import { defineConfig } from '@playwright/test';

const PORT = 4179;

// WebKit is the closest thing to Safari on the owner's iPad and iPhone. Where it isn't installed, set
// TOUCH_BROWSER=chromium to check those screen sizes in Chromium instead.
const touchBrowser = process.env.TOUCH_BROWSER === 'chromium' ? 'chromium' : 'webkit';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  timeout: 15_000,
  use: {
    actionTimeout: 5_000,
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'en-AU',
    timezoneId: 'Australia/Brisbane',
    // So that the pretend Google sees every request. One test turns it back on.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'laptop', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    {
      name: 'ipad',
      grepInvert: /@mouse|@laptop/,
      use: { browserName: touchBrowser, viewport: { width: 1180, height: 820 }, hasTouch: true },
    },
    {
      name: 'iphone',
      grepInvert: /@mouse|@laptop/,
      use: {
        browserName: touchBrowser,
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
  // Tests the built app, so run `npm run build` first.
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
