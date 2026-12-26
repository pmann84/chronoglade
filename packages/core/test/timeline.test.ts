// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTimeline, type EventDefinition } from '../src/index';

const events: EventDefinition[] = [{ title: 'Long before', date: '1000', id: 'early' }];
for (let year = 1900; year < 1940; year++) {
  events.push({ title: `Event ${year}`, date: `${year}`, id: `e${year}` });
}

beforeEach(() => {
  // jsdom has no layout, so give everything a size, and skip the animations.
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(500);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function openMergedCard() {
  const timeline = createTimeline(document.body, { data: { title: 'Test', events } });
  document.querySelector<HTMLElement>('.cg-merged')!.click();
  expect(timeline.depth).toBe(1);
  return timeline;
}

it('leaves a merged card to show a range that it has nothing in', () => {
  const timeline = openMergedCard();
  timeline.showRange('1910', '1912');
  expect(timeline.depth).toBe(1);
  timeline.showRange('1000', '1001');
  expect(timeline.depth).toBe(0);
});

it('keeps an open merged card spaced by date when everything outside it is removed', () => {
  const timeline = openMergedCard();
  const later = events.filter((event) => event.id !== 'early');
  timeline.update({ data: { title: 'Test', events: later } });
  expect(timeline.depth).toBe(1);
  expect(document.querySelectorAll('.cg-tick').length).toBeGreaterThan(2);
});
