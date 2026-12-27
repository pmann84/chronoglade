// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  createTimeline,
  type CardProps,
  type DetailsProps,
  type EraProps,
  type MergedCardProps,
} from '../src/index';

const data = {
  title: 'Test',
  events: [
    { id: 'a', title: 'Alpha', date: '1900', tags: ['sea'] },
    { id: 'b', title: 'Beta', date: '1950' },
    // More than the layers can hold, so these merge.
    ...Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, title: `Many ${i}`, date: '2000' })),
  ],
  eras: [{ id: 'era', title: 'An era', start: '1900', end: '1950' }],
  tags: [{ id: 'sea', label: 'Sea', color: 'blue' }],
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it('draws cards with the app’s own functions, only when something changes', () => {
  const cleanUp = vi.fn();
  const card = vi.fn((element: HTMLElement, { event, selected }: CardProps) => {
    element.textContent = `${event.title}${selected ? '!' : ''}`;
    return cleanUp;
  });
  const mergedCard = vi.fn((element: HTMLElement, { events, matches }: MergedCardProps) => {
    element.textContent = `${events.length} / ${matches}`;
  });
  const timeline = createTimeline(document.body, {
    data,
    components: { card, mergedCard },
    eventsOnSearch: false,
  });
  const alpha = () => document.querySelector<HTMLElement>('[data-event="a"] .cg-card')!;
  const calls = () => card.mock.calls.filter(([, { event }]) => event.id === 'a').length;
  expect(alpha().textContent).toBe('Alpha');
  expect(card.mock.calls.find(([, { event }]) => event.id === 'a')![1]).toMatchObject({
    color: 'blue',
    match: null,
  });
  expect(document.querySelector('[data-event="a"]')!.getAttribute('aria-label')).toMatch(
    /^Alpha, 1900/,
  );

  const before = calls();
  timeline.select('b');
  expect(calls()).toBe(before);
  timeline.select('a');
  expect(calls()).toBe(before + 1);
  expect(alpha().textContent).toBe('Alpha!');

  timeline.search('many');
  expect(mergedCard.mock.lastCall![1].matches).toBeGreaterThan(0);

  const drawn = card.mock.calls.length;
  timeline.destroy();
  expect(cleanUp).toHaveBeenCalledTimes(drawn);
});

it('draws eras and details, and goes back to the built-in ones', () => {
  const era = (element: HTMLElement, { era }: EraProps) => {
    element.textContent = `Era: ${era.title}`;
  };
  const details = (element: HTMLElement, { event, tags }: DetailsProps) => {
    element.textContent = `${event.id} ${tags[0]?.label}`;
  };
  const timeline = createTimeline(document.body, { data, components: { era, details } });
  timeline.open('a');
  const band = () => document.querySelector('.cg-era')!;
  const panel = () => document.querySelector('.cg-details')!;
  expect(band().textContent).toContain('Era: An era');
  expect(panel().querySelector('h2')!.textContent).toBe('Alpha');
  expect(panel().textContent).toContain('a Sea');
  expect(panel().querySelector('.cg-details-date')).toBeNull();

  timeline.update({ components: {} });
  expect(band().textContent).toBe('An era');
  expect(panel().querySelector('.cg-details-date')!.textContent).toBe('1900');
});
