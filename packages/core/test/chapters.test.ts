// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { topLevel } from '../src/axis.js';
import { placeChapters, type Chapter } from '../src/chapters.js';
import {
  createTimeline,
  parseTimeline,
  type TimelineDefinition,
  type TimelineOptions,
} from '../src/index.js';
import { Viewport } from '../src/viewport.js';

const chapter = (title: string, from: number, to: number, parts: Chapter[] = []): Chapter => ({
  ...{ id: null, title, dateLabel: title, start: 0, end: 0, from, to, parts },
});
const spread = (count: number, from: number, to: number) =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * i) / count);
const grouping = (at: number[], chapters: Chapter[], more = {}) => ({
  ...{ at, order: at.map((_, i) => i), chapters, size: 100, leastSize: 60, gap: 10 },
  ...{ layers: 1, sides: 1 as const, room: 1000, start: 0 },
  ...more,
});

describe('groups by chapter', () => {
  it('gives one card to a chapter with no room for more', () => {
    const at = [...spread(20, 0, 80), ...spread(20, 80, 180)];
    const cards = placeChapters(grouping(at, [chapter('A', 0, 80), chapter('B', 80, 180)]))!;
    expect(cards.map((card) => card.chapter?.title)).toEqual(['A', 'B']);
    expect(cards.map(({ size, shown }) => [size, shown])).toEqual([
      [80, 14],
      [100, 94],
    ]);
  });

  it('shows the parts once there is room, and the events after that', () => {
    const at = spread(20, 0, 200);
    const parts = [chapter('One', 0, 100), chapter('Two', 100, 200)];
    const near = placeChapters(grouping(at, [chapter('A', 0, 200, parts)]))!;
    expect(near.map((card) => card.chapter?.title)).toEqual(['One', 'Two']);
    const wide = at.map((x) => x * 11);
    const long = [chapter('One', 0, 1100), chapter('Two', 1100, 2200)];
    const cards = placeChapters(grouping(wide, [chapter('A', 0, 2200, long)]))!;
    expect(cards).toHaveLength(20);
  });

  it('shows what is in a chapter that fills the screen, even a small one', () => {
    const at = spread(20, 0, 220);
    const small = placeChapters(grouping(at, [chapter('A', 0, 220)], { room: 300 }))!;
    expect(small.length).toBeGreaterThan(1);
    expect(small.every((card) => card.chapter === null)).toBe(true);
    const parts = [chapter('One', 0, 180), chapter('Two', 180, 220)];
    const cards = placeChapters(grouping(at, [chapter('A', 0, 220, parts)], { room: 300 }))!;
    expect(cards.map((card) => card.chapter?.title)).not.toContain('One');
  });

  it('leaves the parts out when some events are in none of them', () => {
    const at = spread(20, 0, 200);
    const cards = placeChapters(
      grouping(at, [chapter('A', 0, 200, [chapter('One', 0, 100), chapter('Two', 100, 150)])]),
    )!;
    expect(cards.map((card) => card.chapter?.title)).toEqual(['A']);
  });

  it('never mixes chapters, loses an event or lets cards overlap', () => {
    for (let run = 0; run < 60; run++) {
      const scale = 1.13 ** run;
      const edges = [0, 90, 130, 400, 480, 900].map((x) => x * scale);
      const at = Array.from({ length: 200 }, (_, i) => ((i * i) % 977) * scale).sort(
        (a, b) => a - b,
      );
      const chapters = edges.slice(1).map((to, i) => chapter(`C${i}`, edges[i]!, to));
      for (const sides of [1, 2] as const) {
        const layers = sides;
        const cards = placeChapters(grouping(at, chapters, { sides, layers }));
        if (!cards) continue;
        expect(cards.flatMap(({ members }) => members).sort((a, b) => a - b)).toEqual(
          at.map((_, i) => i),
        );
        const home = (i: number) =>
          chapters.findIndex(({ from, to }) => at[i]! >= from && at[i]! < to);
        const ends = new Map<string, number>();
        for (const card of cards) {
          const { members, side, layer, shown, size } = card;
          expect(new Set(members.map(home)).size).toBe(1);
          const lane = `${side}:${layer}`;
          expect(shown).toBeGreaterThanOrEqual((ends.get(lane) ?? -Infinity) - 0.6);
          ends.set(lane, shown + size);
          // The line to it is never at an angle.
          expect(card.at).toBeGreaterThanOrEqual(shown - 14);
          expect(card.at).toBeLessThanOrEqual(shown + size - 14);
        }
      }
    }
  });
});

const events = Array.from({ length: 100 }, (_, i) => ({
  id: `e${1900 + i}`,
  title: `Event ${1900 + i}`,
  date: String(1900 + i),
  importance: i === 95 ? 3 : 0,
  tags: ['ruler'],
}));
const data: TimelineDefinition = {
  title: 'Test',
  tags: [{ id: 'ruler', many: 'rulers' }],
  eras: [
    {
      title: 'Long',
      start: '1900',
      end: '1989',
      parts: [
        { title: 'Early', start: '1900', end: '1949' },
        { title: 'Late', start: '1950', end: '1989' },
      ],
    },
    { title: 'Short', start: '1990', end: '1999' },
  ],
  events,
};

describe('short eras', () => {
  const viewport = new Viewport(topLevel(parseTimeline(data)), {
    length: 600,
    cardLength: 80,
    single: true,
  });
  const lengths = (axis: ReturnType<Viewport['axis']>) =>
    axis.level.chapters.map(({ start, end }) => axis.at(end) - axis.at(start));

  it('get room for a card, but are to scale on the overview and close up', () => {
    const { fit, fitAxis } = viewport;
    const [long, short] = lengths(viewport.axis(fit.scale));
    expect(short).toBeCloseTo(80, 0);
    expect(long! + short!).toBeLessThanOrEqual(600);
    const true_ = lengths(fitAxis);
    expect(true_[0]! / true_[1]!).toBeCloseTo(9, 1);
    const near = lengths(viewport.axis(fit.scale * 20));
    expect(near[0]! / near[1]!).toBeCloseTo(9, 1);
  });

  it('turn into dates and back', () => {
    const axis = viewport.axis(viewport.fit.scale);
    for (let position = -30; position < axis.length + 30; position += 7) {
      expect(axis.positionOf(axis.pointAt(position))).toBeCloseTo(position, 3);
    }
  });
});

it('checks the parts of an era', () => {
  const parse = (parts: unknown) => () =>
    parseTimeline({
      title: 'T',
      events: [],
      eras: [{ title: 'Era', start: '1900', end: '1950', parts }],
    } as TimelineDefinition);
  expect(parse([{ title: 'A', start: '1890', end: '1910' }])).toThrow('inside "Era"');
  expect(parse([3])).toThrow('must be an object');
  expect(
    parse([
      { title: 'A', start: '1900', end: '1920' },
      { title: 'B', start: '1915', end: '1930' },
    ]),
  ).toThrow('overlaps');
});

describe('cards for eras', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(390);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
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
    createTimeline(document.body, { data, direction: 'vertical', ...options });
  const cards = () => [...document.querySelectorAll<HTMLElement>('.cg-merged')];
  const find = (text: string) => cards().find((card) => card.textContent.includes(text))!;
  const words = (card: HTMLElement) =>
    ['title', 'date', 'more'].map((part) => card.querySelector(`.cg-${part}`)!.textContent.trim());

  it('lead with the name, then the main event and how many more', () => {
    const timeline = start();
    expect(words(find('Short'))).toEqual(['Short', 'Event 1995', '+ 9 more, 1990 – 1999']);
    expect(words(find('Early'))).toEqual(['Early', '50 rulers, 1900 – 1949', expect.any(String)]);
    find('Short').click();
    expect(document.querySelector('.cg-trail [aria-current]')!.textContent).toBe('Short');
    expect(timeline.depth).toBe(1);
  });

  it('open the main event of a group with no name, or the group', () => {
    const timeline = start({ data: { ...data, eras: [] } });
    const card = find('Event 1995');
    expect(card.querySelector('.cg-more')!.textContent).toMatch(/^\+ \d+ more, /);
    card.querySelector<HTMLElement>('.cg-title')!.click();
    expect(timeline.state.open).toBe('e1995');
    expect(timeline.depth).toBe(0);
    find('Event 1995').querySelector<HTMLElement>('.cg-more')!.click();
    expect(timeline.depth).toBe(1);
  });

  it('tell a custom component what they stand for', () => {
    const mergedCard = vi.fn();
    start({ components: { mergedCard } });
    expect(mergedCard.mock.calls.map(([, { title }]) => title as string)).toContain('Short');
  });
});
