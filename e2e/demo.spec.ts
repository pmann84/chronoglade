import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';

const range = (page: Page) => page.locator('.cg-range');
/** Where everything is along the line, which changes with every move and zoom. */
const places = (page: Page) =>
  page.locator('.cg-dot').evaluateAll((dots) => dots.map((dot) => dot.getAttribute('style')));
const stage = (page: Page) => page.getByRole('application');
const details = (page: Page) => page.getByRole('region', { name: 'Event details' });

/** On a phone, the choices are behind a button that shows the current timeline. */
async function choose(page: Page, label: 'Timeline' | 'Direction' | 'Layout', value: string) {
  const list = page.getByRole('combobox', { name: label });
  if (!(await list.isVisible())) await page.locator('.chooser').click();
  await list.selectOption(value);
}

/** Shows events by themselves, or periods. */
const view = (page: Page, name: 'Periods' | 'Events') =>
  page.getByRole('button', { name, exact: true });

/** What an open event says. On wide screens its pane is always there, so only this comes and goes. */
const article = (page: Page) => details(page).locator('.cg-details-body');

/** Opens a merged card. Tapping the event that it leads with would open that event instead. */
async function openCard(card: Locator) {
  const strip = card.locator('.cg-more');
  await ((await strip.isVisible()) ? strip : card).click();
  // The new cards are drawn in the next frame.
  await card
    .page()
    .evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
}

/** The merged cards that are wholly on screen. Some hang over the edge of it. */
async function mergedInView(page: Page): Promise<Locator[]> {
  const inside = (await stage(page).boundingBox())!;
  const found: Locator[] = [];
  for (const card of await page.locator('.cg-merged .cg-card').all()) {
    const { x, y, width, height } = (await card.boundingBox())!;
    const [right, bottom] = [x + width - inside.x, y + height - inside.y];
    if (x < inside.x || y < inside.y) continue;
    if (right <= inside.width && bottom <= inside.height) found.push(card);
  }
  return found;
}

/** Opens merged cards until every event in view has its own card. A phone may start with none. */
async function openMerged(page: Page) {
  // Otherwise the cards are still moving when the next one is opened.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (let depth = 0; ; depth++) {
    const [first] = await mergedInView(page);
    if (!first) break;
    expect(depth).toBeLessThan(10);
    await openCard(first);
  }
}

test.beforeEach(async ({ page }) => {
  // The tests shouldn't depend on another site, or load its pictures every time.
  await page.route('https://*.wikimedia.org/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"/>',
    }),
  );
  await page.goto('/');
  await expect(stage(page)).toHaveAccessibleName(/^Ancient Egypt,/);
  // The demo opens on Egypt. Most tests use this one, which has breaks and its own calendar.
  await choose(page, 'Timeline', 'middle-earth');
  await expect(stage(page)).toHaveAccessibleName(/^The history of Middle-earth,/);
});

test('zooms with the buttons and goes back to everything', async ({ page }) => {
  const everything = await places(page);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(() => places(page)).not.toEqual(everything);
  await page.getByRole('button', { name: 'Fit everything' }).click();
  await expect.poll(() => places(page)).toEqual(everything);
});

test('counts every press when zooming quickly', async ({ page }) => {
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  for (let i = 0; i < 4; i++) {
    await zoomIn.click();
    await page.waitForTimeout(400);
  }
  const slowly = await places(page);
  await page.getByRole('button', { name: 'Fit everything' }).click();
  await page.waitForTimeout(400);
  await zoomIn.evaluate((button: HTMLElement) => {
    for (let i = 0; i < 4; i++) button.click();
  });
  await expect.poll(() => places(page)).toEqual(slowly);
});

test('shortens empty time to a break in the line', async ({ page }) => {
  const breaks = page.locator('.cg-break');
  await expect(breaks.first()).toBeVisible();
  // Dates inside a break get no marks, however far in it zooms.
  await stage(page).focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 12; i++) await page.keyboard.press('+');
  await page.waitForTimeout(400);
  expect(await page.locator('.cg-tick').count()).toBeLessThan(60);
  await page.getByRole('button', { name: 'Fit everything' }).click();
  await choose(page, 'Timeline', 'world-war-2');
  await expect(breaks).toHaveCount(0);
});

test('keeps events after a break off the card before it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The first break is between the years 1 and 1050 of the Trees.
  await openCard(page.locator('.cg-chapter', { hasText: 'Years of the Trees' }));
  await expect(page.getByRole('button', { name: /, 1 YT(,| – 1 YT)/ }).first()).toBeAttached();
  await expect(page.getByRole('button', { name: /, 1 YT – 1\d{3} YT/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /, 1050 YT/ })).toHaveCount(1);
});

test('finishes a move when something interrupts it', async ({ page }) => {
  const everything = await places(page);
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  for (let i = 0; i < 3; i++) await zoomIn.click();
  await expect.poll(() => places(page)).not.toEqual(everything);
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
    press('[aria-label="Fit everything"]');
    press('.cg-switch');
    press('.cg-switch');
  });
  await expect.poll(() => places(page)).toEqual(everything);
});

test('moves through events with the keyboard and opens one', async ({ page }) => {
  // Down a phone there is one column of cards, and this event is in a merged one.
  await choose(page, 'Direction', 'horizontal');
  await stage(page).focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(/^The Music.*1 of \d+$/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(/2 of \d+$/);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(details(page).getByRole('heading')).toHaveText('The Music of the Ainur');
  await expect(details(page).getByRole('heading')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(article(page)).toBeHidden();
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(/^The Music/);
  await page.keyboard.press('Escape');
  await expect(stage(page)).toBeFocused();
});

test('drags along the direction of time without opening an event', async ({ page }) => {
  for (const direction of ['horizontal', 'vertical']) {
    await choose(page, 'Direction', direction);
    await expect(page.locator('.chronoglade')).toHaveAttribute('data-direction', direction);
    // Start in the middle, because the last drag may have gone as far as it can.
    await page.getByRole('button', { name: 'Fit everything' }).click();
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
    await expect(article(page)).toBeHidden();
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

test('drags with one finger after a pinch that ends off the timeline', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'needs a touch screen');
  const touch = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [number, number][]) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  // Zooming in splits this card, so it goes away under the second finger.
  const card = page.locator('.cg-merged .cg-card').last();
  const box = (await card.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const bar = (await page.locator('.cg-bar').boundingBox())!.y + 20;
  await send('touchStart', [x, y - 120]);
  await send('touchMove', [x, y - 130]);
  await send('touchMove', [x, y - 140]);
  await send('touchStart', [x, y - 140], [x, y]);
  for (const to of [y + 20, (y + bar) / 2, bar]) {
    await send('touchMove', [x, y - 160], [x, to]);
    await page.waitForTimeout(50);
  }
  await send('touchEnd');
  await page.waitForTimeout(400);

  const tops = () =>
    page
      .locator('.cg-event')
      .evaluateAll((events) =>
        Object.fromEntries(
          events.map((event) => [
            (event as HTMLElement).dataset['event']!,
            event.getBoundingClientRect().y,
          ]),
        ),
      );
  const before = await tops();
  await send('touchStart', [x, 300]);
  for (const by of [15, 30, 45]) await send('touchMove', [x, 300 - by]);
  await page.waitForTimeout(100);
  const after = await tops();
  await send('touchEnd');
  // Everything moves by the same amount. A zoom would move some events further than others.
  const moves = Object.keys(before)
    .filter((id) => id in after)
    .map((id) => Math.round(after[id]! - before[id]!));
  expect(moves.length).toBeGreaterThan(1);
  expect(new Set(moves)).toEqual(new Set([-45]));
});

test('opens an event with a click or tap', async ({ page }) => {
  await openMerged(page);
  const card = page.locator('.cg-event:not(.cg-merged) .cg-card').first();
  const title = await card.locator('.cg-title > span:not(.cg-mark)').textContent();
  await card.click();
  await expect(details(page).getByRole('heading')).toHaveText(title!);
});

test('works in a plain page without React', async ({ page }) => {
  await page.goto('/plain/');
  await expect(page.locator('.cg-event')).toHaveCount(5);
});

test('keeps the selected event on screen while zooming in to its day', async ({ page }) => {
  // Each zoom then happens at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Among groups, this event is in a merged card.
  await choose(page, 'Direction', 'horizontal');
  await view(page, 'Events').click();
  const card = page.locator('.cg-event', { hasText: 'Sauron forges the One Ring' });
  await card.locator('.cg-card').click();
  await page.keyboard.press('Escape');
  await expect(card).toBeFocused();
  const day = /\d+ \S+ 1600 SA/;
  for (let i = 0; i < 60 && !day.test((await range(page).textContent())!); i++) {
    await page.keyboard.press('+');
  }
  await expect(card).toBeFocused();
  await expect(card.locator('.cg-card')).toBeInViewport();
  await expect(range(page)).toHaveText(day);
});

test('leaves a card where it is when it is selected', async ({ page, isMobile }) => {
  // A details panel covers part of the timeline, and may move a card clear of it.
  if (isMobile) await openMerged(page);
  else await view(page, 'Events').click();
  const names = isMobile ? ['The Music'] : ['The Music', 'Sauron forges'];
  for (const name of names) {
    const card = page.locator('.cg-event', { hasText: name }).first();
    const before = await card.locator('.cg-card').boundingBox();
    await card.locator('.cg-title').click();
    await expect(article(page)).toBeVisible();
    expect(await card.locator('.cg-card').boundingBox()).toEqual(before);
    await page.keyboard.press('Escape');
  }
});

test('gives cards nearly the whole width down a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'wider screens have room on both sides of the line');
  const cards = page.locator('.cg-card');
  const boxes = await cards.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { left, width } = node.getBoundingClientRect();
      return { left, width };
    }),
  );
  expect(new Set(boxes.map(({ left }) => left)).size).toBe(1);
  const screen = (await stage(page).boundingBox())!;
  expect(boxes[0]!.width).toBeGreaterThan(screen.width * 0.6);
  expect(boxes[0]!.left + boxes[0]!.width).toBeLessThan(screen.x + screen.width);

  // Merged cards say how much is in them, and even events without dates come apart in the end.
  const merged = page.locator('.cg-merged .cg-card');
  await expect(merged.first().locator('.cg-more')).toHaveText('+ 2 more, Undated');
  await openMerged(page);
  await cards.first().click();
  await page.waitForTimeout(400);
  const card = (await page.locator('.cg-selected .cg-card').boundingBox())!;
  expect(card.y + card.height).toBeLessThanOrEqual((await details(page).boundingBox())!.y);
});

test('opens merged cards inside each other and comes back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // It has enough events for merged cards inside merged cards on any size of screen.
  await choose(page, 'Timeline', 'stress-test');
  const top = await range(page).textContent();
  await openCard((await mergedInView(page))[0]!);
  const trail = page.getByRole('navigation', { name: 'Focused view' });
  await expect(trail.getByRole('listitem')).toHaveCount(2);
  const second = await range(page).textContent();
  await openCard((await mergedInView(page))[0]!);
  await expect(trail.getByRole('listitem')).toHaveCount(3);

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(trail.getByRole('listitem')).toHaveCount(2);
  await expect(range(page)).toHaveText(second!);
  await openCard((await mergedInView(page))[0]!);
  await page.getByRole('button', { name: 'Back to top' }).click();
  await expect(trail).toBeHidden();
  await expect(range(page)).toHaveText(top!);
});

test('offers the way back to a merged card once it is off screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await choose(page, 'Timeline', 'stress-test');
  await openCard(page.locator('.cg-merged .cg-card').last());
  const opened = await range(page).textContent();
  await stage(page).focus();
  await page.keyboard.press('Home');
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeHidden();
  await page.getByRole('button', { name: /^Return to/ }).click();
  await expect(range(page)).toHaveText(opened!);
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeVisible();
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
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await choose(page, 'Timeline', 'stress-test');
  // Always choosing the first merged card must end, not go round for ever.
  let depth = 0;
  for (;;) {
    const [first] = await mergedInView(page);
    if (!first) break;
    await openCard(first);
    expect(++depth).toBeLessThan(15);
  }
  expect(depth).toBeGreaterThan(1);
});

test('folds the choices away on a phone without moving the timeline', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'wider screens always show them');
  const button = page.locator('header').getByRole('button', { name: 'Middle-earth' });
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

test('steps through events in the details panel, and keeps the card in sight', async ({ page }) => {
  // Among groups, this event is in a merged card.
  await view(page, 'Events').click();
  await page.locator('.cg-event', { hasText: 'Sauron forges' }).locator('.cg-card').click();
  const heading = details(page).getByRole('heading');
  await expect(heading).toHaveText('Sauron forges the One Ring');
  await page.getByRole('button', { name: 'Next event' }).click();
  await expect(heading).toHaveText('War of the Elves and Sauron begins');
  await page.getByRole('button', { name: 'Previous event' }).click();
  await expect(heading).toHaveText('Sauron forges the One Ring');
  await page.waitForTimeout(400);
  const card = (await page.locator('.cg-selected .cg-card').boundingBox())!;
  const panel = (await details(page).boundingBox())!;
  const clear = card.x + card.width <= panel.x || card.y + card.height <= panel.y;
  expect(clear).toBe(true);
});

test('makes the details bigger, and keeps the card in sight afterwards', async ({
  page,
  isMobile,
}) => {
  // Middle-earth has a pane beside it instead, on a wide screen.
  if (!isMobile) await choose(page, 'Timeline', 'world-war-2');
  await openMerged(page);
  await page.locator('.cg-event .cg-card').first().click();
  const usual = (await details(page).boundingBox())!;
  await page.getByRole('button', { name: 'Make details bigger' }).click();
  const area = (await stage(page).boundingBox())!;
  const big = (await details(page).boundingBox())!;
  expect(big.width).toBeGreaterThan(area.width * 0.9);
  expect(big.height).toBeGreaterThan(area.height * 0.9);
  await page.getByRole('button', { name: 'Next event' }).click();
  await page.getByRole('button', { name: 'Make details smaller' }).click();
  expect(await details(page).boundingBox()).toEqual(usual);
  await page.waitForTimeout(400);
  const card = (await page.locator('.cg-selected .cg-card').boundingBox())!;
  expect(card.x + card.width <= usual.x || card.y + card.height <= usual.y).toBe(true);
});

test('searches, and moves between the matches', async ({ page }) => {
  await stage(page).focus();
  await page.keyboard.press('/');
  const box = page.getByRole('searchbox');
  await expect(box).toBeFocused();
  await expect(page.locator('.cg-chapter').first()).toBeAttached();
  await box.fill('miriel');
  await expect(page.getByRole('search').getByRole('status')).toHaveText('1 match');
  // The periods give way to events while searching.
  await expect(page.locator('.cg-chapter')).toHaveCount(0);
  await expect(page.locator('.cg-event.cg-match')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('search').getByRole('status')).toHaveText('1 of 1');
  await expect(page.locator('.cg-event.cg-match.cg-selected')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(page.locator('.cg-event.cg-match')).toHaveCount(0);
  await expect(page.locator('.cg-chapter').first()).toBeAttached();
});

test('filters by tag', async ({ page }) => {
  const options = page.getByRole('region', { name: 'View options' });
  const button = page.getByRole('button', { name: /^View options/ });
  await button.click();
  await options.getByRole('button', { name: 'None of Peoples' }).click();
  await options.getByRole('checkbox', { name: 'Dwarves' }).check();
  await expect(stage(page)).toHaveAccessibleName(/, 10 events\./);
  await expect(button).toHaveAccessibleName('View options, some events are hidden');
  // Clearing every tag and picking one shows all of its events.
  await options.getByRole('button', { name: 'None of Peoples' }).click();
  await options.getByRole('button', { name: 'None of Stories' }).click();
  await expect(stage(page)).toHaveAccessibleName(/, 0 events\./);
  await options.getByRole('checkbox', { name: 'The One Ring' }).check();
  await expect(stage(page)).toHaveAccessibleName(/, 31 events\./);
  await options.getByRole('button', { name: 'All Stories' }).click();
  await options.getByRole('button', { name: 'All Peoples' }).click();
  await expect(stage(page)).toHaveAccessibleName(/, 109 events\./);
  await page.keyboard.press('Escape');
  await expect(options).toBeHidden();
  await expect(button).toBeFocused();
});

test('splits into tracks that scroll and can be reached with the keyboard', async ({ page }) => {
  const button = page.getByRole('button', { name: /^View options/ });
  await button.click();
  await page.getByRole('combobox', { name: 'Split into tracks' }).selectOption('peoples');
  await page.keyboard.press('Escape');
  await expect(page.locator('.cg-track')).toHaveCount(7);
  const direction = await page.locator('.chronoglade').getAttribute('data-direction');
  await stage(page).focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(/in Valar and Maiar$/);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press(direction === 'horizontal' ? 'ArrowDown' : 'ArrowRight');
  }
  await expect(page.locator('.cg-event:focus')).toHaveAccessibleName(/in Other$/);
  await page.waitForTimeout(400);
  const card = (await page.locator('.cg-event:focus .cg-card').boundingBox())!;
  const area = (await stage(page).boundingBox())!;
  expect(card.x + card.width).toBeLessThanOrEqual(area.x + area.width + 1);
  expect(card.y + card.height).toBeLessThanOrEqual(area.y + area.height + 1);
});

test('moves and zooms with the overview strip', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const strip = (await page.locator('.cg-overview').boundingBox())!;
  const horizontal = strip.width > strip.height;
  const length = horizontal ? strip.width : strip.height;
  const at = (part: number): [number, number] =>
    horizontal
      ? [strip.x + length * part, strip.y + strip.height / 2]
      : [strip.x + strip.width / 2, strip.y + length * part];
  const place = async () => {
    const box = (await page.locator('.cg-window').boundingBox())!;
    const [from, size] = horizontal ? [box.x - strip.x, box.width] : [box.y - strip.y, box.height];
    return { from: from / length, to: (from + size) / length };
  };
  const drag = async (from: number, to: number) => {
    await page.mouse.move(...at(from));
    await page.mouse.down();
    await page.mouse.move(...at(to), { steps: 6 });
    await page.mouse.up();
  };

  const full = await place();
  await drag(full.from, 0.5);
  await expect.poll(async () => (await place()).from).toBeCloseTo(0.5, 1);
  expect((await place()).to).toBeCloseTo(full.to, 1);

  await drag(0.75, 0.5);
  await expect.poll(async () => (await place()).from).toBeCloseTo(0.25, 1);

  await drag((await place()).to, 0.6);
  await expect.poll(async () => (await place()).to).toBeCloseTo(0.6, 1);
  expect((await place()).from).toBeCloseTo(0.25, 1);

  // Tapping outside the window goes there.
  await page.mouse.click(...at(0.9));
  await expect.poll(async () => (await place()).to).toBeGreaterThan(0.9);

  const window = page.getByRole('slider', { name: 'Part of the timeline on screen' });
  await window.focus();
  const before = await place();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await place()).from).toBeLessThan(before.from);
});

test('gives each timeline its own look', async ({ page }) => {
  const root = page.locator('.chronoglade');
  const background = () =>
    root.evaluate((node) => getComputedStyle(node).getPropertyValue('--cg-background'));
  const before = await background();
  await expect(page.locator('.cg-line .cg-stripe')).toHaveCount(1);
  await choose(page, 'Timeline', 'ancient-egypt');
  await expect.poll(background).not.toBe(before);
  await expect(page.locator('.cg-line path')).toHaveCount(2);
  const artwork = page.locator('.cg-symbol img, .cg-heading img');
  const loaded = () =>
    artwork.evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0));
  await expect.poll(loaded).toBe(true);
  await choose(page, 'Timeline', 'middle-earth');
  await expect(page.locator('.cg-line .cg-stripe')).toHaveCount(1);
  await expect.poll(loaded).toBe(true);
  await choose(page, 'Timeline', 'world-war-2');
  await expect(page.locator('.cg-line path')).toHaveCount(0);
  await expect(page.locator('.cg-symbol img')).toHaveCount(0);
});

test('keeps rings on a line that bends', async ({ page }) => {
  await choose(page, 'Timeline', 'ancient-egypt');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(400);
  const box = (await stage(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 70, box.y + box.height / 2 - 90, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(1200);
  const off = await page.evaluate(() => {
    const line = document.querySelector<SVGPathElement>('.cg-line path:last-child')!;
    const matrix = line.getScreenCTM()!;
    const points = Array.from({ length: Math.ceil(line.getTotalLength()) }, (_, i) =>
      line.getPointAtLength(i).matrixTransform(matrix),
    );
    return [...document.querySelectorAll('.cg-dot')].map((dot) => {
      const { x, y, width, height } = dot.getBoundingClientRect();
      const [cx, cy] = [x + width / 2, y + height / 2];
      return Math.min(...points.map((p) => Math.hypot(p.x - cx, p.y - cy)));
    });
  });
  expect(off.length).toBeGreaterThan(0);
  expect(Math.max(...off)).toBeLessThan(1.5);
});

test('shows ancient Egypt, with where each date comes from', async ({ page }) => {
  await choose(page, 'Timeline', 'ancient-egypt');
  await expect(stage(page)).toHaveAccessibleName(/^Ancient Egypt, 481 events\./);
  await expect(range(page)).toHaveText('3500 BC – AD 537');
  await stage(page).focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  if (await details(page).isHidden()) {
    // The last events can be in a merged card on a small screen.
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
  }
  const link = details(page)
    .getByRole('link', { name: /\(opens in a new tab\)$/ })
    .first();
  await expect(link).toHaveAttribute('href', /^https:/);
  await expect(link).toHaveAttribute('target', '_blank');
});

test('shows the app’s own cards', async ({ page }) => {
  await choose(page, 'Timeline', 'apollo-11');
  // Among groups, this event is in a merged card.
  await choose(page, 'Direction', 'horizontal');
  await view(page, 'Events').click();
  const card = page.locator('.cg-event', { hasText: 'Eagle lands' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  while (await page.locator('.cg-merged', { hasText: 'Eagle lands' }).count()) await openCard(card);
  await expect(card.locator('.mission time')).toHaveText(/^T\+102:45/);
  await expect(card).toHaveAccessibleName(/^Eagle lands on the Moon, 20 July 1969, 20:17/);
  await card.locator('.cg-card').click();
  await expect(card.locator('.mission')).toHaveClass(/selected/);
  await choose(page, 'Timeline', 'middle-earth');
  await expect(page.locator('.mission')).toHaveCount(0);
});

test('links every event in the demo timelines to a source', () => {
  for (const name of ['middle-earth', 'ancient-egypt', 'world-war-2', 'apollo-11']) {
    const file = new URL(`../apps/demo/src/data/${name}.json`, import.meta.url);
    const { events } = JSON.parse(readFileSync(file, 'utf8')) as {
      events: { title: string; links?: { url: string; label: string }[] }[];
    };
    const without = events.filter(
      ({ links }) => !links?.some(({ url }) => url.startsWith('https:')),
    );
    expect(without.map(({ title }) => title)).toEqual([]);
  }
});

test('credits and describes every image in the demo timelines', () => {
  let count = 0;
  for (const name of ['middle-earth', 'ancient-egypt', 'world-war-2', 'apollo-11']) {
    const file = new URL(`../apps/demo/src/data/${name}.json`, import.meta.url);
    const { events } = JSON.parse(readFileSync(file, 'utf8')) as {
      events: { images?: { alt: string; caption: string; src: string }[] }[];
    };
    for (const { alt, caption, src } of events.flatMap(({ images = [] }) => images)) {
      count++;
      expect(src).toMatch(/^https:/);
      expect(alt.length).toBeGreaterThan(10);
      expect(caption).toMatch(/(public domain|CC BY).*\[Wikimedia Commons\]\(https:/i);
    }
  }
  expect(count).toBeGreaterThan(20);
});

test('scrolls the page past an embedded timeline', async ({ page, isMobile }) => {
  await choose(page, 'Layout', 'page');
  await stage(page).scrollIntoViewIfNeeded();
  await expect(stage(page)).toHaveCSS('touch-action', 'pan-y');
  await page.waitForTimeout(300);
  const box = (await stage(page).boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const scrolled = () => page.evaluate(() => window.scrollY);
  const [before, from] = [await places(page), await scrolled()];
  if (isMobile) {
    // Real touches, because the browser decides what a swipe does.
    const client = await page.context().newCDPSession(page);
    const swipe = async (dx: number, dy: number) => {
      const at = (t: number) => [{ x: middle.x + dx * t, y: middle.y + dy * t }];
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
      for (let i = 1; i <= 8; i++) {
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: at(i / 8),
        });
        await page.waitForTimeout(16);
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(500);
    };
    await swipe(0, -120);
    expect(await scrolled()).toBeGreaterThan(from);
    const there = await scrolled();
    const still = await places(page);
    await swipe(-100, 0);
    expect(await places(page)).not.toEqual(still);
    expect(await scrolled()).toBe(there);
    return;
  }
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.wheel(0, 100);
  await expect.poll(scrolled).toBeGreaterThan(from);
  expect(await places(page)).toEqual(before);
  await expect(page.getByText('Hold Ctrl and scroll to zoom')).toBeVisible();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(() => places(page)).not.toEqual(before);
});

test('reads the timeline as a list', async ({ page }) => {
  await page.keyboard.press('Tab');
  // The switch comes first in the timeline, after the app's own choices.
  const toList = page.getByRole('button', { name: 'Read as a list' });
  for (let i = 0; i < 6 && !(await toList.evaluate((b) => b === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(toList).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(stage(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Show the timeline' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Third Age' })).toBeAttached();
  const events = page.locator('.cg-reader-event:visible');
  await expect(events.first()).toContainText('The Music of the Ainur');

  await page.getByRole('searchbox').fill('forges');
  await expect(page.locator('.cg-reader').getByRole('status')).toHaveText(/^\d of \d+ events$/);
  await expect(events.filter({ hasText: 'Sauron forges the One Ring' })).toHaveCount(1);
  // Carries over to another timeline, and back to the usual view.
  await choose(page, 'Timeline', 'ancient-egypt');
  await expect(page.locator('.cg-reader h2')).toHaveText('Ancient Egypt');
  await page.getByRole('button', { name: 'Show the timeline' }).click();
  await expect(stage(page)).toBeVisible();
});

test('starts the list from the view options', async ({ page }) => {
  await page.getByRole('button', { name: 'View options' }).click();
  await page.locator('.cg-options').getByRole('button', { name: 'Read as a list' }).click();
  await expect(page.locator('.cg-reader')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show the timeline' })).toBeFocused();
});

test('closes the view options when the focus moves on, and says how many events are left', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'View options' }).click();
  const options = page.getByRole('region', { name: 'View options' });
  await options.getByRole('button', { name: 'None of Peoples' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /^Showing 0 of \d+ events$/ }),
  ).toHaveCount(1);
  await options.getByRole('button', { name: 'All Peoples' }).click();
  await options.getByRole('button', { name: 'Read as a list' }).focus();
  await page.keyboard.press('Tab');
  await expect(options).toBeHidden();
  // The button that opened it closes it too.
  await page.getByRole('button', { name: 'View options' }).click();
  await page.getByRole('button', { name: 'View options', exact: true }).click();
  await expect(options).toBeHidden();
});

test('splits World War 2 into its theatres', async ({ page }) => {
  await choose(page, 'Timeline', 'world-war-2');
  await expect(range(page)).toHaveText('1937 – 1945');
  await page.getByRole('button', { name: 'View options' }).click();
  await page.getByRole('combobox', { name: 'Split into tracks' }).selectOption('theatre');
  await expect(page.locator('.cg-track')).toHaveText([
    'Western Europe',
    'Eastern Europe',
    'Mediterranean and Africa',
    'Asia and the Pacific',
    'Atlantic',
    'Other',
  ]);
});

for (const height of [262, 340]) {
  test(`fits a phone turned on its side, ${height} pixels high`, async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 760 });
    await page.setViewportSize({ width: 757, height });
    await expect(page.locator('.cg-short')).toBeVisible();
    // Anything wider makes the phone shrink the whole page.
    const { width, bottom } = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      bottom: document.documentElement.scrollHeight,
    }));
    expect([width, bottom]).toEqual([757, height]);
    const buttons = page.locator('.cg-bar button');
    for (const button of await buttons.all()) await expect(button).toBeInViewport({ ratio: 1 });
    for (const timeline of ['middle-earth', 'ancient-egypt', 'world-war-2', 'apollo-11']) {
      await choose(page, 'Timeline', timeline);
      const cut = await page.evaluate(() => {
        const stage = document.querySelector('.cg-stage')!.getBoundingClientRect();
        return [...document.querySelectorAll('.cg-event .cg-card')]
          .filter((card) => {
            const { top, bottom } = card.getBoundingClientRect();
            const inside = top >= stage.top && bottom <= stage.bottom;
            return !inside || card.scrollHeight > card.clientHeight;
          })
          .map((card) => card.textContent);
      });
      expect(cut).toEqual([]);
    }
    await choose(page, 'Timeline', 'middle-earth');
    await page.locator('.cg-led .cg-title').first().click();
    await expect(details(page)).toBeInViewport({ ratio: 1 });
  });
}

test('shows the main events of Egypt, and what else there is', async ({ page }) => {
  await choose(page, 'Timeline', 'ancient-egypt');
  await view(page, 'Events').click();
  const events = page.locator('.cg-event');
  await expect(page.locator('.cg-event', { hasText: 'The Great Pyramid of Giza' })).toHaveCount(1);
  await expect(page.locator('.cg-chapter')).toHaveCount(0);
  await expect(page.locator('.cg-event', { hasText: 'Horemheb' })).toHaveCount(0);
  const more = await page.locator('.cg-merged .cg-more').allTextContents();
  expect(more.length).toBeGreaterThan(3);
  for (const text of more) expect(text).toMatch(/^\+ \d+ more, .*\d/);

  // Every line goes straight from the timeline to its card.
  const crooked = await page.locator('.cg-event').evaluateAll((nodes) => {
    const down = document.querySelector('.chronoglade[data-direction="vertical"]') !== null;
    return nodes.filter((node) => {
      const [stem, card] = ['.cg-stem', '.cg-card'].map((part) =>
        node.querySelector(part)!.getBoundingClientRect(),
      );
      return down
        ? stem!.height > 2 || stem!.top < card!.top || stem!.bottom > card!.bottom
        : stem!.width > 2 || stem!.left < card!.left || stem!.right > card!.right;
    }).length;
  });
  expect(crooked).toBe(0);

  // What a card says there is more of is one tap away, and so is the way back.
  const top = (await range(page).textContent())!;
  await page.locator('.cg-merged .cg-more').nth(1).click();
  await expect(range(page)).not.toHaveText(top);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(range(page)).toHaveText(top);

  // Searching finds events that had no card.
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('searchbox').fill('Horemheb');
  await expect(events.filter({ hasText: 'Horemheb' }).first()).toHaveClass(/cg-match/);
  await page.getByRole('button', { name: 'Close search' }).click();

  await expect(view(page, 'Events')).toHaveAttribute('aria-pressed', 'true');
  await view(page, 'Periods').click();
  await expect(view(page, 'Events')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.cg-chapter')).toHaveCount(11);
});

test('never cuts the name of an era short, and zooms to it', async ({ page }) => {
  await choose(page, 'Timeline', 'ancient-egypt');
  await view(page, 'Events').click();
  const cut = () =>
    page
      .locator('.cg-era > span:visible')
      .evaluateAll((names) =>
        names
          .filter(
            (name) => name.scrollWidth > name.clientWidth || name.scrollHeight > name.clientHeight,
          )
          .map((name) => name.textContent),
      );
  expect(await cut()).toEqual([]);
  const box = (await stage(page).boundingBox())!;
  const middle =
    (await page.locator('.chronoglade').getAttribute('data-direction')) === 'horizontal'
      ? { x: box.x + box.width / 2, y: box.y + 8 }
      : { x: box.x + 8, y: box.y + box.height / 2 };
  await page.mouse.click(middle.x, middle.y);
  await expect(page.locator('.cg-era > span:visible')).toContainText([/Period|Kingdom/]);
  expect(await cut()).toEqual([]);
  // That didn't open an event as well.
  await expect(page.locator('.cg-details h2')).toBeHidden();
});

test('goes from a period to a dynasty to its rulers', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await choose(page, 'Timeline', 'ancient-egypt');
  const period = (name: string) =>
    page.locator('.cg-chapter', { has: page.getByText(name, { exact: true }) });
  await expect(page.locator('.cg-chapter')).toHaveCount(11);
  await period('New Kingdom').locator('.cg-title').click();
  await period('Nineteenth Dynasty').locator('.cg-title').click();
  await expect(page.locator('.cg-card', { hasText: 'Ramesses II' }).first()).toBeVisible();
  const trail = page.getByRole('navigation', { name: 'Focused view' });
  await expect(trail.getByRole('listitem').last()).toHaveText('Nineteenth Dynasty');
  await page.getByRole('button', { name: 'Back to top' }).click();
  await expect(page.locator('.cg-chapter')).toHaveCount(11);
});

test('gives Egypt a layout for each size, and keeps the open event', async ({ page }) => {
  await choose(page, 'Timeline', 'ancient-egypt');
  const root = page.locator('.chronoglade');
  const pane = page.locator('.cg-pane');
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(root).toHaveAttribute('data-direction', 'horizontal');
  await expect(pane).toContainText('481 events');
  await view(page, 'Events').click();
  await page.locator('.cg-card', { hasText: 'Narmer' }).first().click();
  await expect(pane.getByRole('heading')).toContainText('Narmer');

  // Neither covers the other.
  const beside = async () => {
    const [left, right] = [(await stage(page).boundingBox())!, (await pane.boundingBox())!];
    expect(left.x + left.width).toBeLessThanOrEqual(right.x);
  };
  await beside();
  await page.setViewportSize({ width: 820, height: 880 });
  await expect(root).toHaveAttribute('data-direction', 'vertical');
  await expect(pane.getByRole('heading')).toContainText('Narmer');
  await beside();
  await page.setViewportSize({ width: 740, height: 340 });
  await expect(root).toHaveAttribute('data-direction', 'horizontal');
  await expect(pane).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(root).toHaveAttribute('data-direction', 'vertical');
  await expect(details(page).getByRole('heading')).toContainText('Narmer');
  await expect(page.locator('.cg-card', { hasText: 'Narmer' }).first()).toBeInViewport();
});

test('fits every period and tidy details on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 675 });
  await choose(page, 'Timeline', 'ancient-egypt');
  await expect(page.locator('.cg-chapter')).toHaveCount(11);
  const bottom = (await stage(page).boundingBox())!;
  const last = (await page.locator('.cg-card').last().boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(bottom.y + bottom.height);

  await view(page, 'Events').click();
  await page.locator('.cg-card', { hasText: 'Cleopatra dies' }).first().click();
  // One line, with its icon beside the name.
  const tag = (await details(page).getByRole('listitem').last().boundingBox())!;
  expect(tag.height).toBeLessThan(30);
  // It looks small, but there is more to tap around it.
  const close = (await page.getByRole('button', { name: 'Close details' }).boundingBox())!;
  expect(close.height).toBeLessThan(36);
  await page.mouse.click(close.x + close.width / 2, close.y - 4);
  await expect(page.locator('.cg-details h2')).toBeHidden();
});

test('gives Middle-earth one column of cards and a wide pane for reading', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await choose(page, 'Timeline', 'middle-earth');
  await view(page, 'Events').click();
  const cards = page.locator('.cg-event .cg-card');
  const starts = await cards.evaluateAll((all) =>
    all.map((card) => Math.round(card.getBoundingClientRect().left)),
  );
  expect(starts.length).toBeGreaterThan(4);
  expect(new Set(starts).size).toBe(1);
  await cards.filter({ hasText: 'The Ring is destroyed' }).click();
  await expect(details(page).locator('.cg-drawing img')).toBeVisible();
  expect((await details(page).boundingBox())!.width).toBeGreaterThan(600);
});

test('shows one theatre of World War 2 at a time', async ({ page, isMobile }) => {
  await choose(page, 'Timeline', 'world-war-2');
  const names = page.locator('.cg-track-names > div');
  await expect(names).toHaveCount(isMobile ? 0 : 6);
  const row = page.getByRole('group', { name: 'Theatres' });
  const atlantic = row.getByRole('button', { name: 'Atlantic' });
  await atlantic.click();
  await expect(atlantic).toHaveAttribute('aria-pressed', 'true');
  await expect(atlantic).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.cg-event', { hasText: 'Battle of the Atlantic' })).toHaveCount(1);
  await expect(page.locator('.cg-event', { hasText: 'Kursk' })).toHaveCount(0);
  await row.getByRole('button', { name: 'All' }).click();
  await expect(names).toHaveCount(isMobile ? 0 : 6);
  // The page itself never scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()!.width,
  );
});

test('names the period on screen at the top, without moving the timeline', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await choose(page, 'Timeline', 'ancient-egypt');
  await page.locator('.cg-title', { hasText: 'First Intermediate' }).click();
  const name = page.locator('.cg-heading-name');
  await expect(name).toHaveText('First Intermediate Period');
  const height = (await stage(page).boundingBox())!.height;
  await stage(page).focus();
  await page.keyboard.press('End');
  await expect(name).not.toHaveText('First Intermediate Period');
  const back = page.getByRole('button', { name: 'Return to First Intermediate Period' });
  await expect(back).toBeInViewport({ ratio: 1 });
  expect((await stage(page).boundingBox())!.height).toBe(height);
  await back.click();
  await expect(name).toHaveText('First Intermediate Period');
});
