import { expect, test } from '@playwright/test';
import { openPanel, openWith } from './cadence';

const siteHas = (version: string) => ({ json: { version } });

test('finds a new version by itself, and loads it only when asked', async ({ page }) => {
  await page.route('**/version.json', (route) => route.fulfill(siteHas('99.0.0')));
  await openWith(page);
  await openPanel(page, 'Menu');
  const update = page.getByRole('button', { name: 'Update to v99.0.0' });
  await expect(update).toBeVisible();
  const reloaded = page.waitForEvent('load');
  await update.click();
  await reloaded;
});

test('checks for a new version when asked', async ({ page }) => {
  await openWith(page);
  await openPanel(page, 'Menu');
  const button = page.getByRole('button', { name: /^v\d/ });
  await expect(button).toHaveText(/Check for update$/);
  await button.click();
  await expect(button).toHaveText(/Up to date ✓$/);

  await page.route('**/version.json', (route) => route.abort());
  await button.click();
  await expect(button).toHaveText(/Can’t check offline$/);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
