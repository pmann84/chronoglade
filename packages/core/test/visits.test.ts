// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTimeline, type EventDefinition, type TimelineOptions } from '../src/index.js';

const events: EventDefinition[] = Array.from({ length: 200 }, (_, i) => ({
  id: `e${1800 + i}`,
  title: `Event ${1800 + i}`,
  date: String(1800 + i),
}));

beforeEach(() => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(500);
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
  createTimeline(document.body, { data: { title: 'Test', events }, ...options });
const merged = () => [...document.querySelectorAll<HTMLElement>('.cg-merged')];
const trail = () => document.querySelector<HTMLElement>('.cg-trail')!;
const titles = () => [...trail().querySelectorAll('li')].map((item) => item.textContent);
const press = (name: string) =>
  [...trail().querySelectorAll('button')]
    .find((button) => button.getAttribute('aria-label') === name)!
    .click();
const span = ({ start: from, end }: { start: number; end: number }) => end - from;

it('zooms in on a merged card, and the rest of the timeline is still there', () => {
  const timeline = start();
  const before = timeline.view;
  merged()[3]!.click();
  expect(timeline.depth).toBe(1);
  expect(titles()).toHaveLength(2);
  const { view } = timeline;
  expect(span(view)).toBeLessThan(span(before) / 2);
  timeline.showRange('1800', '1999');
  expect(timeline.data.events).toHaveLength(200);
  expect(document.querySelectorAll('.cg-event').length).toBeGreaterThan(3);
});

it('goes back to where it was, with the card selected', () => {
  const timeline = start();
  timeline.showRange('1850', '1950');
  const before = timeline.view;
  const label = merged()[1]!.getAttribute('aria-label');
  merged()[1]!.click();
  const second = timeline.view;
  if (merged().length > 0) {
    merged()[0]!.click();
    expect(timeline.depth).toBe(2);
    timeline.back();
    expect(timeline.view).toEqual(second);
  }
  timeline.back();
  expect(timeline.depth).toBe(0);
  expect(timeline.view).toEqual(before);
  expect(document.querySelector('.cg-selected')!.getAttribute('aria-label')).toBe(label);
  expect(trail().hidden).toBe(true);
});

it('offers to return once the card is off screen', () => {
  const timeline = start();
  merged()[3]!.click();
  const { view } = timeline;
  expect(trail().classList).not.toContain('cg-away');
  const title = titles()[1]!;
  timeline.select('e1800');
  expect(trail().classList).toContain('cg-away');
  press(`Return to ${title}`);
  expect(timeline.view).toEqual(view);
  expect(trail().classList).not.toContain('cg-away');
  timeline.backToTop();
  expect(timeline.depth).toBe(0);
});

it('does not put a card inside one that is somewhere else', () => {
  const timeline = start();
  merged()[1]!.click();
  timeline.select('e1990');
  const { view } = timeline;
  timeline.zoomBy(0.2);
  const last = merged().at(-1)!;
  last.click();
  expect(timeline.depth).toBe(1);
  timeline.back();
  expect(span(timeline.view)).toBeGreaterThan(span(view));
});

it('forgets the card when everything is shown, or its events are gone', () => {
  const timeline = start();
  merged()[1]!.click();
  timeline.fit();
  expect(timeline.depth).toBe(0);
  merged()[1]!.click();
  timeline.update({ data: { title: 'Test', events: events.slice(150) } });
  expect(timeline.depth).toBe(0);
  expect(trail().hidden).toBe(true);
});

it('closes the details of an event that is outside the card', () => {
  const timeline = start();
  timeline.open('e1800');
  merged().at(-1)!.click();
  expect(timeline.state.open).toBeNull();
});

it('spreads out events that no zoom can separate', () => {
  const same = Array.from({ length: 30 }, (_, i) => ({ title: `Same ${i}`, date: '1900' }));
  const timeline = start({ data: { title: 'Test', events: [...events, ...same] } });
  let depth = 0;
  while (merged().length > 0 && depth < 12) {
    timeline.select('e1900');
    const card = merged().find((node) => node.classList.contains('cg-selected'));
    if (!card) break;
    card.click();
    depth++;
  }
  expect(depth).toBeLessThan(12);
  expect(timeline.depth).toBeGreaterThan(1);
  timeline.backToTop();
  expect(timeline.depth).toBe(0);
});

it('names the era on screen at the top, and still offers the way back to the one that was opened', () => {
  const eras = [
    { title: 'Early', start: '1800', end: '1859' },
    { title: 'Middle', start: '1860', end: '1929' },
    { title: 'Late', start: '1930', end: '1999' },
  ];
  const heading = { image: 'data:image/svg+xml,<svg/>' };
  const timeline = start({ data: { title: 'Test', eras, events }, theme: { heading } });
  const name = () => document.querySelector('.cg-heading-name')!.textContent;
  const card = [...document.querySelectorAll<HTMLElement>('.cg-chapter')][1]!;
  card.click();
  expect(name()).toBe('Middle');
  expect(titles()).toEqual(['Test', 'Middle']);
  const { view } = timeline;

  timeline.showRange('1920', '1980');
  expect(name()).toBe('Late');
  expect(document.querySelector('.cg-heading-dates')!.textContent).toBe('1930 – 1999');
  expect(titles()).toEqual(['Test', 'Late']);

  timeline.select('e1800');
  expect(trail().classList).toContain('cg-away');
  expect(name()).toBe('Early');
  press('Return to Middle');
  expect(name()).toBe('Middle');
  expect(timeline.view).toEqual(view);
});
