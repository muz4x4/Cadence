import { expect, test } from '@playwright/test';
import { openSettings, openWith } from './cadence';

test('keeps help in Settings, closed until it is wanted', async ({ page }) => {
  await openWith(page);
  await openSettings(page);
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const help = page.getByRole('dialog', { name: 'Help' });
  await expect(help.getByRole('listitem')).toHaveCount(0);

  await expect(help.getByRole('link', { name: 'Terms of use' })).toBeVisible();
  const licences = help.getByRole('link', { name: 'Licences of the software' });
  expect(
    await licences.evaluate(async (link: HTMLAnchorElement) => (await fetch(link.href)).text()),
  ).toContain('## react ');

  await help.getByRole('button', { name: 'Share your plan with Muz' }).click();
  await expect(help.getByText('Cadence – Real plan.json')).toBeVisible();
  await help.getByRole('button', { name: 'All settings' }).click();
  await expect(page.getByRole('button', { name: 'Plan, Google Drive and backups' })).toBeVisible();
});
