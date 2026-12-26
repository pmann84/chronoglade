// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTimeline, parseTimeline, type TimelineDefinition } from '../src/index';
import { isImage, Look, setIcon } from '../src/theme';

const data: TimelineDefinition = {
  title: 'Test',
  tags: [
    { id: 'plain' },
    { id: 'sea', color: 'blue', icon: '⚓' },
    { id: 'air', color: 'skyblue' },
  ],
  events: [
    { id: 'none', title: 'None', date: '1900' },
    { id: 'tagged', title: 'Tagged', date: '1901', tags: ['plain', 'sea', 'air'] },
    { id: 'own', title: 'Own', date: '1902', tags: ['sea'], color: 'red' },
  ],
  eras: [
    { id: 'first', title: 'First', start: '1900', end: '1901' },
    { id: 'second', title: 'Second', start: '1901', end: '1902', color: 'pink' },
  ],
};
const model = parseTimeline(data);
const event = (id: string) => model.events.find((e) => e.id === id)!;

describe('colours and icons', () => {
  it('come from the event, then from its first tag that has one', () => {
    const look = new Look(model);
    expect(look.event(event('none'))).toEqual({ color: null, icon: null });
    expect(look.event(event('tagged'))).toEqual({ color: 'blue', icon: '⚓' });
    expect(look.event(event('own'))).toEqual({ color: 'red', icon: '⚓' });
  });

  it('come from the theme when it has them', () => {
    const look = new Look(model, {
      tags: { sea: { color: 'navy' } },
      events: { own: { color: 'gold', icon: '★' } },
      eras: { second: { color: 'grey' } },
      colors: { eras: ['green', 'brown'] },
    });
    expect(look.event(event('tagged'))).toEqual({ color: 'navy', icon: '⚓' });
    expect(look.event(event('own'))).toEqual({ color: 'gold', icon: '★' });
    expect(model.eras.map((era, i) => look.era(era, i))).toEqual(['green', 'grey']);
  });

  it('are shared by a merged card only when all its events agree', () => {
    const look = new Look(model);
    expect(look.shared([event('tagged'), event('tagged')])).toBe('blue');
    expect(look.shared([event('tagged'), event('own')])).toBeNull();
  });
});

it('refuses card sizes that would not work', () => {
  expect(() => new Look(model, { cards: { width: 0 } })).toThrow(/cards\.width must be from 80/);
  expect(() => new Look(model, { cards: { gap: NaN } })).toThrow(/cards\.gap/);
});

it('tells images from text', () => {
  expect(['/a.svg', './a', 'https://example.com/a', 'flag.PNG'].every(isImage)).toBe(true);
  expect(['⚓', 'WW2', 'a.b'].some(isImage)).toBe(false);
  const holder = document.createElement('span');
  setIcon(holder, 'javascript:alert(1)//.png');
  expect(holder.hidden).toBe(true);
  expect(holder.childElementCount).toBe(0);
});

describe('on the page', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('rounds cards and buttons separately', () => {
    createTimeline(document.body, {
      data,
      theme: { cards: { corners: 4 }, buttons: { corners: 0 } },
    });
    const { style } = document.querySelector<HTMLElement>('.chronoglade')!;
    expect(style.getPropertyValue('--cg-corners')).toBe('4px');
    expect(style.getPropertyValue('--cg-button-corners')).toBe('0px');
    const tooRound = { buttons: { corners: 100 } };
    expect(() => createTimeline(document.body, { data, theme: tooRound })).toThrow(RangeError);
  });

  it('changes and goes back to the default', () => {
    const timeline = createTimeline(document.body, {
      data,
      theme: { colors: { accent: 'teal' }, dark: true, cards: { width: 120 } },
    });
    const root = document.querySelector<HTMLElement>('.chronoglade')!;
    const width = () => document.querySelector<HTMLElement>('.cg-card')!.style.width;
    expect(root.style.getPropertyValue('--cg-accent')).toBe('teal');
    expect(width()).toBe('120px');
    timeline.update({ theme: {} });
    expect(root.style.getPropertyValue('--cg-accent')).toBe('');
    expect(width()).toBe('200px');
  });

  it('keeps icons out of what a screen reader says', () => {
    createTimeline(document.body, { data });
    const card = [...document.querySelectorAll('.cg-event')].find((node) =>
      node.textContent!.includes('Tagged'),
    )!;
    expect(card.querySelector('.cg-mark')!.textContent).toBe('⚓');
    expect(card.getAttribute('aria-label')).toMatch(/^Tagged, 1901/);
  });
});
