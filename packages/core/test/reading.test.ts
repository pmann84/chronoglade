// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTimeline, type TimelineDefinition, type TimelineOptions } from '../src/index';
import { parseTimeline } from '../src/data';
import { splitIntoSections } from '../src/reading';

const data: TimelineDefinition = {
  title: 'Test',
  tags: [
    { id: 'sea', label: 'Sea' },
    { id: 'land', label: 'Land' },
  ],
  eras: [
    { title: 'Long', start: '1900', end: '1990' },
    { title: 'Inner', start: '1920', end: '1930' },
    { title: 'Quiet', start: '1991', end: '1994' },
  ],
  events: [
    { id: 'myth', title: 'Myth', position: 'start' },
    { id: 'a', title: 'Alpha', date: '1910', tags: ['sea'], summary: 'First' },
    { id: 'b', title: 'Beta', date: '1925', tags: ['land'] },
    { id: 'c', title: 'Gamma', date: '1950', tags: ['sea'] },
    { id: 'd', title: 'Delta', date: '1999' },
  ],
};
const start = (options: Partial<TimelineOptions> = {}) =>
  createTimeline(document.body, { data, ...options });
const reader = () => document.querySelector<HTMLElement>('.cg-reader')!;
const visible = (selector: string) =>
  [...reader().querySelectorAll<HTMLElement>(selector)]
    .filter((node) => !node.closest('[hidden]'))
    .map((node) => node.textContent);
const toggle = () => document.querySelector<HTMLButtonElement>('.chronoglade button')!;

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it('puts events under the era that started last, and keeps eras with no events', () => {
  const sections = splitIntoSections(parseTimeline(data));
  expect(sections.map(({ heading, events }) => [heading, events.map((e) => e.id)])).toEqual([
    ['Undated', ['myth']],
    ['Long', ['a']],
    ['Inner', ['b']],
    ['Long', ['c']],
    ['Quiet', []],
    ['Outside the eras', ['d']],
  ]);
  expect(splitIntoSections(parseTimeline({ ...data, eras: [] }))).toHaveLength(1);
});

it('swaps the timeline for a list without the theme, and back', () => {
  const onStateChange = vi.fn();
  const timeline = start({ theme: { colors: { text: 'red' } }, onStateChange });
  const root = document.querySelector<HTMLElement>('.chronoglade')!;
  expect(reader().hidden).toBe(true);
  expect(toggle().textContent).toBe('Read as a list');

  toggle().focus();
  toggle().click();
  expect(timeline.state.reading).toBe(true);
  expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ reading: true }));
  expect(root.style.getPropertyValue('--cg-text')).toBe('');
  expect(document.querySelector<HTMLElement>('.cg-body')!.hidden).toBe(true);
  expect(visible('li strong')).toEqual(['Myth', 'Alpha', 'Beta', 'Gamma', 'Delta']);
  expect(document.activeElement).toBe(toggle());

  // An update about something else leaves it as it is.
  timeline.update({ theme: { colors: { text: 'blue' } } });
  expect(timeline.state.reading).toBe(true);
  expect(root.style.getPropertyValue('--cg-text')).toBe('');

  toggle().click();
  expect(reader().hidden).toBe(true);
  expect(root.style.getPropertyValue('--cg-text')).toBe('blue');
  expect(document.querySelector<HTMLElement>('.cg-body')!.hidden).toBe(false);
});

it('searches, filters and goes to events in the list', () => {
  const timeline = start({ reading: true });
  timeline.search('alpha');
  expect(visible('li strong')).toEqual(['Alpha']);
  expect(visible('h3')).toEqual(['Long']);
  expect(visible('[role=status]')).toEqual(['1 of 5 events']);

  timeline.search('');
  timeline.showTags(['sea']);
  expect(visible('li strong')).toEqual(['Alpha', 'Gamma']);

  // Opening an event brings it back, whatever was left out.
  timeline.search('alpha');
  timeline.open('b');
  expect(document.activeElement!.querySelector('strong')!.textContent).toBe('Beta');
  expect(timeline.state).toMatchObject({ query: '', tags: null, open: null });
});

it('can be used without the switch or the search', () => {
  const timeline = start({ controls: { reading: false, search: false } });
  expect(toggle().hidden).toBe(true);
  timeline.setReading(true);
  expect(reader().hidden).toBe(false);
  expect(reader().querySelector<HTMLElement>('[role=search]')!.hidden).toBe(true);
});
