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
      node.textContent.includes('Tagged'),
    )!;
    expect(card.querySelector('.cg-mark')!.textContent).toBe('⚓');
    expect(card.getAttribute('aria-label')).toMatch(/^Tagged, 1901/);
  });
});

describe('shapes and artwork', () => {
  const eras: TimelineDefinition = {
    ...data,
    eras: [{ id: 'first', title: 'First', start: '1900', end: '1903' }],
  };
  const everything = {
    background: 'linear-gradient(red, blue)',
    line: { width: 6, color: 'teal', edge: 'white', wave: { size: 4, length: 300 } },
    dots: 'ring',
    groups: 'plain',
    overview: 'area',
    heading: { image: 'https://example.com/wings.svg' },
    fonts: { titleWeight: 400 },
    buttons: { floating: true, background: 'black', text: 'white' },
    eras: { first: { color: 'red', icon: 'https://example.com/fish.svg' } },
    events: { own: { image: 'https://example.com/sun.svg' } },
  } as const;
  let element: HTMLElement;
  let timeline: ReturnType<typeof createTimeline>;

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    element = document.createElement('div');
    document.body.append(element);
    timeline = createTimeline(element, { data: eras, theme: everything });
  });

  afterEach(() => {
    timeline.destroy();
    element.remove();
    vi.restoreAllMocks();
  });

  const root = () => element.querySelector<HTMLElement>('.chronoglade') ?? element;

  it('are used, and all go away with the theme', () => {
    expect(root().className).toMatch(/cg-textured.*cg-rings.*cg-plain-groups.*cg-floating/);
    expect(root().style.getPropertyValue('--cg-title-weight')).toBe('400');
    expect(element.querySelectorAll('.cg-line path')).toHaveLength(2);
    expect(element.querySelector('.cg-area')).not.toBeNull();
    timeline.update({ theme: {} });
    expect(root().className).not.toMatch(/cg-(textured|rings|plain-groups|floating)/);
    expect(root().getAttribute('style') ?? '').toBe('--cg-details-width: 340px;');
    expect(element.querySelectorAll('.cg-line path')).toHaveLength(0);
    expect(element.querySelector('.cg-area')).toBeNull();
  });

  it('put an event’s own artwork before its photos', () => {
    const look = new Look(model, everything);
    expect(look.image(event('own'))).toBe('https://example.com/sun.svg');
    expect(look.image(event('none'))).toBeNull();
    expect(look.eraMark('first')).toEqual({
      color: 'red',
      icon: 'https://example.com/fish.svg',
      image: null,
    });
    expect(look.eraMark(null)).toEqual({ color: null, icon: null, image: null });
  });

  it('draw a stripe that moves along with a straight line', () => {
    const line = { width: 5, stripe: { color: 'red', dash: 8, gap: 4 } };
    timeline.update({ theme: { line, dots: 'diamond', frame: 'double' } });
    expect(root().className).toMatch(/cg-diamonds.*cg-double/);
    expect(root().style.getPropertyValue('--cg-stripe')).toBe('red');
    const stripe = element.querySelector('.cg-stripe')!;
    expect(stripe.getAttribute('stroke-dasharray')).toBe('8 4');
    // Straight, so every point is as far across as the first.
    const across = [...stripe.getAttribute('d')!.matchAll(/[ML]\S+ (\S+?)(?=L|$)/g)];
    expect(new Set(across.map(([, y]) => y)).size).toBe(1);
    const look = new Look(model, { line });
    look.follow(0, 1);
    look.follow(30, 1);
    expect(look.phase).toBe(6);
    expect(look.bend(5)).toBeCloseTo(0);
  });

  it('fit a whole number of dashes in each bend', () => {
    const stripe = { color: 'red', dash: 7, gap: 6 };
    timeline.update({ theme: { line: { wave: { size: 4, length: 300 }, stripe } } });
    const dashes = element.querySelector('.cg-stripe')!.getAttribute('stroke-dasharray')!;
    const [dash, gap] = dashes.split(' ').map(Number);
    expect((300 / (dash! + gap!)) % 1).toBeCloseTo(0);
  });

  it('show an event’s artwork in its details when it has no photos', () => {
    timeline.open('own');
    const drawing = element.querySelector('.cg-details .cg-drawing')!;
    expect(drawing.getAttribute('aria-hidden')).toBe('true');
    expect(drawing.querySelector('img')!.src).toBe('https://example.com/sun.svg');
    timeline.open('none');
    expect(element.querySelector('.cg-details .cg-drawing')).toBeNull();
  });

  it('use an era’s wider image instead of its icon', () => {
    const first = { icon: '🐟', image: 'https://example.com/sea.svg' };
    expect(new Look(model, { eras: { first } }).eraMark('first').image).toBe(first.image);
  });

  it('bend the line along with a pan, but not with a zoom', () => {
    const look = new Look(model, everything);
    look.follow(0, 1);
    const before = look.bend(110);
    look.follow(30, 1);
    expect(look.bend(80)).toBeCloseTo(before);
    look.follow(500, 2);
    expect(look.bend(80)).toBeCloseTo(before);
  });

  it('must be in range', () => {
    expect(() => new Look(model, { line: { width: 40 } })).toThrow('line.width');
    expect(() => new Look(model, { line: { wave: { size: 4, length: 1 } } })).toThrow(
      'wave.length',
    );
    expect(() => new Look(model, { line: { stripe: { color: 'red', dash: 0 } } })).toThrow(
      'stripe.dash',
    );
  });
});
