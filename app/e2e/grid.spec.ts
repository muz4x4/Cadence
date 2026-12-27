import { expect, test } from '@playwright/test';
import {
  addToCell,
  card,
  cell,
  closePanel,
  drag,
  openPanel,
  openWith,
  openWithSaved,
  PLAN_KEY,
  row,
  savedItems,
  THURSDAY,
  tick,
} from './cadence';

// Tests marked @mouse drag cards, so they run at laptop size only.

test.describe('Kate’s five pass tests', () => {
  test('adds items one after another, each in the right row and date', async ({ page }) => {
    await openWith(page);
    const titles = ['Carols invite', 'Kids program', 'Youth night'];
    await addToCell(page, 'Mackenzie', '8 Feb', titles);

    for (const title of titles) {
      await expect(card(cell(page, 'Mackenzie', '8 Feb'), title)).toBeVisible();
      expect(await savedItems(page, title)).toMatchObject([{ date: '2027-02-08', labelIds: ['mackenzie'] }]);
    }
  });

  test('plans Carols for two campuses on different dates', async ({ page }) => {
    await openWith(page);
    await openPanel(page, 'Filters');
    await tick(page, 'Projects', 'Carols');
    await closePanel(page, 'Filters');

    const titles = ['Invite', 'Reminder', 'This weekend'];
    await addToCell(page, 'Mackenzie', '8 Feb', titles);
    await addToCell(page, 'Ormeau', '15 Feb', titles);

    for (const title of titles) {
      const saved = await savedItems(page, title);
      expect(saved).toHaveLength(2);
      expect(saved).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ date: '2027-02-08', labelIds: ['mackenzie'], projectIds: ['carols'] }),
          expect.objectContaining({ date: '2027-02-15', labelIds: ['ormeau'], projectIds: ['carols'] }),
        ]),
      );
    }
  });

  test('keeps a Thursday post on a Thursday when dragged @mouse', async ({ page }) => {
    await openWith(page, { Post: { date: THURSDAY, labelIds: ['mackenzie'] } });

    await drag(page, card(row(page, 'Mackenzie'), 'Post'), cell(page, 'Mackenzie', '15 Feb'));
    await expect(card(cell(page, 'Mackenzie', '15 Feb'), 'Post')).toBeVisible();
    expect(await savedItems(page, 'Post')).toMatchObject([{ date: '2027-02-18' }]);

    await page.getByRole('button', { name: 'month', exact: true }).click();
    await drag(page, card(row(page, 'Mackenzie'), 'Post'), cell(page, 'Mackenzie', '1 Mar'));
    await expect(card(cell(page, 'Mackenzie', '1 Mar'), 'Post')).toBeVisible();
    // The third Thursday in February becomes the third Thursday in March.
    expect(await savedItems(page, 'Post')).toMatchObject([{ date: '2027-03-18' }]);
  });

  test('colours every email the same, by its channel', async ({ page }) => {
    await openWith(page, {
      'Weekly email': { date: THURSDAY, labelIds: ['mackenzie', 'email'] },
      'Appeal email': { date: THURSDAY, labelIds: ['logan', 'email'] },
      Unlabelled: { date: THURSDAY, labelIds: ['logan'] },
    });
    await page.getByRole('combobox', { name: 'Colour' }).selectOption('Channels');

    for (const title of ['Weekly email', 'Appeal email']) {
      await expect(card(page, title)).toHaveAttribute('data-colour', 'blue');
      await expect(card(page, title)).toHaveAttribute('title', 'Email');
    }
    await expect(card(page, 'Unlabelled')).not.toHaveAttribute('data-colour');
  });

  test('saves a view and reopens it in one tap', async ({ page }) => {
    await openWith(page, {
      'Mackenzie post': { date: THURSDAY, labelIds: ['mackenzie', 'facebook'] },
      'Ormeau post': { date: THURSDAY, labelIds: ['ormeau', 'facebook'] },
      'Mackenzie email': { date: THURSDAY, labelIds: ['mackenzie', 'email'] },
    });
    await openPanel(page, 'Filters');
    await tick(page, 'Campuses', 'Mackenzie');
    await tick(page, 'Channels', 'Facebook');
    await page.getByRole('button', { name: 'Save view', exact: true }).click();
    // The box for its name is ready to type in.
    await page.keyboard.type('Mackenzie Facebook');
    await page.keyboard.press('Enter');

    await openPanel(page, 'Menu');
    await page.getByRole('button', { name: 'Workspace', exact: true }).click();
    await expect(card(page, 'Ormeau post')).toHaveCount(1);

    await openPanel(page, 'Menu');
    await page.getByRole('button', { name: 'Mackenzie Facebook', exact: true }).click();
    await expect(card(page, 'Mackenzie post')).toHaveCount(1);
    await expect(card(page, 'Ormeau post')).toHaveCount(0);
    await expect(card(page, 'Mackenzie email')).toHaveCount(0);
  });
});

test('moves a shared post for one campus only when asked @mouse', async ({ page }) => {
  await openWith(page, { Shared: { date: THURSDAY, labelIds: ['mackenzie', 'ormeau'] } });
  await drag(page, card(row(page, 'Mackenzie'), 'Shared'), cell(page, 'Mackenzie', '15 Feb'));
  await expect(card(cell(page, 'Ormeau', '15 Feb'), 'Shared')).toBeVisible();

  await page.getByRole('button', { name: 'Just Mackenzie?' }).click();
  await expect(card(cell(page, 'Ormeau', '8 Feb'), 'Shared')).toBeVisible();
  await expect(card(cell(page, 'Mackenzie', '15 Feb'), 'Shared')).toBeVisible();
  await expect(card(page, 'Shared')).toHaveCount(2);
});

test('gives an inbox item a date and a campus when dragged to the grid @mouse', async ({ page }) => {
  await openWith(page, { Idea: {} });
  await openPanel(page, 'Inbox');
  await drag(page, card(page, 'Idea'), cell(page, 'Logan', '8 Feb'));

  await expect(card(cell(page, 'Logan', '8 Feb'), 'Idea')).toBeVisible();
  expect(await savedItems(page, 'Idea')).toMatchObject([{ date: '2027-02-08', labelIds: ['logan'] }]);
});

test('keeps changes after a reload', async ({ page }) => {
  await openWith(page);
  await addToCell(page, 'Logan', '8 Feb', ['Youth night']);
  await page.reload();
  await expect(card(cell(page, 'Logan', '8 Feb'), 'Youth night')).toBeVisible();
});

test('stops, and changes nothing, when the saved plan can’t be read', async ({ page }) => {
  const damaged = '{"schemaVersion":1,"items":';
  await openWithSaved(page, { [PLAN_KEY]: damaged });
  await expect(page.getByRole('heading', { name: 'Your plan couldn’t be opened' })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), PLAN_KEY)).toBe(damaged);
});

test('leaves the first Cadence’s saved data alone', async ({ page }) => {
  const old = { cadence: 'main plan', 'cadence.beta.plan': 'beta plan' };
  await openWithSaved(page, old);
  await addToCell(page, 'Logan', '8 Feb', ['Youth night']);
  const kept = await page.evaluate(
    (keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])),
    Object.keys(old),
  );
  expect(kept).toEqual(old);
});

test('pulls a sub-item out onto the grid, and puts it back inside @mouse', async ({ page }) => {
  await openWith(page, {
    Email: { date: THURSDAY, labelIds: ['mackenzie'] },
    Section: { parentId: 'Email', labelIds: ['mackenzie'] },
  });
  await page.getByRole('button', { name: '1 inside' }).click();
  await drag(page, page.getByRole('button', { name: 'Section' }), cell(page, 'Ormeau', '15 Feb'));
  await expect(card(cell(page, 'Ormeau', '15 Feb'), 'Section')).toBeVisible();
  expect(await savedItems(page, 'Section')).toMatchObject([
    { parentId: null, date: '2027-02-18', labelIds: ['ormeau'] },
  ]);

  await page.getByRole('button', { name: 'Section' }).click();
  await page.getByRole('combobox', { name: 'Inside' }).selectOption('Email');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: '1 inside' })).toBeVisible();
});

test('won’t save an event without a time', async ({ page }) => {
  await openWith(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Event', exact: true }).click();
  await page.keyboard.type('Carols night');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('An event needs a date and a time.');

  await page.getByLabel('Time').fill('18:00');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(card(row(page, 'Unassigned'), 'Carols night')).toContainText('Wed 10 Feb, 6 pm');
});

test('duplicates an item and opens the copy', async ({ page }) => {
  await openWith(page, { Post: { date: THURSDAY, labelIds: ['mackenzie'] } });
  await card(page, 'Post').getByRole('button').click();
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await page.getByRole('textbox', { name: 'Title' }).fill('Second post');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(card(row(page, 'Mackenzie'), 'Post')).toHaveCount(2);
});

test('keeps the date in view when the scale changes, and comes back to today', async ({ page }) => {
  await openWith(page);
  await page.getByRole('button', { name: 'Feb 2027' }).click();
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: '17', exact: true }).click();
  await expect(cell(page, 'Mackenzie', '15 Mar')).toBeInViewport();
  for (const scale of ['month', 'year', 'week']) {
    await page.getByRole('button', { name: scale, exact: true }).click();
  }
  await expect(cell(page, 'Mackenzie', '15 Mar')).toBeInViewport();
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(cell(page, 'Mackenzie', '8 Feb')).toBeInViewport();
});
