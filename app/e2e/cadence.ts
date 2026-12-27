import { expect, type Locator, type Page } from '@playwright/test';
import type { ItemFields } from '../src/domain/itemActions';
import { liveRecords } from '../src/domain/records';
import { testPlan } from '../src/domain/testPlan';
import type { Item, Plan } from '../src/domain/types';

/** What the tests do to the app, in the words the user would use. */

/** Where versions before 0.6.0 kept the plan. Every test starts from there, as her devices will. */
export const OLD_PLAN_KEY = 'cadence.grid.plan';

/** A Wednesday. The clock is fixed, so no test depends on the day it is run. */
const NOW = '2027-02-10T10:00:00+10:00';
export const THURSDAY = '2027-02-11';

/** Opens the app with these items saved, keyed by title. */
export async function openWith(page: Page, items: Record<string, Partial<ItemFields>> = {}) {
  await openWithSaved(page, { [OLD_PLAN_KEY]: JSON.stringify(testPlan(items)) });
}

/** Opens the app with this in the browser's storage. Reloading keeps whatever the app has saved since. */
export async function openWithSaved(page: Page, saved: Record<string, string>) {
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript((entries) => {
    if (localStorage.getItem('test.isSet')) return;
    localStorage.setItem('test.isSet', 'yes');
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, saved);
  await page.goto('/');
  // The plan takes a moment to load, and nothing is on the screen until then.
  await page.locator('#root > *').first().waitFor();
}

export const row = (page: Page, name: string): Locator => page.getByRole('region', { name, exact: true });

/** The cell for a row and the first day of its column, such as '8 Feb'. */
export const cell = (page: Page, rowName: string, start: string): Locator =>
  row(page, rowName)
    .locator('div')
    .filter({
      has: page.locator(`:scope > button[aria-label="Add to ${rowName}, ${start}"]`),
    });

export const card = (within: Page | Locator, title: string): Locator =>
  within.getByRole('article').filter({ hasText: title });

/** Adds items one after another without leaving the cell. */
export async function addToCell(page: Page, rowName: string, start: string, titles: string[]) {
  await page.getByRole('button', { name: `Add to ${rowName}, ${start}`, exact: true }).click();
  const box = page.getByRole('textbox', { name: 'Name, then Enter' });
  for (const title of titles) {
    await box.fill(title);
    await box.press('Enter');
  }
  await box.press('Escape');
}

type PanelName = 'Menu' | 'Filters' | 'Inbox';

export const panel = (page: Page, name: PanelName) =>
  page.getByRole('complementary', { name: name === 'Menu' ? 'Cadence' : name });

export async function openPanel(page: Page, name: PanelName) {
  if (await panel(page, name).isVisible()) return;
  // On a phone an open panel covers the buttons that open the others.
  const isPhone = (page.viewportSize()?.width ?? 0) < 600;
  if (isPhone) for (const other of ['Menu', 'Filters', 'Inbox'] as const) await closePanel(page, other);
  await page.getByRole('button', { name, exact: true }).click();
}

export async function closePanel(page: Page, name: PanelName) {
  const close = panel(page, name).getByRole('button', { name: /^Close/ });
  if (await close.isVisible()) await close.click();
}

export async function openSettings(page: Page) {
  await openPanel(page, 'Menu');
  await panel(page, 'Menu').getByRole('button', { name: 'Settings', exact: true }).click();
}

/** Opens an item's window by tapping its card. */
export const openItem = (page: Page, title: string) =>
  page.getByRole('button', { name: title, exact: true }).first().click();

/** Opens a section of the menu or the filters, if it is closed. */
export async function unfold(page: Page, name: 'Menu' | 'Filters', section: string) {
  // While a filter group has ticks, their number follows its name.
  const heading = panel(page, name).getByRole('button', { name: new RegExp(`^${section}( ?\\d+)?$`) });
  if ((await heading.getAttribute('aria-expanded')) === 'false') await heading.click();
}

/** Ticks one label or project, unfolding its group first. */
export async function tick(page: Page, group: string, option: string) {
  await unfold(page, 'Filters', group);
  await page.getByRole('checkbox', { name: option, exact: true }).check();
}

/**
 * Drags with the mouse, in enough steps for the drag to start and the drop target to follow.
 * `beforeDrop` can check the screen while the card is still held. `side` is where on `to` it is dropped.
 */
export async function drag(
  page: Page,
  from: Locator,
  to: Locator,
  { beforeDrop, side = 'middle' }: { beforeDrop?: () => Promise<void>; side?: Side } = {},
) {
  const start = await centreOf(from);
  const end = await pointOn(to, side);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 12, start.y + 4, { steps: 3 });
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await beforeDrop?.();
  await page.mouse.up();
  // The drag library ignores clicks for 50 ms after a drop, so that a drop never counts as a tap.
  await page.waitForTimeout(100);
}

type Side = 'middle' | 'top' | 'bottom';

const centreOf = (locator: Locator) => pointOn(locator, 'middle');

async function pointOn(locator: Locator, side: Side) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) throw new Error('Nothing to drag');
  const y = { top: box.y + 4, middle: box.y + box.height / 2, bottom: box.y + box.height - 4 }[side];
  return { x: box.x + box.width / 2, y };
}

/** One end of a card, which can be dragged to stretch it. */
export const edge = (of: Locator, end: 'start' | 'end'): Locator =>
  of.locator(`xpath=../button[@data-edge="${end}"]`);

/** The titles of the cards or sub-items in part of the screen, from the top. */
export const titlesIn = (within: Locator): Promise<string[]> =>
  within
    .getByRole('article')
    .getByRole('button', { includeHidden: false })
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label') ?? button.textContent),
    );

/** The items the app has saved with this title. */
export async function savedItems(page: Page, title: string): Promise<Item[]> {
  const plan = (await savedPlan(page)) as Plan;
  return liveRecords(plan, 'items').filter((item) => item.title === title);
}

/** The demo plan as it is stored in the browser, whatever state it is in. */
export const savedPlan = (page: Page): Promise<unknown> =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open('cadence.grid.plans');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const reading = opening.result.transaction('plans').objectStore('plans').get('demo');
          reading.onerror = () => reject(reading.error);
          reading.onsuccess = () => {
            opening.result.close();
            resolve(reading.result?.plan);
          };
        };
      }),
  );

/** Puts something in place of the stored demo plan, and tells the app's open tabs as another tab would. */
export const overwriteSavedPlan = (page: Page, plan: unknown): Promise<void> =>
  page.evaluate(
    (replacement) =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open('cadence.grid.plans');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const writing = opening.result.transaction('plans', 'readwrite');
          writing.objectStore('plans').put({ name: 'demo', plan: replacement });
          writing.onerror = () => reject(writing.error);
          writing.oncomplete = () => {
            opening.result.close();
            new BroadcastChannel('cadence.grid.plans').postMessage('demo');
            resolve();
          };
        };
      }),
    plan,
  );
