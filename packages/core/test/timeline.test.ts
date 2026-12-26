// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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

it('turns off built-in controls', () => {
  const onEventOpen = vi.fn();
  const controls = { search: false, options: false, zoom: false, overview: false, details: false };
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
