import { describe, expect, it } from 'vitest';
import { placeCards } from '../src/layout';
import { clampView, limitsFor, zoomView } from '../src/viewport';

describe('viewport', () => {
  const limits = limitsFor(0, 1000);

  it('keeps the time under the pointer still while zooming', () => {
    const view = zoomView({ start: 200, end: 600 }, 2, 0.25, limits);
    expect(view.end - view.start).toBeCloseTo(200);
    expect(view.start + (view.end - view.start) * 0.25).toBeCloseTo(300);
  });

  it('does not slide sideways when it is already zoomed in as far as it goes', () => {
    const closest = { start: 500, end: 510 };
    expect(zoomView(closest, 2, 1, limits)).toEqual(closest);
  });

  it('stops at the ends', () => {
    const view = clampView({ start: -5000, end: -4900 }, limits);
    expect(view.start).toBe(limits.start);
    expect(view.end - view.start).toBe(100);
  });

  it('gives a single moment some room', () => {
    const { start, end } = limitsFor(50, 50);
    expect(end - start).toBeGreaterThan(86_000);
  });
});

describe('placeCards', () => {
  const items = Array.from({ length: 300 }, (_, i) => ({ id: `e${i}`, at: i * 7 + (i % 5) }));

  it('never overlaps two cards in the same layer', () => {
    const slots = placeCards(items, 100, 3, 'e150');
    const lastAt = new Map<string, number>();
    for (const { id, at } of items) {
      const slot = slots.get(id);
      if (!slot) continue;
      const lane = `${slot.side}/${slot.layer}`;
      expect(at - (lastAt.get(lane) ?? -Infinity)).toBeGreaterThanOrEqual(100);
      lastAt.set(lane, at);
    }
    expect(slots.has('e150')).toBe(true);
  });

  it('alternates sides when there is plenty of room', () => {
    const roomy = [0, 1000, 2000].map((at, i) => ({ id: `${i}`, at }));
    const slots = placeCards(roomy, 100, 2, null);
    expect(roomy.map(({ id }) => slots.get(id))).toEqual([
      { side: -1, layer: 0 },
      { side: 1, layer: 0 },
      { side: -1, layer: 0 },
    ]);
  });
});
