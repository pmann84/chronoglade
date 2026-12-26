import { expect, test, type Page } from '@playwright/test';

const range = (page: Page) => page.locator('.cg-range');
const stage = (page: Page) => page.getByRole('application');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(stage(page)).toBeVisible();
});

test('zooms with the buttons and goes back to everything', async ({ page }) => {
  const everything = await range(page).textContent();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(range(page)).not.toHaveText(everything!);
  await page.getByRole('button', { name: 'Show the whole timeline' }).click();
  await expect(range(page)).toHaveText(everything!);
});

test('moves through events with the keyboard and opens one', async ({ page }) => {
  await stage(page).focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(/^The Two Trees.*1 of \d+$/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(/2 of \d+$/);
  await page.keyboard.press('Enter');
  await expect(page.locator('footer')).toContainText('The Elves awake');
  await page.keyboard.press('Escape');
  await expect(stage(page)).toBeFocused();
});

test('drags along the direction of time without opening an event', async ({ page }) => {
  for (const direction of ['horizontal', 'vertical']) {
    await page.getByLabel('Direction').selectOption(direction);
    await expect(page.locator('.chronoglade')).toHaveAttribute('data-direction', direction);
    await page.getByRole('button', { name: 'Zoom in' }).click();
    // Wait for the zoom to settle before reading where the timeline is.
    await page.waitForTimeout(400);
    const before = await range(page).textContent();
    const box = (await stage(page).boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 150, y + 150, { steps: 5 });
    await page.mouse.up();
    await expect(range(page)).not.toHaveText(before!);
    await expect(page.locator('footer')).toContainText('Drag to move');
  }
});

test('zooms where the wheel is used', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no wheel');
  const before = await range(page).textContent();
  await stage(page).hover();
  await page.mouse.wheel(0, -400);
  await expect(range(page)).not.toHaveText(before!);
});

test('pinches to zoom', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  const before = await range(page).textContent();
  const box = (await stage(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const touch = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove', gap: number) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [
        { x, y: y - gap, id: 0 },
        { x, y: y + gap, id: 1 },
      ],
    });
  await send('touchStart', 40);
  for (const gap of [60, 90, 130]) await send('touchMove', gap);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(range(page)).not.toHaveText(before!);
});

test('opens an event with a click or tap', async ({ page }) => {
  const card = page.locator('.cg-card:visible').first();
  const title = await card.locator('.cg-title').textContent();
  await card.click();
  await expect(page.locator('footer')).toContainText(title!);
});

test('works in a plain page without React', async ({ page }) => {
  await page.goto('/plain/');
  await expect(page.locator('.cg-event')).toHaveCount(5);
});

test('keeps the selected event on screen while zooming in to its day', async ({ page }) => {
  await stage(page).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('+');
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.cg-event:focus .cg-card')).toBeInViewport();
  await expect(range(page)).toContainText('1050 YT');
});
