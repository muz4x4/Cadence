import { expect, test } from '@playwright/test';
import { openSettings, openWith, openWithSaved } from './cadence';

test('help has a menu, and a way back to it from every topic', async ({ page }) => {
  await openWith(page);
  await openSettings(page);
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const help = page.getByRole('dialog', { name: 'Help' });
  const menu = help.getByRole('navigation', { name: 'Help menu' });
  const terms = help.getByRole('link', { name: 'Terms' });

  await menu.getByRole('button', { name: 'Licences and terms' }).click();
  await expect(terms).toBeInViewport();
  await expect(help.getByText('© 2026 Muz. Free to use at your own risk.')).toBeInViewport();
  await expect(menu).not.toBeInViewport();
  await help.getByRole('button', { name: 'Licences of the software' }).click();
  await expect(help.getByText('## react ')).toBeVisible();

  await help.getByRole('button', { name: '☰ Menu' }).click();
  await expect(menu).toBeInViewport();
  await expect(terms).not.toBeInViewport();
  await menu.getByRole('button', { name: 'Share your plan with someone' }).click();
  await expect(help.getByText('Cadence – Real plan.json')).toBeInViewport();
  await help.getByRole('button', { name: '↑ Top' }).click();
  await help.getByRole('button', { name: 'All settings' }).click();
  await expect(page.getByRole('button', { name: 'Plan, Google Drive and backups' })).toBeVisible();
});

test('shows the copyright the first time only', async ({ page }) => {
  const line = page.getByText('© 2026 Muz. Free to use at your own risk.');
  await openWith(page);
  await expect(line).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Today' })).toBeVisible();
  await expect(line).toHaveCount(0);
});

test('welcomes someone new once, and starts their own plan or the demo', async ({ page }) => {
  await openWithSaved(page, {});
  const welcome = page.getByRole('dialog', { name: 'Welcome to Cadence' });
  await expect(welcome.getByText('Your plan stays on this device.')).toBeVisible();
  await expect(welcome.getByRole('listitem').first()).toBeVisible();
  await welcome.getByRole('button', { name: 'Start my own plan' }).click();
  await expect(page.getByRole('button', { name: 'Today' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Which plan this is' })).toHaveCount(0);
  await expect(welcome).toHaveCount(0);
});

test('someone new can look at the demo first', async ({ page }) => {
  await openWithSaved(page, {});
  await page.getByRole('button', { name: 'See the demo first' }).click();
  await expect(page.getByRole('complementary', { name: 'Which plan this is' })).toContainText('Demo plan');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Today' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
