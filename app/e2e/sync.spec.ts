import { expect, type Page, test } from '@playwright/test';
import { addItem, BLANK_ITEM } from '../src/domain/itemActions';
import { liveRecords } from '../src/domain/records';
import { testPlan } from '../src/domain/testPlan';
import type { Plan } from '../src/domain/types';
import {
  addToCell,
  card,
  closePanel,
  openItem,
  openPanel,
  openSettings,
  openWith,
  openWithSaved,
  overwriteSavedPlan,
  row,
  savedItems,
  THURSDAY,
} from './cadence';
import { PretendGoogle } from './google';

const POST = { Post: { date: THURSDAY, labelIds: ['north'] } };

let google: PretendGoogle;
test.beforeEach(async ({ page }) => {
  google = new PretendGoogle();
  await google.connect(page);
});

/** The traffic light. Its words change, so it is found by its colour. */
const syncButton = (page: Page) => page.locator('button[data-light]');
/** Says that this is the demo, or someone else's plan. Her real plan has none. */
const banner = (page: Page) => page.getByRole('complementary', { name: 'Which plan this is' });
const synced = (page: Page) => expect(syncButton(page)).toHaveText(/^Synced/);

async function openPlanAndDrive(page: Page) {
  await openSettings(page);
  await page.getByRole('button', { name: 'Plan, Google Drive and backups' }).click();
}

async function closeSettings(page: Page) {
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await closePanel(page, 'Menu');
}

async function connectDrive(page: Page) {
  await syncButton(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Connect Google Drive' }).click();
  await synced(page);
}

const titlesInDrive = (kind: 'demo' | 'real') =>
  liveRecords(google.planIn(kind), 'items').map((item) => item.title);

/** What the file of someone's real plan holds. */
const planText = (plan: Plan) => JSON.stringify({ app: 'cadence', kind: 'real', plan });

test('connects to Google Drive once, and sends each change there', async ({ page }) => {
  await openWith(page, POST);
  await connectDrive(page);
  expect(new URL(page.url()).hash).toBe('');
  expect(titlesInDrive('demo')).toEqual(['Post']);

  await addToCell(page, 'West', '8 Feb', ['Added later']);
  await expect.poll(() => titlesInDrive('demo')).toContain('Added later');
  await page.reload();
  await synced(page);
  expect(google.signIns).toBe(1);
});

test('keeps the top line still while it syncs', async ({ page }) => {
  await openWith(page, POST);
  // On an iPad this leaves the least room that must still fit on one line.
  if ((page.viewportSize()?.width ?? 0) > 1000) {
    await openPanel(page, 'Menu');
    await openPanel(page, 'Filters');
    await closePanel(page, 'Inbox');
  }
  const places = async () => [
    await page.getByRole('button', { name: 'Today', exact: true }).boundingBox(),
    await syncButton(page).boundingBox(),
    await page.getByRole('button', { name: 'Undo', exact: true }).boundingBox(),
    await page.getByRole('button', { name: 'Redo', exact: true }).boundingBox(),
  ];
  const before = await places();
  const tops = before.map((box) => box && Math.round(box.y + box.height / 2));
  expect(new Set(tops).size).toBe(1);
  await connectDrive(page);
  expect(await places()).toEqual(before);
  google.isReachable = false;
  await expect(syncButton(page)).toHaveText(/^Offline/);
  expect(await places()).toEqual(before);
});

test('shows a change from another device by itself', async ({ page, context }) => {
  await openWith(page, POST);
  await connectDrive(page);

  const browser = context.browser();
  if (!browser) throw new Error('There is no browser');
  const phoneContext = await browser.newContext({ baseURL: 'http://127.0.0.1:4179' });
  const phone = await phoneContext.newPage();
  await google.connect(phone);
  // A device that has never been used, so it starts with the sample plan.
  await openWithSaved(phone, {});
  await phone.getByRole('button', { name: 'See the demo first' }).click();
  await expect(row(phone, 'East')).toBeVisible();
  await connectDrive(phone);
  await expect(card(row(phone, 'North'), 'Post')).toBeVisible();
  await expect(row(phone, 'East')).toHaveCount(0);

  await addToCell(phone, 'West', '8 Feb', ['From the phone']);
  await expect(card(row(page, 'West'), 'From the phone')).toBeVisible();
  await phoneContext.close();
});

test('keeps working offline, then catches up', async ({ page }) => {
  await openWith(page, POST);
  await connectDrive(page);
  google.isReachable = false;
  await addToCell(page, 'West', '8 Feb', ['On the train']);
  await expect(syncButton(page)).toHaveText(/^Offline/);
  await page.reload();
  await expect(card(page, 'On the train')).toBeVisible();
  expect(titlesInDrive('demo')).not.toContain('On the train');

  google.isReachable = true;
  await syncButton(page).click();
  await synced(page);
  expect(titlesInDrive('demo')).toContain('On the train');
});

test.describe('when the hour’s pass has run out', () => {
  async function letPassRunOut(page: Page) {
    await openWith(page, POST);
    await connectDrive(page);
    await page.evaluate(() => {
      const key = 'cadence.grid.google';
      const saved = JSON.parse(localStorage.getItem(key) ?? '');
      localStorage.setItem(key, JSON.stringify({ ...saved, expiresAt: 0 }));
    });
  }

  test('renews it without asking when the app is opened', async ({ page }) => {
    await letPassRunOut(page);
    await page.reload();
    await synced(page);
    expect([google.signIns, google.quietRenewals]).toEqual([1, 1]);
  });

  test('shows a red light if Google wants her to sign in, and pressing it does so', async ({ page }) => {
    await letPassRunOut(page);
    google.renewsQuietly = false;
    await page.reload();
    await expect(syncButton(page)).toHaveText(/^Sign in/);
    await expect.poll(() => google.quietRenewals).toBe(1);
    await page.waitForLoadState();
    await syncButton(page).click();
    await synced(page);
    expect([google.signIns, google.quietRenewals]).toEqual([2, 1]);
  });

  test('won’t mix in a different account’s plan', async ({ page }) => {
    await letPassRunOut(page);
    google.email = 'someone@example.com';
    await page.reload();
    await expect(syncButton(page)).toHaveText(/^(Problem|Sign in)/);
    expect(google.files.filter((file) => file.owner === 'someone@example.com')).toEqual([]);
  });

  test('never leaves for a sign-in page that won’t load', async ({ page }) => {
    await letPassRunOut(page);
    google.isReachable = false;
    await page.reload();
    await expect(card(page, 'Post')).toBeVisible();
    await expect(syncButton(page)).toHaveText(/^Sign in/);
    await syncButton(page).click();
    await expect(card(page, 'Post')).toBeVisible();
  });
});

test('keeps the demo and real plans apart', async ({ page }) => {
  await openWith(page, POST);
  await connectDrive(page);
  await openPlanAndDrive(page);
  await page.getByRole('button', { name: 'Real plan', exact: true }).click();
  await expect(banner(page)).toHaveCount(0);
  await expect(row(page, 'East')).toBeVisible();
  await expect(card(page, 'Post')).toHaveCount(0);
  await closePanel(page, 'Menu');
  await addToCell(page, 'North', '8 Feb', ['For real']);
  await synced(page);
  await expect
    .poll(() => (google.find('cadencePlan', 'real').length ? titlesInDrive('real') : []))
    .toEqual(['For real']);
  expect(titlesInDrive('demo')).toEqual(['Post']);

  await openPlanAndDrive(page);
  await page.getByRole('button', { name: 'Demo plan', exact: true }).click();
  await expect(card(page, 'Post')).toBeVisible();
  await expect(card(page, 'For real')).toHaveCount(0);
  await synced(page);
  expect(titlesInDrive('demo')).toEqual(['Post']);
});

test('a tab keeps to its own plan when another tab changes plans', async ({ page, context }) => {
  await openWith(page, POST);
  const other = await context.newPage();
  await other.goto('/');
  await openPlanAndDrive(other);
  await other.getByRole('button', { name: 'Real plan', exact: true }).click();
  await expect(banner(other)).toHaveCount(0);
  await page.reload();
  await expect(card(page, 'Post')).toBeVisible();
  await expect(banner(page)).toHaveText(/^Demo plan for practice only/);
});

test.describe('backups', () => {
  test('are taken by themselves, and one can be restored and undone', async ({ page }) => {
    await openWith(page, POST);
    await openPlanAndDrive(page);
    const list = page.getByRole('region', { name: 'On this device' });
    await expect(list.getByRole('button', { name: /^Restore/ })).toHaveCount(1);
    await closeSettings(page);

    await addToCell(page, 'West', '8 Feb', ['A mistake']);
    await openPlanAndDrive(page);
    await list.getByRole('button', { name: /^Restore/ }).click();
    await expect(page.getByText('It holds 1 item and 2 projects.')).toBeVisible();
    await page.getByRole('button', { name: 'Restore this backup' }).click();
    await closePanel(page, 'Menu');
    await expect(card(page, 'A mistake')).toHaveCount(0);
    await expect(card(page, 'Post')).toBeVisible();

    // What it replaced was backed up first, and undo brings it straight back.
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(card(page, 'A mistake')).toBeVisible();
    await openPlanAndDrive(page);
    await expect(list.getByText('before a restore or reset')).toBeVisible();
  });

  test('go to Google Drive too, and a restore reaches it', async ({ page }) => {
    await openWith(page, POST);
    await connectDrive(page);
    await expect.poll(() => google.find('cadenceBackup', 'demo').length).toBe(1);
    await addToCell(page, 'West', '8 Feb', ['A mistake']);
    await expect.poll(() => titlesInDrive('demo')).toContain('A mistake');

    await openPlanAndDrive(page);
    const list = page.getByRole('region', { name: 'In Google Drive' });
    await list.getByRole('button', { name: /^Restore/ }).click();
    await page.getByRole('button', { name: 'Restore this backup' }).click();
    await expect.poll(() => titlesInDrive('demo')).toEqual(['Post']);
  });

  test('can be taken by her, apart from the ones taken by themselves', async ({ page }) => {
    await openWith(page, POST);
    await openPlanAndDrive(page);
    const backUp = page.getByRole('button', { name: 'Back up now' });
    await backUp.click();
    await expect(page.getByText(/^Backed up on this device only/)).toBeVisible();
    await closeSettings(page);

    await connectDrive(page);
    await expect.poll(() => google.find('cadenceBackup', 'demo').length).toBe(1);
    await openPlanAndDrive(page);
    await backUp.click();
    await expect(page.getByText('Backed up on this device and in Google Drive.')).toBeVisible();
    const hers = (place: string) =>
      page.getByRole('region', { name: place }).getByRole('listitem').filter({ hasText: 'backed up by you' });
    await expect(hers('On this device')).toHaveCount(2);
    await expect(hers('In Google Drive')).toHaveCount(1);
    expect(google.find('cadenceKeptBackup', 'demo').map(({ name }) => name)).toEqual([
      'Cadence backup by you 2027-02-10 10.00.json.gz',
    ]);

    google.isReachable = false;
    await backUp.click();
    await expect(page.getByText(/^Backed up on this device, but not in Google Drive/)).toBeVisible();
    google.isReachable = true;
    await closeSettings(page);

    // Opening the app again takes an automatic one of the changed plan, which leaves hers alone.
    await addToCell(page, 'West', '8 Feb', ['A mistake']);
    const [automatic] = google.find('cadenceBackup', 'demo');
    const before = automatic?.content;
    await page.reload();
    await expect.poll(() => automatic?.content).not.toEqual(before);
    await openPlanAndDrive(page);
    await expect(hers('On this device')).toHaveCount(3);
    await hers('In Google Drive').getByRole('button').click();
    await page.getByRole('button', { name: 'Restore this backup' }).click();
    await expect.poll(() => titlesInDrive('demo')).toEqual(['Post']);
  });

  test('are never said to be saved when they weren’t', async ({ page }) => {
    await openWith(page, POST);
    await openPlanAndDrive(page);
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = () => {
        throw new Error('The device is full');
      };
    });
    await page.getByRole('button', { name: 'Back up now' }).click();
    await expect(page.getByText('Nothing was backed up. Please try again.')).toBeVisible();
  });

  test('bring back a plan that can’t be read', async ({ page }) => {
    await openWith(page, POST);
    await openPlanAndDrive(page);
    await expect(page.getByRole('button', { name: /^Restore \d/ })).toHaveCount(1);
    await overwriteSavedPlan(page, { schemaVersion: 1 });
    await expect(page.getByRole('heading', { name: 'Your plan couldn’t be opened' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Back up now' })).toHaveCount(0);
    await page.getByRole('button', { name: /^Restore \d/ }).click();
    await page.getByRole('button', { name: 'Restore this backup' }).click();
    await expect(card(page, 'Post')).toBeVisible();
    expect(await savedItems(page, 'Post')).toHaveLength(1);
  });
});

test('gets a plan that can’t be read back from Google Drive', async ({ page }) => {
  await openWith(page, POST);
  await connectDrive(page);
  const before = google.planIn('demo');
  await overwriteSavedPlan(page, 'damaged');
  await page.getByRole('button', { name: 'Get it from Google Drive' }).click();
  await expect(card(page, 'Post')).toBeVisible();
  await synced(page);
  expect(google.planIn('demo')).toEqual(before);
});

/** Puts the owner's real plan in Drive, and signs this device in as Muz, who has opened it before. */
async function openAsMuz(page: Page, plan: Plan) {
  const file = google.add(
    {
      name: 'Cadence – Real plan.json',
      appProperties: { cadencePlan: 'real' },
      content: planText(plan),
    },
    'planner@example.com',
  );
  google.email = 'muz@example.com';
  await page.addInitScript((fileId) => {
    localStorage.setItem('cadence.grid.shared', JSON.stringify({ fileId, owner: 'Planner' }));
  }, file.id);
  await openWith(page, POST);
  await connectDrive(page);
  return file;
}

test('goes between the demo and a shared plan in one press', async ({ page }) => {
  await openAsMuz(page, testPlan({ 'Easter post': { date: THURSDAY, labelIds: ['north'] } }));
  await banner(page).getByRole('button', { name: 'Open Planner’s plan' }).click();
  await expect(card(page, 'Easter post')).toBeVisible();
  await expect(banner(page)).toHaveText(/^View only Planner’s plan/);
  await banner(page).getByRole('button', { name: 'Open the demo' }).click();
  await expect(card(page, 'Post')).toBeVisible();
  await expect(card(page, 'Easter post')).toHaveCount(0);
});

test('hides a real plan beside a shared one only while nothing is in it', async ({ page }) => {
  await openAsMuz(page, testPlan({}));
  await openPlanAndDrive(page);
  const demo = page.getByRole('button', { name: 'Demo plan', exact: true });
  const real = page.getByRole('button', { name: 'Real plan', exact: true });
  await expect(demo).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(real).toHaveCount(0);

  // Another of this person's devices has used one.
  google.add({ name: 'Mine', appProperties: { cadencePlan: 'real' }, content: planText(testPlan(POST)) });
  await closeSettings(page);
  await openPlanAndDrive(page);
  await expect(real).toBeVisible();
});

test('keeps a copy of a shared plan, which its owner can restore', async ({ page, context }) => {
  const plan = testPlan({ 'Easter post': { date: THURSDAY, labelIds: ['north'] } });
  const file = await openAsMuz(page, plan);
  const before = file.content;
  await banner(page).getByRole('button', { name: 'Open Planner’s plan' }).click();
  await expect(card(page, 'Easter post')).toBeVisible();
  const copies = () => google.files.filter(({ appProperties }) => appProperties.cadenceBackup === 'shared');
  await expect.poll(() => copies().length).toBe(1);
  const [copy] = copies();
  expect(copy?.owner).toBe('muz@example.com');
  expect(file.content).toBe(before);
  await openPlanAndDrive(page);
  await expect(page.getByText(/^Last copy: /)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back up now' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Restore/ })).toHaveCount(0);

  // On the owner's device, in their real plan.
  const kates = await context.newPage();
  await kates.addInitScript(() => sessionStorage.setItem('cadence.grid.kind', 'real'));
  await kates.goto('/');
  await expect(banner(kates)).toHaveCount(0);
  await openPlanAndDrive(kates);
  const buffer = Buffer.from(copy?.content ?? '');
  await kates
    .getByLabel('Backup file')
    .setInputFiles({ name: 'Cadence backup.json.gz', mimeType: 'application/gzip', buffer });
  await kates.getByRole('button', { name: 'Restore this backup' }).click();
  await closePanel(kates, 'Menu');
  await expect(card(kates, 'Easter post')).toBeVisible();
});

test('won’t restore a file that isn’t a backup of this plan', async ({ page }) => {
  await openWith(page, POST);
  await openPlanAndDrive(page);
  const buffer = Buffer.from(planText(testPlan({})));
  await page.getByLabel('Backup file').setInputFiles({ name: 'real.json', mimeType: 'text/plain', buffer });
  await expect(page.getByText(/isn’t a backup of this plan/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restore this backup' })).toHaveCount(0);
});

test('shows someone else’s plan without letting it be changed', async ({ page }) => {
  const plan = testPlan({
    'Easter post': { date: THURSDAY, labelIds: ['north'], description: 'Caption' },
  });
  const file = await openAsMuz(page, plan);
  const before = file.content;
  await openPlanAndDrive(page);
  await page.getByRole('button', { name: 'Planner’s plan (view only)' }).click();

  await expect(banner(page)).toHaveText(/^View only Planner’s plan/);
  await expect(card(page, 'Easter post')).toBeVisible();
  await expect(card(page, 'Post').filter({ hasText: /^Post/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Add to/ })).toHaveCount(0);
  await closePanel(page, 'Menu');
  await openItem(page, 'Easter post');
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  // The owner adds something, and it appears here.
  file.content = planText(
    addItem(plan, 'new', { ...BLANK_ITEM, title: 'Fresh from Planner', date: THURSDAY }),
  );
  const fresh = file.content;
  await expect(card(page, 'Fresh from Planner')).toBeVisible();
  expect(file.content).toBe(fresh);
  expect(before).not.toBe(fresh);

  // Muz's own plans are elsewhere, and opening one never touches the owner's.
  const mine = google.add({
    name: 'Mine',
    appProperties: { cadencePlan: 'real' },
    content: planText(testPlan({ 'My own': { date: THURSDAY, labelIds: ['north'] } })),
  });
  await openPlanAndDrive(page);
  await page.getByRole('button', { name: 'Real plan', exact: true }).click();
  await expect(card(page, 'My own')).toBeVisible();
  await closePanel(page, 'Menu');
  await addToCell(page, 'North', '8 Feb', ['Mine alone']);
  await expect.poll(() => String(mine.content)).toContain('Mine alone');
  expect(file.content).toBe(fresh);
});

test.describe('without the internet', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the app still opens @laptop', async ({ page, context }) => {
    await openWith(page, POST);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await expect(card(page, 'Post')).toBeVisible();
    await openPanel(page, 'Menu');
  });

  test('a version just replaced keeps its files, in case it is the one being opened @laptop', async ({
    page,
  }) => {
    await openWith(page, POST);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Makes the stored copy an older version, whose script has another name.
    await page.evaluate(async () => {
      const cache = await caches.open('cadence.grid.app');
      const home = new URL('./', location.href).href;
      const html = { headers: { 'Content-Type': 'text/html' } };
      await cache.put(home, new Response('<script src="./assets/older.js"></script>', html));
      await cache.put(`${home}assets/older.js`, new Response(''));
    });
    const hasOlder = () =>
      page.evaluate(async () => {
        const cache = await caches.open('cadence.grid.app');
        const isReplaced = !(await (await cache.match(new URL('./', location.href).href))?.text())?.includes(
          'older',
        );
        return {
          isReplaced,
          isKept: (await cache.match(new URL('./assets/older.js', location.href).href)) !== undefined,
        };
      });
    await page.reload();
    await expect(card(page, 'Post')).toBeVisible();
    await expect.poll(hasOlder).toEqual({ isReplaced: true, isKept: true });
    await page.reload();
    await expect.poll(hasOlder).toEqual({ isReplaced: true, isKept: false });
  });
});
