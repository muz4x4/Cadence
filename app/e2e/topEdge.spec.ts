import { expect, test } from '@playwright/test';
import { openPanel, openWith } from './cadence';

test('the top edge has what iOS needs to leave out its blur, and nobody sees or feels it', async ({
  page,
}) => {
  await openWith(page);
  const edge = page.locator('.top-edge');
  await expect(edge).toBeHidden();
  // No engine here can pretend to be on the Home Screen, so the rules for it are made to count everywhere.
  await page.evaluate(() => {
    for (const rule of [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]))
      if (rule instanceof CSSMediaRule && rule.media.mediaText.includes('standalone'))
        rule.media.mediaText = 'all';
  });
  await expect(edge).toBeVisible();
  const width = page.viewportSize()?.width;
  expect(await edge.boundingBox()).toEqual({ x: 0, y: 0, width, height: 12 });
  await expect(edge).toHaveCSS('position', 'fixed');
  await expect(edge).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(edge).toHaveCSS('background-clip', 'text');
  // In front of an open panel too, though a tap goes through it.
  await openPanel(page, 'Menu');
  const found = await edge.evaluate((part) => {
    const at = () => document.elementFromPoint(innerWidth / 2, 4) === part;
    const isTapped = at();
    part.style.pointerEvents = 'auto';
    return { isTapped, isInFront: at() };
  });
  expect(found).toEqual({ isTapped: false, isInFront: true });
});
