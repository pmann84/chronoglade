// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTimeline, type TimelineOptions } from '../src/index';
import { touchAction } from '../src/input';

it('leaves the right touches to the browser', () => {
  expect(touchAction(true, false, {})).toBe('none');
  expect(touchAction(true, true, {})).toBe('pan-y');
  expect(touchAction(false, true, {})).toBe('pan-x');
  expect(touchAction(true, false, { drag: false })).toBe('pan-x pan-y');
  expect(touchAction(true, true, { drag: false, pinch: false })).toBe('pan-x pan-y pinch-zoom');
});

describe('on the page', () => {
  const data = {
    title: 'Test',
    events: [
      { title: 'One', date: '1900' },
      { title: 'Two', date: '2000' },
    ],
  };
  const start = (options: Partial<TimelineOptions>) => {
    const timeline = createTimeline(document.body, { data, ...options });
    const stage = document.querySelector<HTMLElement>('.cg-stage')!;
    const { view } = timeline;
    const wheel = (init: WheelEventInit) => {
      const event = new WheelEvent('wheel', { cancelable: true, bubbles: true, ...init });
      stage.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const moved = () => timeline.view.start !== view.start || timeline.view.end !== view.end;
    return { stage, wheel, moved, view, now: () => timeline.view };
  };

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('zooms with the wheel, but only with a key when embedded', () => {
    const whole = start({});
    expect(whole.wheel({ deltaY: -100 })).toBe(true);
    expect(whole.moved()).toBe(true);
    document.body.replaceChildren();

    const embedded = start({ embedded: true });
    expect(embedded.wheel({ deltaY: -100 })).toBe(false);
    expect(embedded.moved()).toBe(false);
    expect(document.querySelector<HTMLElement>('.cg-hint')!.hidden).toBe(false);
    expect(embedded.wheel({ deltaY: -100, metaKey: true })).toBe(true);
    expect(embedded.moved()).toBe(true);
  });

  it('moves along with a sideways wheel, even when embedded', () => {
    const { wheel, view, now } = start({ embedded: true });
    expect(wheel({ deltaX: 100 })).toBe(true);
    expect(now().start).toBeGreaterThan(view.start);
    expect(now().end - now().start).toBeCloseTo(view.end - view.start);
  });

  it('turns off the wheel and the keyboard', () => {
    const { stage, wheel, moved } = start({ input: { wheel: false, keyboard: false } });
    expect(wheel({ deltaY: -100 })).toBe(false);
    const key = new KeyboardEvent('keydown', { key: 'Home', cancelable: true });
    stage.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(false);
    expect(moved()).toBe(false);
  });
});
