import { describe, expect, it } from 'vitest';
import { focusLevel, topLevel } from '../src/axis';
import { parseTimeline, type EventDefinition } from '../src/data';
import { placeBars, placeCards } from '../src/layout';
import { Viewport } from '../src/viewport';

const events: EventDefinition[] = [
  { title: 'Myth', position: 'start' },
  { title: 'First', id: 'first', date: '1900' },
  { title: 'Unknown', position: { after: 'first' } },
  { title: 'Second', date: '1950' },
  { title: 'Third', date: '2000' },
  { title: 'End', position: 'end' },
];
const model = parseTimeline({ title: 'T', events });
const frame = { length: 1000, cardLength: 100 };

describe('axis and viewport', () => {
  const viewport = new Viewport(topLevel(model), frame);

  it('puts events in order at any zoom, and keeps undated stretches the same size', () => {
    for (const scale of [viewport.fit.scale, viewport.fit.scale * 1000]) {
      const axis = viewport.axis(scale);
      const places = model.events.map((_, i) => axis.eventAt(i));
      expect(places).toEqual([...places].sort((a, b) => a - b));
      expect(axis.stretchLengths).toEqual([50, 50, 50]);
    }
  });

  it('turns positions into points and back, in time and in stretches', () => {
    const axis = viewport.axis(viewport.fit.scale);
    for (let position = -50; position < axis.length + 50; position += 7) {
      expect(axis.positionOf(axis.pointAt(position))).toBeCloseTo(position, 3);
    }
  });

  it('fits everything on screen', () => {
    const axis = viewport.axis(viewport.fit.scale);
    expect(axis.eventAt(0) - viewport.fit.left).toBeGreaterThan(0);
    expect(axis.eventAt(5) - viewport.fit.left).toBeLessThan(1000);
  });

  it('keeps what is under the pointer still while zooming', () => {
    const before = viewport.axis(viewport.fit.scale).pointAt(viewport.fit.left + 600);
    const camera = viewport.zoom(viewport.fit, 5, 600);
    expect(viewport.axis(camera.scale).positionOf(before) - camera.left).toBeCloseTo(600, 3);
  });

  it('does not slide sideways when it is already zoomed in as far as it goes', () => {
    const closest = viewport.zoom(viewport.fit, 1e12, 300);
    expect(viewport.zoom(closest, 2, 900)).toEqual(closest);
  });

  it('shows the same middle after the screen changes size', () => {
    const camera = viewport.zoom(viewport.fit, 8, 500);
    const narrow = new Viewport(viewport.level, { length: 400, cardLength: 60 });
    const moved = narrow.carryOver(viewport, camera);
    const middle = (v: Viewport, c: typeof camera) =>
      v.axis(c.scale).timeAt(c.left + v.frame.length / 2);
    expect(middle(narrow, moved)).toBeCloseTo(middle(viewport, camera), 0);
  });

  it('spreads out events that share a date when they are opened', () => {
    const same = parseTimeline({
      title: 'Same day',
      events: Array.from({ length: 5 }, (_, i) => ({ title: `${i}`, date: '1944-06-06' })),
    });
    const level = focusLevel(same, 'Day', same.events, true);
    expect(level.ordered).toBe(true);
    const axis = new Viewport(level, frame).axis(1);
    expect(same.events.map((_, i) => axis.eventAt(i))).toEqual([25, 75, 125, 175, 225]);
  });
});

describe('shortened gaps', () => {
  const definition = {
    title: 'T',
    events: ['1', '1000', '1010', '1020'].map((date) => ({ title: date, date })),
    gaps: [{ start: '1', end: '1000' }],
  };
  const short = parseTimeline(definition);
  const viewport = new Viewport(topLevel(short), frame);
  const { fit, fitAxis } = viewport;

  it('gives the room that a gap would take to everything else', () => {
    const places = short.events.map((_, i) => fitAxis.eventAt(i));
    expect(places[1]! - places[0]!).toBeLessThan(100);
    expect(places[2]! - places[1]!).toBeGreaterThan(300);
    // The first and last events are where they are without a gap.
    const plain = new Viewport(topLevel(parseTimeline({ ...definition, gaps: [] })), frame);
    expect(fitAxis.length).toBeCloseTo(plain.fitAxis.length, 3);
  });

  it('keeps a gap the same size at any zoom, and leaves it to scale when that is smaller', () => {
    const size = (scale: number) => {
      const axis = viewport.axis(scale);
      return axis.at(short.gaps[0]!.end) - axis.at(short.gaps[0]!.start);
    };
    expect(size(fit.scale)).toBeCloseTo(32, 3);
    expect(size(fit.scale * 5000)).toBeCloseTo(32, 1);
    expect(size(fit.scale / 5000)).toBeLessThan(32);
  });

  it('turns positions into times and back, in a gap and on both sides', () => {
    for (let position = -40; position < fitAxis.length + 40; position += 7) {
      expect(fitAxis.positionOf(fitAxis.pointAt(position))).toBeCloseTo(position, 3);
    }
  });

  it('shows the dates that are asked for when there is a gap between them', () => {
    const range = { start: short.start, end: short.events[2]!.at };
    const { start, end } = viewport.view(viewport.show(range));
    expect(start / 86_400).toBeCloseTo(range.start / 86_400, 0);
    expect(end / 86_400).toBeCloseTo(range.end / 86_400, 0);
  });
});

describe('placeCards', () => {
  const count = 3000;
  const at = Array.from({ length: count }, (_, i) => i * 7 + (i % 5));
  const importance = at.map((_, i) => (i % 100 === 50 ? 5 : 0));
  const cards = placeCards(at, importance, 100, 2);

  it('gives every event exactly one place', () => {
    const members = cards.flatMap((card) => card.members).sort((a, b) => a - b);
    expect(members).toEqual(at.map((_, i) => i));
  });

  it('never overlaps two cards in a layer', () => {
    const last = new Map<string, number>();
    for (const card of cards) {
      const lane = `${card.side}/${card.layer}`;
      expect(card.shown - (last.get(lane) ?? -Infinity)).toBeGreaterThanOrEqual(100);
      last.set(lane, card.shown);
    }
  });

  it('merges only events that are close together, so that zooming in splits them', () => {
    for (const { members } of cards) {
      expect(at[members[members.length - 1]!]! - at[members[0]!]!).toBeLessThan(100);
    }
  });

  it('keeps important events on their own while others merge', () => {
    for (let i = 50; i < count; i += 100) {
      expect(cards.find((card) => card.members.includes(i))!.members).toEqual([i]);
    }
    expect(cards.some((card) => card.members.length > 1)).toBe(true);
  });

  const alone = (positions: number[], sections?: number[]) =>
    placeCards(
      positions,
      positions.map(() => 0),
      100,
      1,
      1,
      sections,
    ).map(({ members, shown }) => [members, shown]);

  it('moves a card along when there is empty space after it, instead of merging', () => {
    expect(alone([0, 60, 300])).toEqual([
      [[0], 0],
      [[1], 100],
      [[2], 300],
    ]);
    // It would be too far from its event, or in the way of the next one.
    expect(alone([0, 5, 300])[0]).toEqual([[0, 1], 0]);
    expect(alone([0, 60, 150])[0]).toEqual([[0, 1], 0]);
  });

  it('keeps events on either side of a break apart when it can', () => {
    expect(alone([0, 10, 60, 130, 210], [0, 0, 1, 1, 1])).toEqual([
      [[0, 1], 0],
      [[2, 3], 100],
      [[4], 210],
    ]);
  });

  it('never overlaps cards that have moved, however crowded it is', () => {
    const sections = at.map((_, i) => Math.floor(i / 11));
    for (const [layers, sides] of [
      [1, 1],
      [2, 2],
      [3, 2],
    ] as const) {
      const crowded = placeCards(at, importance, 100, layers, sides, sections);
      const last = new Map<string, number>();
      for (const card of [...crowded].sort((a, b) => a.shown - b.shown)) {
        const lane = `${card.side}/${card.layer}`;
        expect(card.shown - (last.get(lane) ?? -Infinity)).toBeGreaterThanOrEqual(100);
        expect(card.shown - card.at).toBeGreaterThanOrEqual(0);
        expect(card.shown - card.at).toBeLessThanOrEqual(90);
        last.set(lane, card.shown);
      }
      expect(crowded.flatMap((card) => card.members)).toHaveLength(count);
    }
  });

  it('alternates sides when there is plenty of room', () => {
    const roomy = placeCards([0, 1000, 2000], [0, 0, 0], 100, 2);
    expect(roomy.map(({ side, layer }) => [side, layer])).toEqual([
      [-1, 0],
      [1, 0],
      [-1, 0],
    ]);
  });
});

describe('placeBars', () => {
  it('uses another row only for bars that overlap', () => {
    const bars = [
      { from: 0, to: 10 },
      { from: 5, to: 20 },
      { from: 6, to: 8 },
      { from: 12, to: 15 },
    ];
    expect(placeBars(bars, 2, 1)).toEqual([0, 1, -1, 0]);
  });
});
