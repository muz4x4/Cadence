import { test as base, expect } from 'playwright/test';
export { expect };

// Every test gets its own pretend Google Drive holding one plan file, fails on any page error, and can't reach the internet.
export const test = base.extend({
  app: ['beta', { option: true }],
  drive: async ({}, use) => use({ plan: null, version: 5, writes: 0, status: 200, backups: 0 }),
  page: async ({ page, drive }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Always a Wednesday: some tests put a tile on today and one on tomorrow, which on a Sunday is next week.
    await page.clock.setFixedTime(new Date('2026-12-16T10:00:00'));
    await page.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    await page.route('https://www.googleapis.com/**', r => {
      const q = r.request(), url = q.url(), json = o => r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(o) });
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (url.includes('/files/PLAN')) {
        if (drive.status !== 200) return r.fulfill({ status: drive.status, headers: cors, contentType: 'application/json', body: '{"error":{"message":"pretend problem"}}' });
        if (q.method() === 'PATCH') { drive.plan = JSON.parse(q.postData()); drive.version++; drive.writes++; return json({ version: String(drive.version) }); }
        if (url.includes('alt=media')) return json(drive.plan);
        return json({ id: 'PLAN', name: 'Test plan', version: String(drive.version), ownedByMe: true, owners: [{ displayName: 'Test' }], capabilities: { canEdit: true } });
      }
      if (q.method() !== 'GET') drive.backups++;
      return json(q.method() === 'GET' ? { files: [] } : { id: 'other' });
    });
    await use(page);
    expect(errors, 'errors on the page').toEqual([]);
  },
});

export const openApp = async (page, app) => { await page.goto(app === 'beta' ? '/beta/index.html' : '/index.html'); await page.waitForFunction(() => typeof items !== 'undefined' && items); };

// A small made-up plan, saved on this device. With `drive`, it is also connected to the pretend Drive file.
export async function smallPlan(page, app, drive) {
  await openApp(page, app);
  await page.evaluate(connect => {
    items = items.slice(0, 3).map((i, n) => ({ ...i, t: 'Made up ' + (n + 1) }));
    newEpoch(); DM.epoch.t = Date.now() - 30 * 864e5; seedSeen(); save(true);
    if (connect) { Object.assign(SY, { fileId: 'PLAN', name: 'Test plan', label: BETA ? 'Demo' : 'REAL', token: 'pretend', exp: Date.now() + 3e6, ver: '5', last: Date.now(), dirty: false, driveBk: false }); sySave(); }
  }, !!drive);
  if (drive) drive.plan = await page.evaluate(() => JSON.parse(JSON.stringify(dataBlob())));
}
export const MINE = ['Made up 1', 'Made up 2', 'Made up 3'];
export const names = plan => plan.items.filter(i => !i.del).map(i => i.t).sort();
export const onScreen = page => page.evaluate(() => items.filter(i => !i.del).map(i => i.t).sort());
export const onDevice = page => page.evaluate(() => { try { return JSON.parse(localStorage.getItem(LS)).items.filter(i => !i.del).map(i => i.t).sort(); } catch { return 'unreadable'; } });
export const edit = (page, text) => page.evaluate(t => { snap(); items[0].t = t; save(); }, text);

// Damage this device's saved copy and open the app again.
export async function damage(page, app, how = 'cut short') {
  await page.evaluate(h => {
    const raw = localStorage.getItem(LS); window.save = () => {};
    if (h === 'cut short') localStorage.setItem(LS, raw.slice(0, -40));
    else if (h === 'missing') localStorage.removeItem(LS);
    else { const d = JSON.parse(raw); d.items[1] = null; localStorage.setItem(LS, JSON.stringify(d)); }
  }, how);
  await page.goto('about:blank');
  await openApp(page, app);
}
