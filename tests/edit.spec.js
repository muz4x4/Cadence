import { test, expect, openApp, smallPlan, names, onDevice } from './helpers.js';

// Four made-up tiles in this week's view: three on one day, one on the next. The first two are copies at two campuses.
async function week(page, app, drive) {
  await smallPlan(page, app, drive);
  await page.evaluate(connected => {
    const base = { type: 'tp', ch: 'fb', mi: 'gen', pr: '', ev: '', cat: '', sc: '', chg: [], asset: false, notes: '', del: false, st: 'idea' };
    items = [['a', 0, 'mac', 'g1'], ['b', 0, 'orm', 'g1'], ['c', 0, 'mac'], ['d', 1, 'mac']].map(([n, d, cp, grp], k) => ({ ...base, id: 'i90' + k, t: 'Tile ' + n, cp, s: T0 + d, e: T0 + d, ...(grp ? { grp } : {}) }));
    S.view = 'week'; seedSeen(); save(true);
    if (connected) { SY.ver = '5'; sySave(); }
  }, !!drive);
  if (drive) drive.plan = await page.evaluate(() => JSON.parse(JSON.stringify(dataBlob())));
  await openApp(page, app);
  await expect(tile(page, 'i900')).toBeVisible();
}
const tile = (page, id) => page.locator(`.view [data-id="${id}"]`).first();
const bulk = (page, name) => page.locator('#bulk').getByRole('button', { name, exact: true });
const day = page => page.evaluate(() => Object.fromEntries(items.filter(i => !i.del).map(i => [i.t, i.s - T0])));
const START = { 'Tile a': 0, 'Tile b': 0, 'Tile c': 0, 'Tile d': 1 };
const undo = page => page.locator('[data-act=undo]:visible').first().click();
const redo = page => page.locator('[data-act=redo]:visible').first().click();
async function select(page, ...ids) {
  await page.evaluate(() => act({ dataset: { act: 'sel' } }));
  for (const id of ids) await tile(page, id).click();
  await expect(page.locator('#bulk')).toContainText(`${ids.length} selected`);
}

test('select tiles, move them together, undo and redo', async ({ page, app }) => {
  await week(page, app);
  await select(page, 'i902', 'i903');
  await bulk(page, '+1d').click();
  const moved = { ...START, 'Tile c': 1, 'Tile d': 2 };
  expect(await day(page)).toEqual(moved);
  await undo(page);
  expect(await day(page)).toEqual(START);
  await redo(page);
  expect(await day(page)).toEqual(moved);
  await bulk(page, 'Done').click();
  await openApp(page, app);
  expect(await day(page), 'after reopening').toEqual(moved);
});

test('tapping empty space selects the whole day, and again clears it', async ({ page, app }) => {
  await week(page, app);
  await page.evaluate(() => act({ dataset: { act: 'sel' } }));
  const zone = page.locator('.view [data-drop=day]', { has: page.locator('[data-id="i900"]') }).first();
  const tap = async () => { const b = await zone.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height - 6); };
  await tap();
  await expect(page.locator('#bulk')).toContainText('3 selected');
  await tap();
  await expect(page.locator('#bulk')).toContainText('Tap items to select');
});

test('copy, set status, copy to a campus and delete, then undo it all in order', async ({ page, app }) => {
  await week(page, app);
  const all = () => page.evaluate(() => items.filter(i => !i.del).map(i => [i.t, i.cp, i.s - T0, i.st].join(' ')).sort());
  const start = await all(), steps = [start];
  await select(page, 'i902');
  await bulk(page, 'Copy +1w').click();
  steps.push(await all());
  expect(steps[1]).toHaveLength(5);
  expect(steps[1]).toContain('Tile c mac 7 idea');
  await bulk(page, 'Clear').click();
  await tile(page, 'i903').click();
  await bulk(page, 'Set…').click();
  await page.locator('[data-bsk=st][data-bsv=ready]').click();
  steps.push(await all());
  expect(steps[2]).toContain('Tile d mac 1 ready');
  await bulk(page, 'Copy to campus').click();
  await page.locator('.pop [data-c=orm]').click();
  steps.push(await all());
  expect(steps[3]).toContain('Tile d orm 1 ready');
  await bulk(page, 'Delete').click();
  steps.push(await all());
  expect(steps[4]).not.toContain('Tile d mac 1 ready');
  for (let k = 3; k >= 0; k--) { await undo(page); expect(await all(), `undo back to step ${k}`).toEqual(steps[k]); }
  for (let k = 1; k <= 4; k++) { await redo(page); expect(await all(), `redo to step ${k}`).toEqual(steps[k]); }
});

test('campus copies can be added to a selection and move together', async ({ page, app }) => {
  await week(page, app);
  await select(page, 'i900');
  await bulk(page, '+ campus copies (1)').click();
  await expect(page.locator('#bulk')).toContainText('2 selected');
  await bulk(page, '+1w').click();
  expect(await day(page)).toEqual({ ...START, 'Tile a': 7, 'Tile b': 7 });
  await undo(page);
  expect(await day(page)).toEqual(START);
});

test('undo reaches Drive, and never undoes another device’s change', async ({ page, app, drive }) => {
  await week(page, app, drive);
  await select(page, 'i902', 'i903');
  await bulk(page, '+1d').click();
  await expect.poll(() => drive.plan.items.find(i => i.id === 'i902').s - drive.plan.items.find(i => i.id === 'i900').s).toBe(1);
  const other = drive.plan.items.find(i => i.id === 'i903');       // another device renames one of the moved tiles
  other.t = 'Renamed elsewhere'; other.mt = Date.now() + 5; drive.version++;
  await expect.poll(() => page.evaluate(() => get('i903').t), { timeout: 10000 }).toBe('Renamed elsewhere');
  await undo(page);
  await expect(page.locator('#toast')).toContainText('1 item left as they are');
  expect(await day(page)).toEqual({ 'Tile a': 0, 'Tile b': 0, 'Tile c': 0, 'Renamed elsewhere': 2 });
  await expect.poll(() => drive.plan.items.find(i => i.id === 'i902').s - drive.plan.items.find(i => i.id === 'i900').s).toBe(0);
  expect(names(drive.plan)).toContain('Renamed elsewhere');
  expect(await onDevice(page)).toContain('Renamed elsewhere');
});

test('undo of a new item removes it here and in Drive', async ({ page, app, drive }) => {
  await week(page, app, drive);
  await page.evaluate(() => createItem('Brand new', { day: T0 }));
  await expect.poll(() => names(drive.plan)).toContain('Brand new');
  await undo(page);
  expect(Object.keys(await day(page))).not.toContain('Brand new');
  await expect.poll(() => names(drive.plan)).not.toContain('Brand new');
});
