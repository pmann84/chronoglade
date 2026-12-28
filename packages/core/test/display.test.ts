// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTimeline, type TimelineDefinition, type TimelineOptions } from '../src/index.js';
import { chooseCards, rankEvents, shareOut, type Choice } from '../src/choose.js';

// A card can move up to 64 back and 2 on.
const cardsFor = (choice: Pick<Choice, 'at' | 'order'> & Partial<Choice>) =>
  chooseCards({ size: 100, gap: 10, layers: 1, sides: 1, ...choice });
const indexes = (cards: { index: number }[]) => cards.map(({ index }) => index);

it('gives cards to the events that come first, and none to those without room', () => {
  const at = [0, 10, 20, 200];
  expect(indexes(cardsFor({ at, order: [1, 0, 2, 3] }))).toEqual([1, 3]);
  expect(indexes(cardsFor({ at, order: [2, 0, 1, 3] }))).toEqual([2, 3]);
});

it('moves cards a little to make room, but never away from their events', () => {
  const shown = (at: number[], order: number[], more?: Partial<Choice>) =>
    cardsFor({ at, order, ...more }).map((card) => card.shown);
  expect(shown([0, 80], [0, 1])).toEqual([-18, 82]);
  expect(shown([0, 80], [1, 0])).toEqual([-18, 82]);
  // Three in a row share what there is.
  expect(shown([0, 90, 180], [0, 2, 1])).toEqual([-18, 82, 182]);
  // Nothing goes before the start, so there is no room for both.
  expect(shown([0, 80], [0, 1], { starts: [0] })).toEqual([0]);
});

it('starts with a card for each stretch between breaks', () => {
  const at = [0, 40, 130, 170];
  expect(indexes(cardsFor({ at, order: [1, 2, 0, 3] }))).toEqual([1, 2]);
  expect(indexes(cardsFor({ at, order: [2, 1, 0, 3], sections: [0, 1, 2, 2] }))).toEqual([1, 2]);
});

it('gives every event to the nearest card, on its own side of a break', () => {
  const leads = [{ index: 1 }, { index: 4 }];
  const at = [0, 10, 20, 90, 100, 110];
  expect(shareOut(leads, 0, 6, at)).toEqual([
    { members: [0, 1, 2], from: 0, to: 55 },
    { members: [3, 4, 5], from: 55, to: 110 },
  ]);
  expect(shareOut(leads, 0, 6, at, [0, 0, 1, 1, 1, 1])).toEqual([
    { members: [0, 1], from: 0, to: 10 },
    { members: [2, 3, 4, 5], from: 20, to: 110 },
  ]);
  // One by itself is only a place, not a stretch.
  expect(shareOut([{ index: 0 }, { index: 1 }], 0, 3, [0, 100, 120])).toEqual([
    { members: [0], from: 0, to: 0 },
    { members: [1, 2], from: 50, to: 120 },
  ]);
});

it('never lets cards in the same layer overlap', () => {
  const at = Array.from({ length: 400 }, (_, i) => i * 7 + ((i * 37) % 5));
  const order = at.map((_, i) => (i * 151) % 400);
  const cards = cardsFor({ at, order, size: 60, layers: 2, sides: 2 });
  const lanes = new Map<string, number>();
  for (const { index, shown, side, layer } of cards) {
    expect(at[index]).toBeGreaterThan(shown - 14);
    expect(at[index]).toBeLessThan(shown + 50 - 14);
    const key = `${side}:${layer}`;
    expect(shown - (lanes.get(key) ?? -Infinity)).toBeGreaterThanOrEqual(60);
    lanes.set(key, shown);
  }
  expect(lanes.size).toBe(4);
});

it('keeps the cards it has when zooming in, between events that matter as much', () => {
  const times = Array.from({ length: 60 }, (_, i) => i * 3 + ((i * 13) % 3));
  const importance = times.map(() => 0);
  const placesAt = (zoom: number) => times.map((time) => time * 2 ** zoom);
  const order = rankEvents(importance, 100, 10, placesAt);
  let before: number[] = [];
  for (let zoom = 0; zoom < 7; zoom++) {
    const now = indexes(cardsFor({ at: placesAt(zoom), order }));
    expect(now).toEqual(expect.arrayContaining(before));
    expect(now.length).toBeGreaterThanOrEqual(before.length);
    before = now;
  }
  expect(before).toHaveLength(60);
});

it('ranks what matters most first', () => {
  expect(rankEvents([0, 3, 1], 100, 10, () => [0, 1, 2])).toEqual([1, 2, 0]);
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
const switchTo = (name: string) =>
  document.querySelector<HTMLElement>(`.cg-display [aria-label="${name}"]`)!;
const click = (x: number, y: number) =>
  document
    .querySelector('.cg-stage')!
    .dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));

it('leads each card with one event, and says how much more there is', () => {
  start();
  const led = card('e1950')!;
  expect(led.querySelector('.cg-title')!.textContent).toBe('Event 1950');
  expect(led.querySelector('.cg-more')!.textContent).toMatch(/^\+ \d+ more, 19\d\d – 19\d\d$/);
  const cards = document.querySelectorAll('.cg-event');
  expect(cards.length).toBeLessThan(30);
  // Between them they stand for everything, so there is nothing else on the line.
  const more = [...cards].map((node) => {
    const text = node.querySelector('.cg-more')!.textContent;
    return Number(/^\+ (\d+)/.exec(text)?.[1] ?? 0);
  });
  expect(more.reduce((sum, count) => sum + count + 1, 0)).toBe(101);
  expect(document.querySelectorAll('.cg-dot')).toHaveLength(cards.length);
  expect(document.querySelectorAll('.cg-covers path:not(.cg-edge)')).toHaveLength(merged());
});

it('never puts the line to a card at an angle', () => {
  start({ display: 'groups' });
  for (const display of ['Events', 'Periods']) {
    switchTo(display).click();
    for (const stem of document.querySelectorAll<HTMLElement>('.cg-stem')) {
      expect(stem.style.transform).toBe('');
      const { left, width } = stem.parentElement!.querySelector<HTMLElement>('.cg-card')!.style;
      expect(parseFloat(left)).toBeLessThan(0);
      expect(parseFloat(left) + parseFloat(width)).toBeGreaterThan(0);
    }
  }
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

it('switches with the buttons, keeps the view and reports it', () => {
  const onStateChange = vi.fn<NonNullable<TimelineOptions['onStateChange']>>();
  const timeline = start({ display: 'groups', onStateChange });
  const pressed = () =>
    ['Periods', 'Events'].map((name) => switchTo(name).getAttribute('aria-pressed'));
  expect(pressed()).toEqual(['true', 'false']);
  timeline.showRange('1920', '1960');
  const { view } = timeline;
  switchTo('Events').click();
  expect(pressed()).toEqual(['false', 'true']);
  expect(timeline.view).toEqual(view);
  expect(onStateChange.mock.lastCall![0].display).toBe('events');
  timeline.update({ display: 'events' });
  timeline.update({ display: 'groups' });
  expect(pressed()).toEqual(['true', 'false']);
  const shown = () => !document.querySelector<HTMLElement>('.cg-display')!.hidden;
  expect(shown()).toBe(true);
  timeline.update({ controls: { display: false } });
  expect(shown()).toBe(false);
  // Without periods there is nothing to choose between.
  timeline.update({ controls: {}, data: { ...data, eras: [] } });
  expect(shown()).toBe(false);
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

it('opens what the line stands for when it is clicked: a group, or one event', () => {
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
