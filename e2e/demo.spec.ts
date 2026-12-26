import { expect, test, type Page } from '@playwright/test';

const range = (page: Page) => page.locator('.cg-range');
/** Where everything is along the line, which changes with every move and zoom. */
const places = (page: Page) =>
  page.locator('.cg-dot').evaluateAll((dots) => dots.map((dot) => dot.getAttribute('style')));
const stage = (page: Page) => page.getByRole('application');

/** On a phone, the choices are behind a button that shows the current timeline. */
async function choose(page: Page, label: 'Timeline' | 'Direction', value: string) {
  const list = page.getByRole('combobox', { name: label });
  if (!(await list.isVisible())) await page.locator('header button').click();
  await list.selectOption(value);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(stage(page)).toBeVisible();
});

test('zooms with the buttons and goes back to everything', async ({ page }) => {
  const everything = await places(page);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(() => places(page)).not.toEqual(everything);
  await page.getByRole('button', { name: 'Show everything' }).click();
  await expect.poll(() => places(page)).toEqual(everything);
});

test('counts every press when zooming quickly', async ({ page }) => {
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  for (let i = 0; i < 4; i++) {
    await zoomIn.click();
    await page.waitForTimeout(400);
  }
  const slowly = await places(page);
  await page.getByRole('button', { name: 'Show everything' }).click();
  await page.waitForTimeout(400);
  await zoomIn.evaluate((button: HTMLElement) => {
    for (let i = 0; i < 4; i++) button.click();
  });
  await expect.poll(() => places(page)).toEqual(slowly);
});

test('moves through events with the keyboard and opens one', async ({ page }) => {
  await stage(page).focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(/^The Music.*1 of \d+$/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(/2 of \d+$/);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(page.locator('footer')).toContainText('The Music of the Ainur');
  await page.keyboard.press('Escape');
  await expect(stage(page)).toBeFocused();
});

test('drags along the direction of time without opening an event', async ({ page }) => {
  for (const direction of ['horizontal', 'vertical']) {
    await choose(page, 'Direction', direction);
    await expect(page.locator('.chronoglade')).toHaveAttribute('data-direction', direction);
    // Start in the middle, because the last drag may have gone as far as it can.
    await page.getByRole('button', { name: 'Show everything' }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Zoom in' }).click();
    // Wait for the zoom to settle before reading where the timeline is.
    await page.waitForTimeout(400);
    const before = await places(page);
    const box = (await stage(page).boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 150, y - 150, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => places(page)).not.toEqual(before);
    await expect(page.locator('footer')).toContainText('Drag to move');
  }
});

test('zooms where the wheel is used', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no wheel');
  const before = await places(page);
  await stage(page).hover();
  await page.mouse.wheel(0, -400);
  await expect.poll(() => places(page)).not.toEqual(before);
});

test('pinches to zoom', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  const before = await places(page);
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
  await expect.poll(() => places(page)).not.toEqual(before);
});

test('opens an event with a click or tap', async ({ page }) => {
  const card = page.locator('.cg-event:not(.cg-merged) .cg-card').first();
  const title = await card.locator('.cg-title').textContent();
  await card.click();
  await expect(page.locator('footer')).toContainText(title!);
});

test('works in a plain page without React', async ({ page }) => {
  await page.goto('/plain/');
  await expect(page.locator('.cg-event')).toHaveCount(5);
});

test('keeps the selected event on screen while zooming in to its day', async ({ page }) => {
  // Each zoom then happens at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // This one keeps its own card on any size of screen, whichever fonts are installed.
  const card = page.locator('.cg-event', { hasText: 'Sauron forges the One Ring' });
  await card.locator('.cg-card').click();
  await expect(card).toBeFocused();
  const day = /\d+ \S+ 1600 SA/;
  for (let i = 0; i < 60 && !day.test((await range(page).textContent())!); i++) {
    await page.keyboard.press('+');
  }
  await expect(card).toBeFocused();
  await expect(card.locator('.cg-card')).toBeInViewport();
  await expect(range(page)).toHaveText(day);
});

test('leaves a card where it is when it is selected', async ({ page }) => {
  for (const card of await page.locator('.cg-event:not(.cg-merged) .cg-card').all()) {
    const before = await card.boundingBox();
    const stageBox = (await stage(page).boundingBox())!;
    // One that runs off the end is brought into view, which is meant to move it.
    if (before!.x + before!.width > stageBox.x + stageBox.width) continue;
    if (before!.y + before!.height > stageBox.y + stageBox.height) continue;
    await card.click({ position: { x: 5, y: 5 } });
    expect(await card.boundingBox()).toEqual(before);
  }
});

test('opens merged cards inside each other and comes back', async ({ page }) => {
  // It has enough events for merged cards inside merged cards on any size of screen.
  await choose(page, 'Timeline', 'stress-test');
  const merged = page.locator('.cg-merged .cg-card');
  const top = await range(page).textContent();
  await merged.last().click();
  const trail = page.getByRole('navigation', { name: 'Focused view' });
  await expect(trail.getByRole('listitem')).toHaveCount(2);
  const second = await range(page).textContent();
  await merged.first().click();
  await expect(trail.getByRole('listitem')).toHaveCount(3);

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(trail.getByRole('listitem')).toHaveCount(2);
  await expect(range(page)).toHaveText(second!);
  await merged.first().click();
  await page.getByRole('button', { name: 'Back to top' }).click();
  await expect(trail).toBeHidden();
  await expect(range(page)).toHaveText(top!);
});

test('goes in and out of a merged card with the keyboard', async ({ page }) => {
  await choose(page, 'Timeline', 'stress-test');
  await stage(page).focus();
  await page.keyboard.press('Home');
  while (!(await page.locator('.cg-merged:focus').count())) await page.keyboard.press('ArrowRight');
  const name = await page.locator('.cg-event:focus').getAttribute('aria-label');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('navigation', { name: 'Focused view' })).toBeVisible();
  await expect(stage(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(name!);
});

test('every event can be reached by opening merged cards', async ({ page }) => {
  await choose(page, 'Timeline', 'stress-test');
  // Always choosing the first merged card must end, not go round for ever.
  const merged = page.locator('.cg-merged .cg-card');
  let depth = 0;
  while ((await merged.count()) > 0) {
    await merged.first().click();
    expect(++depth).toBeLessThan(15);
  }
  expect(depth).toBeGreaterThan(1);
});

test('folds the choices away on a phone without moving the timeline', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'wider screens always show them');
  const button = page.getByRole('button', { name: 'Middle-earth' });
  const direction = page.getByRole('combobox', { name: 'Direction' });
  const before = await stage(page).boundingBox();
  expect(before!.y).toBeLessThan(60);
  await expect(direction).toBeHidden();

  await button.click();
  await expect(direction).toBeVisible();
  // Checks that no card covers the lists.
  await page.getByRole('combobox', { name: 'Timeline' }).click({ trial: true, timeout: 3000 });
  expect(await stage(page).boundingBox()).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(direction).toBeHidden();
  await expect(button).toBeFocused();

  await button.click();
  await direction.selectOption('horizontal');
  await expect(direction).toBeHidden();
  await expect(button).toBeFocused();

  await button.click();
  const { x, y, width, height } = before!;
  await page.mouse.click(x + width / 2, y + height - 5);
  await expect(direction).toBeHidden();
});
