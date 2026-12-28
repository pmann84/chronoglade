// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTimeline, type LayoutChoice, type TimelineOptions } from '../src/index';
import { shapeFor } from '../src/shape';

const data = {
  title: 'Test',
  events: [
    { id: 'a', title: 'A', date: '1900' },
    { id: 'b', title: 'B', date: '1950' },
    { id: 'c', title: 'C', date: '2000' },
  ],
};
const layouts: LayoutChoice[] = [
  { when: { maxWidth: 599 }, direction: 'vertical' },
  { when: { shape: 'tall' }, direction: 'vertical', details: 'pane' },
  { when: { minWidth: 1200, minHeight: 700 }, details: 'dialog', detailsWidth: 500 },
  { when: { maxHeight: 300 }, details: 'panel' },
];

const usual = {
  cards: 'both-sides',
  trackNames: 'above',
  splitBy: undefined,
  display: 'groups',
} as const;

let size = { width: 1000, height: 600 };
beforeEach(() => {
  size = { width: 1000, height: 600 };
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.height);
});
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const root = () => document.querySelector<HTMLElement>('.chronoglade')!;
const details = () => document.querySelector<HTMLElement>('.cg-details')!;
const button = (label: string) =>
  document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;

it('takes the first layout that fits, and the options for the rest', () => {
  const options: TimelineOptions = { data, layouts, details: 'pane', detailsWidth: 300 };
  const at = (width: number, height: number) => shapeFor(options, width, height);
  expect(at(400, 800)).toEqual({
    direction: 'vertical',
    details: 'pane',
    detailsWidth: 300,
    ...usual,
  });
  expect(at(800, 900).direction).toBe('vertical');
  expect(at(1300, 800)).toEqual({
    direction: 'horizontal',
    details: 'dialog',
    detailsWidth: 500,
    ...usual,
  });
  expect(at(1000, 250).details).toBe('panel');
  expect(at(1000, 600)).toEqual({
    direction: 'horizontal',
    details: 'pane',
    detailsWidth: 300,
    ...usual,
  });
  expect(shapeFor({ data }, 10, 10)).toEqual({
    direction: 'horizontal',
    details: 'panel',
    detailsWidth: 340,
    ...usual,
  });
});

it('says which layout has a mistake, and leaves the page alone', () => {
  const make = (options: object) => () => createTimeline(document.body, { data, ...options });
  expect(make({ details: 'popup' })).toThrow('`details` must be');
  expect(make({ layouts: [{}, { direction: 'up' }] })).toThrow('`layouts[1].direction`');
  expect(make({ layouts: [{ detailsWidth: 20 }] })).toThrow('`layouts[0].detailsWidth`');
  expect(make({ layouts: [{ cards: 'left' as 'one-side' }] })).toThrow('`layouts[0].cards`');
  expect(make({ layouts: {} })).toThrow('must be a list');
  expect(document.querySelector('.chronoglade')).toBeNull();
});

it('keeps a pane beside the timeline, with or without an event', () => {
  const timeline = createTimeline(document.body, { data, details: 'pane' });
  expect(details().hidden).toBe(false);
  expect(details().textContent).toContain('3 events, 1900');
  expect(details().querySelector<HTMLElement>('.cg-details-body')!.hidden).toBe(true);
  timeline.open('b');
  expect(details().querySelector('h2')!.textContent).toBe('B');
  expect(details().querySelector<HTMLElement>('.cg-details-empty')!.hidden).toBe(true);
  timeline.close();
  expect(details().hidden).toBe(false);
  expect(timeline.state.open).toBeNull();

  timeline.update({ controls: { details: false } });
  expect(details().hidden).toBe(true);
  expect(root().classList.contains('cg-paned')).toBe(false);
  timeline.update({ controls: {} });
  expect(root().classList.contains('cg-paned')).toBe(true);
  timeline.setReading(true);
  expect(root().classList.contains('cg-paned')).toBe(false);
  expect(details().hidden).toBe(true);
});

it('blocks everything behind a dialog until it closes', () => {
  const timeline = createTimeline(document.body, { data, details: 'dialog' });
  const body = document.querySelector('.cg-body')!;
  expect(details().hidden).toBe(true);
  timeline.open('b');
  expect(details().getAttribute('role')).toBe('dialog');
  expect(details().contains(document.activeElement)).toBe(true);
  expect(body.hasAttribute('inert')).toBe(true);
  document.querySelector<HTMLElement>('.cg-shade')!.click();
  expect(details().hidden).toBe(true);
  expect(body.hasAttribute('inert')).toBe(false);
  timeline.open('c');
  timeline.update({ details: 'panel' });
  expect(body.hasAttribute('inert')).toBe(false);
  expect(details().hasAttribute('role')).toBe(false);
});

it('switches layouts with the size, and keeps the open event and the focus', () => {
  const timeline = createTimeline(document.body, { data, layouts });
  expect(root().dataset['direction']).toBe('horizontal');
  timeline.open('b');
  button('Next event').focus();
  size = { width: 700, height: 900 };
  timeline.update({});
  expect(root().dataset['direction']).toBe('vertical');
  expect(details().classList.contains('cg-pane')).toBe(true);
  expect(document.activeElement).toBe(button('Next event'));
  expect(timeline.state.open).toBe('b');
  size = { width: 400, height: 900 };
  timeline.update({});
  expect(details().classList.contains('cg-pane')).toBe(false);
  expect(details().hidden).toBe(false);
  expect(details().querySelector('h2')!.textContent).toBe('B');
});

it('uses a panel where there is no room for a pane', () => {
  size = { width: 500, height: 600 };
  createTimeline(document.body, { data, details: 'pane' });
  expect(root().classList.contains('cg-paned')).toBe(false);
  expect(details().hidden).toBe(true);
});

it('puts the cards on one side of the line when asked to', () => {
  const timeline = createTimeline(document.body, { data, direction: 'vertical' });
  const sides = () =>
    new Set(
      [...document.querySelectorAll<HTMLElement>('.cg-card')].map((card) => card.style.left[0]),
    ).size;
  expect(sides()).toBe(2);
  timeline.update({ cards: 'one-side' });
  expect(sides()).toBe(1);
  timeline.update({ cards: 'both-sides' });
  expect(sides()).toBe(2);
});

describe('tracks and the display', () => {
  const tagged = {
    ...data,
    tagGroups: [{ id: 'place', label: 'Places' }],
    tags: [
      { id: 'north', label: 'North', group: 'place', color: 'red' },
      { id: 'south', label: 'South', group: 'place' },
    ],
    events: [
      { id: 'a', title: 'A', date: '1900', tags: ['north'] },
      { id: 'b', title: 'B', date: '1950', tags: ['south'] },
      { id: 'c', title: 'C', date: '2000', tags: ['north', 'south'] },
      { id: 'd', title: 'D', date: '1990' },
    ],
  };
  const choices: LayoutChoice[] = [
    { when: { maxWidth: 599 }, direction: 'vertical' },
    { splitBy: 'place', trackNames: 'beside', display: 'events' },
  ];
  const names = () => {
    const column = document.querySelector<HTMLElement>('.cg-track-names')!;
    return column.hidden ? null : [...column.children].map((name) => name.textContent);
  };
  const resize = (timeline: ReturnType<typeof createTimeline>, width: number) => {
    size = { width, height: 600 };
    timeline.update({});
  };

  it('follow the layout', () => {
    const timeline = createTimeline(document.body, { data: tagged, layouts: choices });
    expect(timeline.state).toMatchObject({ splitBy: 'place', display: 'events' });
    expect(names()).toEqual(['North', 'South', 'Other']);
    resize(timeline, 400);
    expect(timeline.state).toMatchObject({ splitBy: null, display: 'groups' });
    expect(names()).toBeNull();
    resize(timeline, 1000);
    expect(timeline.state).toMatchObject({ splitBy: 'place', display: 'events' });
  });

  it('stay as someone has picked them', () => {
    const timeline = createTimeline(document.body, { data: tagged, layouts: choices });
    timeline.splitInto(null);
    timeline.setDisplay('groups');
    expect(names()).toBeNull();
    resize(timeline, 400);
    resize(timeline, 1000);
    expect(timeline.state).toMatchObject({ splitBy: null, display: 'groups' });
  });

  it('need a tag group that is there', () => {
    const make = (options: Partial<TimelineOptions>) => () =>
      createTimeline(document.body, { data: tagged, ...options });
    expect(make({ layouts: [{ splitBy: 'nothing' }] })).toThrow('`layouts[0].splitBy`');
    expect(make({ quickFilter: 'nothing' })).toThrow('`quickFilter`');
    expect(make({ trackNames: 'left' as 'above' })).toThrow('`trackNames`');
  });

  it('have a button for each tag that shows only its events', () => {
    const timeline = createTimeline(document.body, { data: tagged, quickFilter: 'place' });
    const row = document.querySelector('.cg-quick')!;
    expect(row.getAttribute('aria-label')).toBe('Places');
    const buttons = [...row.querySelectorAll('button')];
    const pressed = () =>
      buttons.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
    expect(buttons.map((b) => b.textContent)).toEqual(['All', 'North', 'South']);
    expect(pressed()).toEqual(['All']);
    buttons[1]!.click();
    expect(timeline.state.tags).toEqual(['north']);
    expect(pressed()).toEqual(['North']);
    expect(document.querySelectorAll('.cg-event')).toHaveLength(2);
    buttons[2]!.click();
    expect(timeline.state.tags).toEqual(['south']);
    // Pressing it again shows everything.
    buttons[2]!.click();
    expect(timeline.state.tags).toBeNull();
    expect(pressed()).toEqual(['All']);
    timeline.update({ quickFilter: undefined });
    expect(document.querySelector<HTMLElement>('.cg-quick')!.hidden).toBe(true);
  });
});
