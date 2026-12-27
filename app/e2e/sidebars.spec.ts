import type { Page } from '@playwright/test';
import { expect, type Locator, test } from '@playwright/test';
import type { ItemFields } from '../src/domain/itemActions';
import { addGroup, addLabel, chooseDoneLabel } from '../src/domain/listActions';
import { testPlan } from '../src/domain/testPlan';
import {
  card,
  closePanel,
  drag,
  OLD_PLAN_KEY,
  openItem,
  openPanel,
  openSettings,
  openWith,
  openWithSaved,
  panel,
  row,
  savedItems,
  THURSDAY,
  tick,
  unfold,
} from './cadence';

// Tests marked @mouse drag rows, so they run at laptop size only. So do those marked @laptop, where the
// sidebars stay open beside a dashboard.

test('starts with every section closed', async ({ page }) => {
  await openWith(page);
  for (const [name, sections] of [
    ['Menu', ['Groups', 'Projects']],
    ['Filters', ['Campuses', 'Channels', 'Projects']],
  ] as const) {
    await openPanel(page, name);
    for (const section of sections) {
      const heading = panel(page, name).getByRole('button', { name: section, exact: true });
      await expect(heading).toHaveAttribute('aria-expanded', 'false');
    }
  }
});

test('nothing in the filters moves when a box is ticked', async ({ page }) => {
  await openWith(page);
  await openPanel(page, 'Filters');
  await unfold(page, 'Filters', 'Campuses');
  const places = async () => {
    const boxes = await page.getByRole('checkbox').all();
    return Promise.all(boxes.map(async (box) => (await box.boundingBox())?.y));
  };
  const before = await places();
  await tick(page, 'Campuses', 'Mackenzie');
  expect(await places()).toEqual(before);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  expect(await places()).toEqual(before);
  await expect(page.getByRole('button', { name: 'Clear filters' })).toBeDisabled();
});

test.describe('a group’s dashboard', () => {
  /** The test plan with statuses To write and Done. */
  async function openWithStatuses(page: Page, items: Record<string, Partial<ItemFields>>) {
    let plan = addGroup(testPlan(items), 'status', 'Status');
    plan = addLabel(plan, 'to write', 'status', 'To write');
    plan = chooseDoneLabel(addLabel(plan, 'done', 'status', 'Done'), 'done');
    await openWithSaved(page, { [OLD_PLAN_KEY]: JSON.stringify(plan) });
  }

  async function openDashboard(page: Page, group: string): Promise<Locator> {
    await openPanel(page, 'Menu');
    await unfold(page, 'Menu', 'Groups');
    await panel(page, 'Menu').getByRole('button', { name: group, exact: true }).click();
    return page.getByRole('region', { name: `${group} dashboard` });
  }

  test('puts the label needing most attention first, and opens it in the grid', async ({ page }) => {
    await openWithStatuses(page, {
      Late: { date: '2027-02-08', labelIds: ['logan', 'to write', 'email'] },
      Soon: { date: THURSDAY, labelIds: ['ormeau', 'to write', 'facebook'] },
      Finished: { date: '2027-02-08', labelIds: ['mackenzie', 'to write', 'done'] },
    });
    await openPanel(page, 'Filters');
    await tick(page, 'Channels', 'Facebook');
    await closePanel(page, 'Filters');

    const dashboard = await openDashboard(page, 'Campuses');
    const tiles = dashboard.getByRole('listitem');
    await expect(tiles).toHaveText([
      /^Logan1 late/,
      /^Ormeau1 due within 7 days/,
      /^MackenzieNothing urgent/,
    ]);

    // Logan's tile replaces the Facebook filter, so its email shows.
    await tiles.first().getByRole('button').click();
    await expect(dashboard).toHaveCount(0);
    await expect(card(row(page, 'Logan'), 'Late')).toBeVisible();
    await expect(card(page, 'Soon')).toHaveCount(0);
  });

  test('gives way to the grid when a filter is ticked @laptop', async ({ page }) => {
    await openWithStatuses(page, { Post: { date: THURSDAY, labelIds: ['mackenzie'] } });
    const dashboard = await openDashboard(page, 'Campuses');
    await expect(dashboard).toBeVisible();
    await tick(page, 'Campuses', 'Mackenzie');
    await expect(dashboard).toHaveCount(0);
  });
});

test('says how often a label is used, and deleting it keeps the items', async ({ page }) => {
  await openWith(page, {
    One: { date: THURSDAY, labelIds: ['mackenzie', 'facebook'] },
    Two: { date: THURSDAY, labelIds: ['ormeau', 'facebook'] },
  });
  await openPanel(page, 'Filters');
  await tick(page, 'Channels', 'Facebook');
  await openSettings(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Channels', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Facebook' }).click();
  const question = page.getByRole('dialog', { name: 'Remove Facebook?' });
  await expect(question).toContainText('Used on 2 items.');
  await question.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  expect(await savedItems(page, 'One')).toHaveLength(1);
  await expect(card(page, 'Two')).toHaveCount(1);
  // Its tick goes with it.
  await openPanel(page, 'Menu');
  const workspace = page.getByRole('button', { name: 'Workspace' });
  await expect(workspace).toHaveAttribute('aria-current', 'true');
});

test('puts groups and labels in her own order @mouse', async ({ page }) => {
  await openWith(page);
  await unfold(page, 'Menu', 'Groups');
  const groups = panel(page, 'Menu').getByRole('listitem');
  await expect(groups).toHaveText(['Campuses', 'Channels']);
  await drag(page, groups.last(), groups.first());
  await expect(groups).toHaveText(['Channels', 'Campuses']);

  await openSettings(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Campuses', exact: true }).click();
  const labels = page.getByRole('dialog').getByRole('listitem');
  await drag(page, labels.last(), labels.first());
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('region').getByRole('heading', { level: 3 })).toHaveText([
    'Logan',
    'Mackenzie',
    'Ormeau',
    'Unassigned',
  ]);
});

test('puts sub-items in her own order from the item’s window @mouse', async ({ page }) => {
  await openWith(page, {
    Email: { date: THURSDAY, labelIds: ['mackenzie'] },
    Section: { parentId: 'Email' },
    Banner: { parentId: 'Email' },
  });
  await openItem(page, 'Email');
  const subItems = page.getByRole('region', { name: 'Sub-items' }).getByRole('listitem');
  await expect(subItems).toHaveText(['Section', 'Banner']);
  await drag(page, subItems.last(), subItems.first());
  await expect(subItems).toHaveText(['Banner', 'Section']);
});
