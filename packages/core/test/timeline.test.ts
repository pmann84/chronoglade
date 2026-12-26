// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('the dates shown', () => {
  const range = () => document.querySelector('.cg-range')!.textContent;
  const marks = () =>
    [...document.querySelectorAll('.cg-tick')].map((tick) => Number(tick.textContent));
  const data = {
    title: 'Test',
    events: [
      { title: 'First', date: '1000' },
      { title: 'Last', date: '2000' },
    ],
  };

  it('stop at the first and last date, not at the end of the room for cards', () => {
    const timeline = createTimeline(document.body, { data });
    expect(range()).toBe('1000 – 2000');
    expect(Math.max(...marks())).toBeLessThanOrEqual(2000);
    timeline.zoomBy(0.5);
    timeline.update({});
    expect(range()).toBe('1000 – 2000');
    expect(Math.min(...marks())).toBeGreaterThanOrEqual(1000);
  });

  it('go as far as the view that the data asks for', () => {
    const view = { start: '1950', end: '2030' };
    createTimeline(document.body, { data: { ...data, view } });
    expect(range()).toBe('1950 – 2030');
  });

  it('include the last year of an era, and not the year after', () => {
    const eras = [{ title: 'Era', start: '1500', end: '2010' }];
    createTimeline(document.body, { data: { ...data, eras } });
    expect(range()).toBe('1000 – 2010');
  });

  it('are the time around a moment that is on its own', () => {
    const events = [{ title: 'Only', date: '1944-06-06T12:00' }];
    createTimeline(document.body, { data: { title: 'Test', events } });
    expect(range()).toBe('6 June 1944, 00:00 – 7 June 1944, 00:00');
  });
});
