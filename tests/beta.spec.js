import { test, expect, openApp, smallPlan } from './helpers.js';

test('beta never keeps or changes a plan marked REAL', async ({ page, app, drive }) => {
  test.skip(app !== 'beta', 'only applies to beta');
  await smallPlan(page, app, drive);
  drive.plan.label = 'REAL'; drive.version++;
  const before = JSON.stringify(drive.plan);
  await openApp(page, app);
  await expect.poll(() => page.evaluate(() => SY.fileId)).toBe('');
  expect(drive.writes).toBe(0);
  expect(JSON.stringify(drive.plan)).toBe(before);
});

test('beta and main keep their data apart', async ({ page, app }) => {
  await openApp(page, app);
  expect(await page.evaluate(() => [BETA, LS])).toEqual(app === 'beta' ? [true, 'cadence.beta.v02'] : [false, 'cadence.v02']);
});
