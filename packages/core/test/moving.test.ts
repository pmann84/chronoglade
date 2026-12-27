// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTimeline, type EventDefinition, type TimelineDefinition } from '../src/index';

const events: EventDefinition[] = [];
for (let year = 1900; year <= 2000; year++) {
  events.push({
    id: `e${year}`,
    title: `Event ${year}`,
    date: `${year}`,
    tags: [year % 2 ? 'odd' : 'even'],
  });
}
const data: TimelineDefinition = {
  title: 'Test',
  events,
  tags: [
    { id: 'odd', group: 'kind' },
    { id: 'even', group: 'kind' },
  ],
  tagGroups: [{ id: 'kind', label: 'Kind' }],
};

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

const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const button = (label: string) => find(`button[aria-label="${label}"]`);

function start(options = {}) {
  const timeline = createTimeline(document.body, { data, ...options });
  // The view itself, because the screen only catches up on the next frame.
  const year = (time: number) => 1 + time / (365.2425 * 24 * 60 * 60);
  const range = () => ({ from: year(timeline.view.start), to: year(timeline.view.end) });
  const middle = () => (range().from + range().to) / 2;
  const width = () => range().to - range().from;
  const press = (selector: string, key: string) =>
    find(selector).dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
  return { timeline, range, middle, width, press };
}

describe('keeping your place', () => {
  it('stays at the same dates when events are added', () => {
    const { timeline, range, middle } = start();
    timeline.showRange('1940', '1950');
    const before = middle();
    const later = { id: 'later', title: 'Much later', date: '2300' };
    timeline.update({ data: { ...data, events: [...events, later] } });
    expect(Math.abs(middle() - before)).toBeLessThan(0.1);
    expect(range().to).toBeLessThan(1980);
  });

  it('stays at the same dates when events are filtered out', () => {
    const { timeline, middle } = start();
    timeline.showRange('1940', '1950');
    const before = middle();
    timeline.showTags(['odd']);
    expect(Math.abs(middle() - before)).toBeLessThan(0.1);
  });

  it('keeps showing everything when nothing was zoomed', () => {
    const { timeline, range } = start();
    timeline.update({ data: { ...data, events: [...events, { title: 'Later', date: '2300' }] } });
    expect(range().from).toBeLessThanOrEqual(1900);
    expect(range().to).toBeGreaterThanOrEqual(2300);
  });

  it('starts again when the new data has nothing at those dates', () => {
    const { timeline, range } = start();
    timeline.showRange('1940', '1950');
    timeline.update({
      data: {
        title: 'Other',
        events: [
          { title: 'A', date: '1000' },
          { title: 'B', date: '1200' },
        ],
      },
    });
    expect(range().from).toBeLessThanOrEqual(1000);
    expect(range().to).toBeGreaterThanOrEqual(1200);
  });

  it('stays exactly where it is when nothing that sets the scale has changed', () => {
    const gaps = [{ start: '1960', end: '1990' }];
    const near = events.filter(({ date }) => Number(date) <= 1960 || Number(date) >= 1990);
    const undated: EventDefinition = { title: 'Long ago', position: 'start' };
    const before = { ...data, events: [undated, ...near], gaps };
    const { timeline } = start({ data: before });
    timeline.showRange('1940', '1950');
    const { view } = timeline;
    timeline.update({ data: { ...before, title: 'Renamed' } });
    expect(timeline.view).toEqual(view);
  });

  it('keeps the focus on the selected event when zooming merges its card', () => {
    const { timeline } = start();
    timeline.showRange('1940', '1943');
    timeline.select('e1942');
    const card = find('.cg-selected');
    expect(card.classList.contains('cg-merged')).toBe(false);
    card.focus();
    timeline.fit();
    timeline.update({});
    expect(card.isConnected).toBe(false);
    expect(document.activeElement).toBe(find('.cg-selected'));
    expect(find('.cg-selected').classList.contains('cg-merged')).toBe(true);
  });

  it('keeps the selected event while it is still there', () => {
    const { timeline } = start();
    timeline.showRange('1940', '1950');
    timeline.select('e1945');
    timeline.showTags(['odd']);
    expect(find('.cg-selected').textContent).toContain('1945');
    timeline.showTags(['even']);
    expect(document.querySelector('.cg-selected')).toBeNull();
  });
});

describe('the zoom', () => {
  it('works from the buttons and the keyboard', () => {
    const { width, press } = start();
    const whole = width();
    button('Zoom in').click();
    const nearer = width();
    expect(nearer).toBeLessThan(whole);
    button('Zoom out').click();
    expect(width()).toBeCloseTo(whole);
    press('.cg-stage', '+');
    expect(width()).toBeCloseTo(nearer);
    press('.cg-stage', '-');
    expect(width()).toBeCloseTo(whole);
  });

  it('works from the keyboard on the overview', () => {
    const { range, width, press } = start();
    const whole = width();
    press('.cg-window', '+');
    press('.cg-window', '+');
    press('.cg-window', '+');
    const near = width();
    expect(near).toBeLessThan(whole);
    press('.cg-window', 'Home');
    const { from } = range();
    expect(from).toBeLessThan(1901);
    press('.cg-window', 'PageDown');
    expect(range().from).toBeCloseTo(from + near * 0.8);
    press('.cg-window', 'PageUp');
    expect(range().from).toBeCloseTo(from);
    press('.cg-window', 'End');
    expect(range().to).toBeGreaterThan(2000);
    press('.cg-window', '-');
    expect(width()).toBeGreaterThan(near);
  });
});

it('goes back one step at a time with Escape', () => {
  const { timeline, press } = start();
  timeline.open('e1900');
  press('.cg-stage', 'Escape');
  expect(timeline.state.open).toBeNull();
  expect(find('.cg-selected')).not.toBeNull();
  press('.cg-stage', 'Escape');
  expect(document.querySelector('.cg-selected')).toBeNull();
  find('.cg-merged').click();
  expect(timeline.depth).toBe(1);
  press('.cg-stage', 'Escape');
  // The card that was open stays selected.
  expect(timeline.depth).toBe(0);
});

it('steps through what the search found, and round again', () => {
  const { timeline } = start();
  timeline.search('event 191');
  const said = () => find('.cg-selected').textContent;
  timeline.showRange('1908', '1922');
  timeline.nextMatch();
  expect(said()).toContain('1910');
  button('Next match').click();
  expect(said()).toContain('1911');
  button('Previous match').click();
  timeline.previousMatch();
  expect(said()).toContain('1919');
  timeline.nextMatch();
  expect(said()).toContain('1910');
});

it('names what it was asked for and does not have', () => {
  const { timeline } = start();
  expect(() => timeline.splitInto('sort')).toThrow('There is no tag group "sort".');
  expect(() => timeline.open('e1')).toThrow('There is no event "e1".');
  expect(() => timeline.select('e1')).toThrow('There is no event "e1".');
  expect(() => timeline.showRange('1950', '1940')).toThrow('"1940" is before "1950".');
});

it('puts back the usual era when a custom one is taken away', () => {
  const eras = [{ title: 'Middle', start: '1930', end: '1960' }];
  const cleanUp = vi.fn();
  const era = (element: HTMLElement) => {
    element.textContent = 'Custom';
    return cleanUp;
  };
  const { timeline } = start({ data: { ...data, eras }, components: { era } });
  expect(find('.cg-era').textContent).toBe('Custom');
  timeline.update({ components: {} });
  expect(cleanUp).toHaveBeenCalledOnce();
  expect(find('.cg-era').textContent).toContain('Middle');
  expect(find('.cg-era').textContent).not.toContain('Custom');
});

it('allows a custom card written as a short function that returns something', () => {
  const card = (element: HTMLElement) => (element.textContent = 'Custom') as unknown as undefined;
  const { timeline } = start({ components: { card } });
  timeline.showRange('1940', '1943');
  timeline.select('e1941');
  timeline.destroy();
  expect(document.body.childElementCount).toBe(0);
});

it('draws icons that are pictures, and leaves out ones that are not safe', () => {
  const tags = [
    { id: 'odd', icon: 'https://example.com/odd.svg' },
    { id: 'even', icon: 'data:image/' },
  ];
  start({ data: { ...data, tags } });
  button('View options').click();
  const [picture] = document.querySelectorAll<HTMLImageElement>('.cg-options .cg-mark img');
  expect(picture!.src).toBe('https://example.com/odd.svg');
  expect(picture!.alt).toBe('');
});
