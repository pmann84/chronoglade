// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTimeline, type TimelineDefinition, type TimelineOptions } from '../src/index.js';
import { chooseCards, rankEvents } from '../src/choose.js';

const everyone = { layers: 1, sides: 1 } as const;
const indexes = (cards: { members: number[] }[]) => cards.map(({ members }) => members[0]);

it('gives cards to the events that come first, and none to those without room', () => {
  const at = [0, 10, 20, 200];
  expect(indexes(chooseCards({ at, order: [1, 0, 2, 3], size: 100, ...everyone }))).toEqual([1, 3]);
  expect(indexes(chooseCards({ at, order: [2, 0, 1, 3], size: 100, ...everyone }))).toEqual([2, 3]);
});

it('moves a card a little to make room, and keeps cards in order', () => {
  const at = [0, 80];
  const cards = chooseCards({ at, order: [0, 1], size: 100, ...everyone });
  expect(cards.map(({ shown }) => shown)).toEqual([0, 100]);
  const back = chooseCards({ at, order: [1, 0], size: 100, ...everyone });
  expect(back.map(({ shown }) => shown)).toEqual([-20, 80]);
});

it('never lets cards in the same layer overlap', () => {
  const at = Array.from({ length: 400 }, (_, i) => i * 7 + ((i * 37) % 5));
  const order = at.map((_, i) => (i * 151) % 400);
  const cards = chooseCards({ at, order, size: 60, layers: 2, sides: 2 });
  const lanes = new Map<string, number>();
  for (const { shown, side, layer } of cards) {
    const key = `${side}:${layer}`;
    expect(shown - (lanes.get(key) ?? -Infinity)).toBeGreaterThanOrEqual(60);
    lanes.set(key, shown);
  }
  expect(lanes.size).toBe(4);
});

it('counts the events that share the place of a card', () => {
  const at = [50, 50, 50, 400];
  const cards = chooseCards({ at, order: [1, 0, 2, 3], size: 100, ...everyone });
  expect(cards.map(({ members, also }) => [members[0], also])).toEqual([
    [1, 2],
    [3, 0],
  ]);
});

it('keeps the cards it has when zooming in, between events that matter as much', () => {
  const times = Array.from({ length: 60 }, (_, i) => i * 3 + ((i * 13) % 3));
  const importance = times.map(() => 0);
  const placesAt = (zoom: number) => times.map((time) => time * 2 ** zoom);
  const order = rankEvents(importance, 100, placesAt);
  let before: (number | undefined)[] = [];
  for (let zoom = 0; zoom < 7; zoom++) {
    const now = indexes(chooseCards({ at: placesAt(zoom), order, size: 100, ...everyone }));
    expect(now).toEqual(expect.arrayContaining(before));
    expect(now.length).toBeGreaterThanOrEqual(before.length);
    before = now;
  }
  expect(before).toHaveLength(60);
});

it('ranks what matters most first', () => {
  expect(rankEvents([0, 3, 1], 100, () => [0, 1, 2])).toEqual([1, 2, 0]);
});

// Several events in each year, with one that matters most.
const data: TimelineDefinition = {
  title: 'Test',
  tagGroups: [{ id: 'kind', label: 'Kind' }],
  tags: [
    { id: 'big', label: 'Big', group: 'kind' },
    { id: 'small', label: 'Small', group: 'kind' },
  ],
  eras: [
    { title: 'First', start: '1900', end: '1949' },
    { title: 'Second', start: '1950', end: '1999' },
  ],
  events: [
    ...Array.from({ length: 100 }, (_, i) => ({
      id: `e${1900 + i}`,
      title: `Event ${1900 + i}`,
      date: String(1900 + i),
      importance: i === 50 ? 5 : 0,
      tags: [i % 10 === 0 ? 'big' : 'small'],
    })),
    { id: 'twin', title: 'Twin', date: '1950', tags: ['small'] },
  ],
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    run(0);
    return 0;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const start = (options: Partial<TimelineOptions> = {}) =>
  createTimeline(document.body, { data, display: 'events', ...options });
const card = (id: string) => document.querySelector<HTMLElement>(`button[data-event="${id}"]`);
const merged = () => document.querySelectorAll('.cg-merged').length;
const toggle = () => document.querySelector<HTMLElement>('.cg-display')!;
const click = (x: number, y: number) =>
  document
    .querySelector('.cg-stage')!
    .dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));

it('shows cards for single events, and dots for the rest', () => {
  start();
  expect(merged()).toBe(0);
  expect(card('e1950')!.textContent).toContain('1950, and 1 more');
  const cards = document.querySelectorAll('.cg-event').length;
  expect(cards).toBeLessThan(30);
  expect(document.querySelectorAll('.cg-dot.cg-small').length).toBeGreaterThan(cards);
  expect(document.querySelectorAll('.cg-dot:not(.cg-small)')).toHaveLength(cards);
});

it('gives the selected event a card, even when it had none', () => {
  const timeline = start();
  expect(card('twin')).toBeNull();
  timeline.select('twin');
  expect(card('twin')!.classList).toContain('cg-selected');
  timeline.select(null);
  expect(card('twin')).toBeNull();
  timeline.open('twin');
  expect(document.querySelector('.cg-details h2')!.textContent).toContain('Twin');
});

it('moves no card when one that is shown is selected', () => {
  const timeline = start();
  const spots = () =>
    [...document.querySelectorAll<HTMLElement>('.cg-card')].map((node) => node.style.cssText);
  const before = spots();
  timeline.select('e1950');
  expect(spots()).toEqual(before);
});

it('switches with the button, keeps the view and reports it', () => {
  const onStateChange = vi.fn<NonNullable<TimelineOptions['onStateChange']>>();
  const timeline = start({ display: 'groups', onStateChange });
  expect(toggle().getAttribute('aria-pressed')).toBe('true');
  expect(merged()).toBeGreaterThan(0);
  timeline.showRange('1920', '1960');
  const { view } = timeline;
  toggle().click();
  expect(merged()).toBe(0);
  expect(toggle().getAttribute('aria-pressed')).toBe('false');
  expect(timeline.view).toEqual(view);
  expect(onStateChange.mock.lastCall![0].display).toBe('events');
  timeline.update({ display: 'events' });
  timeline.update({ display: 'groups' });
  expect(merged()).toBeGreaterThan(0);
});

it('leaves an open merged card but stays at the same time', () => {
  const timeline = start({ display: 'groups' });
  document.querySelector<HTMLElement>('.cg-merged')!.click();
  expect(timeline.depth).toBe(1);
  const { view } = timeline;
  timeline.setDisplay('events');
  expect(timeline.depth).toBe(0);
  const middle = ({ start: from, end }: typeof view) => (from + end) / 2;
  const span = view.end - view.start;
  expect(Math.abs(middle(timeline.view) - middle(view)) / span).toBeLessThan(0.05);
});

it('switches to events for a search, and back afterwards', () => {
  const timeline = start({ display: 'groups' });
  timeline.search('1951');
  expect(timeline.state.display).toBe('events');
  expect(card('e1951')!.classList).toContain('cg-match');
  timeline.search('');
  expect(timeline.state.display).toBe('groups');

  timeline.showTags(['big']);
  expect(timeline.state.display).toBe('events');
  timeline.search('1910');
  timeline.search('');
  expect(timeline.state.display).toBe('events');
  timeline.showTags(null);
  expect(timeline.state.display).toBe('groups');
});

it('leaves the display alone once someone has chosen it', () => {
  const timeline = start({ display: 'groups' });
  timeline.search('1951');
  timeline.setDisplay('groups');
  timeline.search('19');
  expect(timeline.state.display).toBe('groups');
  timeline.setDisplay('events');
  timeline.search('');
  expect(timeline.state.display).toBe('events');
});

it('does not switch for the filter that the data starts with, or when told not to', () => {
  const view = { tags: ['big'] };
  expect(start({ display: 'groups', data: { ...data, view } }).state.display).toBe('groups');
  const timeline = start({ display: 'groups', eventsOnSearch: false });
  timeline.search('1951');
  expect(timeline.state.display).toBe('groups');
});

it('zooms to an era when its name is clicked', () => {
  const timeline = start();
  click(700, 5);
  const year = 365.25 * 86_400;
  const { start: from, end } = timeline.view;
  expect(Math.abs((end - from) / year - 50)).toBeLessThan(2);
});

it('opens several dots that are clicked like a merged card, and opens one by itself', () => {
  const timeline = start();
  const line = parseFloat(document.querySelector<HTMLElement>('.cg-line')!.style.top);
  const span = () => timeline.view.end - timeline.view.start;
  const before = span();
  click(300, line + 90);
  expect(span()).toBe(before);
  click(300, line);
  expect(span()).toBeLessThan(before / 3);
  expect(timeline.state.open).toBeNull();
  // There is a way back out.
  timeline.back();
  expect(span()).toBeCloseTo(before, -3);
  timeline.showRange('1931', '1934');
  const dot = [...document.querySelectorAll<HTMLElement>('.cg-dot')]
    .map((node) => parseFloat(/translate\((-?[\d.]+)px/.exec(node.style.transform)![1]!))
    .find((x) => x > 100 && x < 900)!;
  click(dot + 5, line);
  expect(timeline.state.open).toMatch(/^e193/);
});

it('goes back to the view from before the details opened, unless someone has moved', () => {
  // The panel covers all but the start of the timeline.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
  const timeline = start();
  timeline.showRange('1920', '1970');
  const before = timeline.view;
  timeline.open('e1950');
  const moved = timeline.view;
  expect(moved.start).toBeGreaterThan(before.start);
  timeline.open('e1960');
  expect(timeline.view.start).toBeGreaterThan(moved.start);
  timeline.close();
  expect(timeline.view.start).toBeCloseTo(before.start, -3);
  expect(timeline.view.end).toBeCloseTo(before.end, -3);

  timeline.open('e1950');
  timeline.zoomBy(2);
  const chosen = timeline.view;
  timeline.close();
  expect(timeline.view).toEqual(chosen);
});

it('goes back to groups when new data has none of the tags that were filtered', () => {
  const timeline = start({ display: 'groups' });
  timeline.showTags(['big']);
  expect(timeline.state.display).toBe('events');
  const { title } = data;
  const events = data.events.map((event) => ({ ...event, tags: [] }));
  timeline.update({ data: { title, events } });
  expect(timeline.state.display).toBe('groups');

  const opening = start({ display: 'groups', data: { ...data, view: { tags: ['big'] } } });
  opening.update({ data: { ...data, tags: [data.tags![0]!], events } });
  expect(opening.state.display).toBe('groups');
});
