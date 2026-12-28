// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTimeline, type EventDefinition, type TimelineState } from '../src/index';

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
  timeline.showRange('1901', '1903');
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

const tagged: EventDefinition[] = events.map((event, i) => ({
  ...event,
  tags: [i % 2 ? 'odd' : 'even'],
}));
const data = {
  title: 'Test',
  events: tagged,
  tags: [
    { id: 'odd', group: 'kind' },
    { id: 'even', group: 'kind' },
  ],
  tagGroups: [{ id: 'kind', label: 'Kind' }],
};

it('reports searches, filters, tracks and open events', () => {
  const states: TimelineState[] = [];
  const timeline = createTimeline(document.body, {
    data,
    onStateChange: (state) => states.push(state),
  });
  timeline.search('event 190');
  expect(states.at(-1)).toMatchObject({ query: 'event 190', matches: 10 });
  timeline.showTags(['odd']);
  expect(states.at(-1)).toMatchObject({ tags: ['odd'], matches: 5 });
  timeline.splitInto('kind');
  expect(states.at(-1)).toMatchObject({ splitBy: 'kind' });
  expect(document.querySelectorAll('.cg-track')).toHaveLength(1);
  timeline.showTags(null);
  expect(document.querySelectorAll('.cg-track')).toHaveLength(2);
  timeline.open('e1905');
  expect(states.at(-1)).toMatchObject({ open: 'e1905' });
  expect(document.querySelector('.cg-details h2')!.textContent).toBe('Event 1905');
  timeline.close();
  expect(states.at(-1)).toMatchObject({ open: null });
  expect(states).toHaveLength(6);
});

it('closes the details when their event is filtered out', () => {
  const timeline = createTimeline(document.body, { data });
  timeline.open('e1900');
  timeline.showTags(['even']);
  expect(timeline.state.open).toBeNull();
  timeline.showTags([]);
  expect(document.querySelector<HTMLElement>('.cg-empty')!.hidden).toBe(false);
  // Opening a hidden event brings it back.
  timeline.open('e1900');
  expect(timeline.state).toMatchObject({ open: 'e1900', tags: null });
});

it('refuses tags that do not exist', () => {
  const timeline = createTimeline(document.body, { data });
  expect(() => timeline.showTags(['od'])).toThrow('There is no tag "od".');
  expect(timeline.state.tags).toBeNull();
});

it('keeps the focus on a view option when it is changed', () => {
  createTimeline(document.body, { data });
  document.querySelector<HTMLElement>('.cg-bar [aria-label="View options"]')!.click();
  const boxes = [...document.querySelectorAll<HTMLInputElement>('.cg-options input')];
  const overview = boxes.at(-1)!;
  overview.focus();
  overview.click();
  expect(document.querySelector<HTMLElement>('.cg-overview')!.hidden).toBe(true);
  expect(document.activeElement).toBe(overview);
});

it('turns off built-in controls', () => {
  const onEventOpen = vi.fn();
  const controls = {
    search: false,
    options: false,
    zoom: false,
    display: false,
    overview: false,
    details: false,
  };
  const timeline = createTimeline(document.body, { data, controls, onEventOpen });
  const visible = [...document.querySelectorAll<HTMLElement>('.cg-bar button')];
  expect(visible.every((button) => button.hidden)).toBe(true);
  expect(document.querySelector<HTMLElement>('.cg-overview')!.hidden).toBe(true);
  timeline.open('e1900');
  expect(onEventOpen).toHaveBeenCalledOnce();
  expect(document.querySelector<HTMLElement>('.cg-details')!.hidden).toBe(true);
  timeline.update({ controls: {} });
  expect(visible.some((button) => button.hidden)).toBe(false);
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
