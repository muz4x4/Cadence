import { test, expect, openApp, smallPlan, names, onScreen, onDevice, edit, damage, MINE } from './helpers.js';

const broken = page => page.getByRole('alertdialog', { name: /couldn't be opened/ });

test('a new device starts with sample data, and every view opens', async ({ page, app }) => {
  await openApp(page, app);
  await expect(broken(page)).toHaveCount(0);
  expect((await onScreen(page)).length).toBeGreaterThan(50);
  for (const v of ['week', 'gantt', 'cal', 'board', 'tasks', 'slots']) {
    await page.evaluate(x => { S.view = x; render(); }, v);
    await expect(page.locator('#view')).not.toBeEmpty();
  }
});

test('the plan is there after reopening, and edits reach Drive', async ({ page, app, drive }) => {
  await smallPlan(page, app, drive);
  await openApp(page, app);
  expect(await onScreen(page)).toEqual(MINE);
  await edit(page, 'Changed');
  await expect.poll(() => names(drive.plan)).toContain('Changed');
  expect(names(drive.plan)).toHaveLength(3);
});

for (const how of ['cut short', 'missing', 'one bad item']) {
  test(`device copy ${how}: the plan comes back from Drive, and sample data never goes up`, async ({ page, app, drive }) => {
    await smallPlan(page, app, drive);
    await damage(page, app, how);
    await expect.poll(() => onDevice(page)).toEqual(MINE);
    await expect(broken(page)).toHaveCount(0);
    expect(drive.writes).toBe(0);
    await edit(page, 'Changed');
    await expect.poll(() => drive.writes).toBeGreaterThan(0);
    expect(names(drive.plan)).toEqual(['Changed', ...MINE.slice(1)].sort());
  });
}

test('device copy damaged and Drive unavailable: nothing is saved, backed up or sent', async ({ page, app, drive }) => {
  await smallPlan(page, app, drive);
  drive.status = 500;
  await damage(page, app);
  await expect(broken(page)).toContainText('The Drive copy couldn\'t be loaded');
  await edit(page, 'x').catch(() => {});       // there is nothing to edit; a save must still do nothing
  await page.evaluate(async () => { save(); syncSoon(); await bkAuto(); });
  await page.waitForTimeout(2500);
  expect(await onDevice(page)).toBe('unreadable');
  expect([drive.writes, drive.backups]).toEqual([0, 0]);
  drive.status = 200;
  await page.getByRole('button', { name: 'Get it from Google Drive' }).click();
  await expect.poll(() => onDevice(page)).toEqual(MINE);
  expect(names(drive.plan)).toEqual(MINE);
});

test('device copy damaged with no Drive: a backup on the device brings it back', async ({ page, app }) => {
  await smallPlan(page, app);
  await page.evaluate(() => bkMake('manual'));
  await damage(page, app);
  await expect(broken(page)).toBeVisible();
  await page.getByRole('button', { name: /3 items/ }).first().click();
  await expect(broken(page)).toHaveCount(0);
  expect(await onDevice(page)).toEqual(MINE);
  await openApp(page, app);
  expect(await onScreen(page)).toEqual(MINE);
});

test('a damaged backup is refused and the plan stays as it was', async ({ page, app, drive }) => {
  await smallPlan(page, app, drive);
  await openApp(page, app);
  const errors = await page.evaluate(async () => {
    const good = JSON.parse(bkJSON()), out = [];
    good.items[0].t = 'From the damaged backup';
    for (const d of [{ ...good, items: [good.items[0], null] }, { ...good, items: 'x' }, { ...good, projects: [null] }, { ...good, items: [{ id: 'a1', ch: 'series', s: 1, e: 2, notes: ['a: b'] }] }]) {
      try { await bkRestoreData(JSON.stringify(d), 'test'); out.push(''); } catch (e) { out.push(e.message); }
    }
    return out;
  });
  for (const e of errors) expect(e).toContain('damaged');
  expect(await onScreen(page)).toEqual(MINE);
  await edit(page, 'Changed');
  expect(await onDevice(page)).toEqual(['Changed', ...MINE.slice(1)].sort());
});

test('a good backup restores', async ({ page, app }) => {
  await smallPlan(page, app);
  const file = await page.evaluate(() => bkJSON());
  await edit(page, 'Changed');
  await page.evaluate(f => bkRestoreData(f, 'test'), file);
  expect(await onDevice(page)).toEqual(MINE);
});

test('a warning shows when the device can’t save', async ({ page, app }) => {
  await smallPlan(page, app);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === LS) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
  });
  await edit(page, 'Changed');
  await expect(page.locator('#toast')).toContainText('Not saved on this device');
});

test('two devices: the newest edit to each item is kept', async ({ page, app, drive }) => {
  await smallPlan(page, app, drive);
  await openApp(page, app);
  const other = drive.plan.items[1];           // meanwhile, another device changes a different item
  other.t = 'Changed elsewhere'; other.mt = Date.now(); drive.version++;
  await edit(page, 'Changed here');
  const both = ['Changed elsewhere', 'Changed here', drive.plan.items[2].t].sort();
  await expect.poll(() => names(drive.plan)).toEqual(both);
  await expect.poll(() => onScreen(page)).toEqual(both);
});
