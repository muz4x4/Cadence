import { expect, test } from '@playwright/test';
import {
  addToCell,
  card,
  cell,
  closePanel,
  drag,
  edge,
  openItem,
  openPanel,
  openWith,
  row,
  savedItems,
  THURSDAY,
  titlesIn,
} from './cadence';

// Tests marked @mouse drag cards, so they run at laptop size only.

test.describe('items that run over several days', () => {
  const MACKENZIE = { labelIds: ['mackenzie'] };

  test('are one bar, in line with the columns they touch', async ({ page }) => {
    await openWith(page, {
      Signs: { date: THURSDAY, endDate: '2027-02-16', ...MACKENZIE },
      Post: { date: '2027-02-16', ...MACKENZIE },
    });
    const signs = card(row(page, 'Mackenzie'), 'Signs');
    await expect(signs).toHaveCount(1);
    const [bar, first, second, post] = await Promise.all(
      [signs, cell(page, 'Mackenzie', '8 Feb'), cell(page, 'Mackenzie', '15 Feb'), card(page, 'Post')].map(
        async (locator) => (await locator.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 },
      ),
    );
    if (!bar || !first || !second || !post) throw new Error('Something isn’t drawn');
    expect(bar.x).toBeGreaterThanOrEqual(first.x);
    expect(bar.x).toBeLessThan(first.x + 20);
    expect(bar.x + bar.width).toBeGreaterThan(second.x + second.width - 20);
    // The second week's own card is in its own column, below the bar.
    await expect(card(cell(page, 'Mackenzie', '15 Feb'), 'Post')).toBeVisible();
    expect(post.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  });

  test('move with both their dates @mouse', async ({ page }) => {
    await openWith(page, { Signs: { date: THURSDAY, endDate: '2027-02-13', ...MACKENZIE } });
    await page.getByRole('button', { name: 'day', exact: true }).click();
    // Taken hold of in the middle, on Friday, and dropped on Saturday.
    await drag(page, card(page, 'Signs'), cell(page, 'Mackenzie', '13 Feb'));
    const [signs] = await savedItems(page, 'Signs');
    expect(signs).toMatchObject({ date: '2027-02-12', endDate: '2027-02-14' });
  });

  test('stretch and shrink from either end, never under a day @mouse', async ({ page }) => {
    await openWith(page, { Signs: { date: THURSDAY, ...MACKENZIE } });
    const signs = card(row(page, 'Mackenzie'), 'Signs');
    await drag(page, edge(signs, 'end'), cell(page, 'Mackenzie', '15 Feb'));
    expect(await savedItems(page, 'Signs')).toMatchObject([{ date: THURSDAY, endDate: '2027-02-18' }]);
    await drag(page, edge(signs, 'start'), cell(page, 'Mackenzie', '15 Feb'));
    expect(await savedItems(page, 'Signs')).toMatchObject([{ date: '2027-02-18', endDate: null }]);
    await drag(page, edge(signs, 'end'), cell(page, 'Mackenzie', '8 Feb'));
    expect(await savedItems(page, 'Signs')).toMatchObject([{ date: '2027-02-18', endDate: null }]);
  });

  test('open when tapped at the very edge', async ({ page }) => {
    await openWith(page, { Signs: { date: THURSDAY, ...MACKENZIE } });
    await edge(card(page, 'Signs'), 'start').click();
    await expect(page.getByRole('dialog', { name: 'Item' })).toBeVisible();
  });

  test('stretch for one campus only when asked @mouse', async ({ page }) => {
    await openWith(page, { Signs: { date: THURSDAY, labelIds: ['mackenzie', 'ormeau'] } });
    await drag(page, edge(card(row(page, 'Mackenzie'), 'Signs'), 'end'), cell(page, 'Mackenzie', '15 Feb'));
    await page.getByRole('button', { name: 'Just Mackenzie?' }).click();
    const saved = await savedItems(page, 'Signs');
    expect(saved).toHaveLength(2);
    expect(saved).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ endDate: null, labelIds: ['ormeau'] }),
        expect.objectContaining({ endDate: '2027-02-18', labelIds: ['mackenzie'] }),
      ]),
    );
  });
});

test.describe('sub-items', () => {
  const items = {
    Email: { date: THURSDAY, labelIds: ['mackenzie'] },
    Section: { parentId: 'Email' },
    Banner: { parentId: 'Email' },
    Other: { date: '2027-02-18', labelIds: ['mackenzie'] },
    Kids: { parentId: 'Other' },
    Youth: { parentId: 'Other' },
    Signs: { date: THURSDAY, endDate: '2027-02-16', labelIds: ['ormeau'] },
    Idea: {},
  };

  for (const target of ['Other', 'Signs', 'Idea']) {
    test(`open the item they are dropped on, showing them all: ${target} @mouse`, async ({ page }) => {
      await openWith(page, items);
      await card(page, 'Email').getByRole('button', { name: '2 sub-items' }).click();
      await drag(page, page.getByRole('button', { name: 'Section' }), card(page, target));

      const filled = card(page, target);
      const inside = { Other: ['Kids', 'Youth'], Signs: [], Idea: [] }[target] ?? [];
      for (const title of [...inside, 'Section']) {
        await expect(filled.getByRole('button', { name: title, exact: true })).toBeVisible();
      }
      // The one it left stays open too.
      await expect(card(page, 'Email').getByRole('button', { name: 'Banner' })).toBeVisible();

      // An item she has closed opens again for the next one.
      await filled.getByRole('button', { name: /sub-item/ }).click();
      await drag(page, page.getByRole('button', { name: 'Banner' }), filled);
      await expect(filled.getByRole('button', { name: 'Section' })).toBeVisible();
      await expect(filled.getByRole('button', { name: 'Banner' })).toBeVisible();
    });
  }

  test('go where they are dropped among the others @mouse', async ({ page }) => {
    await openWith(page, items);
    for (const title of ['Email', 'Other']) {
      await card(page, title).getByRole('button', { name: '2 sub-items' }).click();
    }
    const other = card(page, 'Other');
    await drag(
      page,
      page.getByRole('button', { name: 'Section' }),
      other.getByRole('button', { name: 'Youth' }),
      {
        side: 'top',
      },
    );
    await expect
      .poll(() => titlesIn(cell(page, 'Mackenzie', '15 Feb')))
      .toEqual(['Other', '3 sub-items', 'Kids', 'Section', 'Youth']);
  });
});

test.describe('undo and redo', () => {
  const Post = { date: THURSDAY, labelIds: ['mackenzie'] };

  test('work from the keyboard and the buttons', async ({ page }) => {
    await openWith(page);
    await addToCell(page, 'Mackenzie', '8 Feb', ['One', 'Two']);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(card(page, 'Two')).toHaveCount(0);
    await expect(card(page, 'One')).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(card(page, 'Two')).toHaveCount(1);

    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(card(page, 'One')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(card(page, 'One')).toHaveCount(1);
    expect(await savedItems(page, 'One')).toHaveLength(1);
  });

  test('leave the plan alone while she is typing', async ({ page }) => {
    await openWith(page);
    await addToCell(page, 'Mackenzie', '8 Feb', ['One']);
    await page.getByRole('button', { name: 'Add to Mackenzie, 8 Feb', exact: true }).click();
    await page.keyboard.type('Two');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(card(page, 'One')).toHaveCount(1);
  });

  test('withdraw the offer to separate a shared item @mouse', async ({ page }) => {
    await openWith(page, { Shared: { date: THURSDAY, labelIds: ['mackenzie', 'ormeau'] } });
    await drag(page, card(row(page, 'Mackenzie'), 'Shared'), cell(page, 'Mackenzie', '15 Feb'));
    await expect(page.getByRole('button', { name: 'Just Mackenzie?' })).toBeVisible();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.getByRole('button', { name: 'Just Mackenzie?' })).toHaveCount(0);
    expect(await savedItems(page, 'Shared')).toMatchObject([{ date: THURSDAY }]);
  });

  test('put back a move @mouse', async ({ page }) => {
    await openWith(page, { Post });
    await drag(page, card(page, 'Post'), cell(page, 'Logan', '15 Feb'));
    expect(await savedItems(page, 'Post')).toMatchObject([{ date: '2027-02-18', labelIds: ['logan'] }]);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await savedItems(page, 'Post')).toMatchObject([Post]);
  });
});

test('puts cards in her own order within a cell, without changing their dates @mouse', async ({ page }) => {
  const labelIds = ['mackenzie'];
  await openWith(page, {
    Monday: { date: '2027-02-08', labelIds },
    Tuesday: { date: '2027-02-09', labelIds },
    Friday: { date: '2027-02-12', labelIds },
  });
  const week = cell(page, 'Mackenzie', '8 Feb');
  expect(await titlesIn(week)).toEqual(['Monday', 'Tuesday', 'Friday']);
  await drag(page, card(week, 'Friday'), card(week, 'Monday'), { side: 'top' });
  await expect.poll(() => titlesIn(week)).toEqual(['Friday', 'Monday', 'Tuesday']);
  expect(await savedItems(page, 'Friday')).toMatchObject([{ date: '2027-02-12' }]);
});

test('puts ideas in her own order in the inbox @mouse', async ({ page }) => {
  await openWith(page, { One: {}, Two: {}, Three: {} });
  const inbox = page.getByRole('complementary', { name: 'Inbox' });
  expect(await titlesIn(inbox)).toEqual(['Three', 'Two', 'One']);
  await drag(page, card(inbox, 'Three'), card(inbox, 'One'), { side: 'bottom' });
  await expect.poll(() => titlesIn(inbox)).toEqual(['Two', 'One', 'Three']);
});

test.describe('an item’s window', () => {
  test('names the label groups, and opens one at a time', async ({ page }) => {
    await openWith(page, { Post: { date: THURSDAY, labelIds: ['mackenzie'] } });
    await openItem(page, 'Post');
    const labels = page.getByRole('dialog').getByRole('region', { name: 'Labels' });
    await expect(labels.getByRole('button', { name: 'Remove Mackenzie' })).toBeVisible();
    await expect(labels.getByRole('button', { name: 'Facebook' })).toHaveCount(0);

    await labels.getByRole('button', { name: 'Channels', exact: true }).click();
    await labels.getByRole('button', { name: 'Facebook', exact: true }).click();
    await labels.getByRole('button', { name: /^Campuses/ }).click();
    await expect(labels.getByRole('group', { name: 'Channels' })).toHaveCount(0);
    await labels.getByRole('button', { name: 'New label' }).click();
    await page.keyboard.type('City');
    await page.keyboard.press('Enter');
    await labels.getByRole('button', { name: 'Remove Mackenzie' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(card(row(page, 'City'), 'Post')).toBeVisible();
    await expect(card(row(page, 'Mackenzie'), 'Post')).toHaveCount(0);
  });

  test('keeps the end while a new start date is typed', async ({ page }) => {
    await openWith(page, {
      Camp: { date: THURSDAY, endDate: '2027-02-14', time: '09:00', endTime: '15:00' },
    });
    await openItem(page, 'Camp');
    const date = page.getByRole('dialog').getByLabel('Date', { exact: true });
    // A date box is empty until the whole date has been typed.
    await date.fill('');
    await date.fill('2027-02-12');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    expect(await savedItems(page, 'Camp')).toMatchObject([
      { date: '2027-02-12', endDate: '2027-02-14', endTime: '15:00' },
    ]);
  });

  test('adds an end only when asked', async ({ page }) => {
    await openWith(page, { Lunch: { date: THURSDAY, time: '12:00' } });
    await openItem(page, 'Lunch');
    await expect(page.getByLabel('End date')).toHaveCount(0);
    await page.getByRole('button', { name: 'End', exact: true }).click();
    await page.getByLabel('End time').fill('14:00');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(card(page, 'Lunch')).toContainText('12 pm – 2 pm');
    expect(await savedItems(page, 'Lunch')).toMatchObject([{ endDate: null, endTime: '14:00' }]);
  });

  test('archives an item, and Settings brings it back', async ({ page }) => {
    await openWith(page, { Post: { date: THURSDAY, labelIds: ['mackenzie'] } });
    await openItem(page, 'Post');
    await page.getByRole('button', { name: 'Remove Post' }).click();
    await page.getByRole('button', { name: 'Archive', exact: true }).click();
    await expect(card(page, 'Post')).toHaveCount(0);

    await openPanel(page, 'Menu');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Bring back Post' }).click();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await closePanel(page, 'Menu');
    await expect(card(row(page, 'Mackenzie'), 'Post')).toBeVisible();
  });
});
