import type { TimelineEvent, TimelineGap, TimelineModel } from './data.js';

/**
 * What one view of the timeline shows: everything, or the events inside a
 * merged card that has been opened.
 */
export interface Level {
  title: string;
  events: readonly TimelineEvent[];
  /** The stretch of dated time it covers. */
  start: number;
  end: number;
  stretches: readonly LevelStretch[];
  /** Empty times that are drawn as short breaks. */
  gaps: readonly TimelineGap[];
  /** For each event, its place in a stretch, or null if it sits at its date. */
  slots: readonly ({ stretch: number; place: number } | null)[];
  /** How much each event matters when there isn't room for them all. */
  importance: readonly number[];
  /** Spans and imprecise dates, in order of their earliest start. */
  bars: readonly TimelineEvent[];
  /** True when the events are only in order, with no dates to space them by. */
  ordered: boolean;
}

/** A part of the line where events are in order, but the spacing isn't real time. */
export interface LevelStretch {
  time: number;
  /** Comes before anything dated exactly `time`, not after it. */
  before: boolean;
  count: number;
}

const HALF_DAY = 43_200;
/** The most room that a shortened gap takes, in pixels. */
const GAP_LENGTH = 32;

/** Says which events are shown. The rest are left out of the level. */
type Filter = (event: TimelineEvent) => boolean;

/** The level that shows the whole timeline. */
export function topLevel(model: TimelineModel, shows: Filter = () => true): Level {
  return buildLevel(model, model.title, model.events, model.start, model.end, shows);
}

/** The level for the events inside a merged card. With `ordered`, dates don't decide the spacing. */
export function focusLevel(
  model: TimelineModel,
  title: string,
  events: readonly TimelineEvent[],
  ordered: boolean,
  shows: Filter = () => true,
): Level {
  const dated = events.filter((event) => !event.undated);
  const times = dated.map((event) => event.at);
  const start = Math.min(...times);
  const end = Math.max(...times);
  // Zooming can't separate events that share a date, so they are spread out in order instead.
  if (dated.length === 0 || start === end || ordered) {
    const shown = events.filter(shows);
    return {
      title,
      events: shown,
      start: dated.length ? start : 0,
      end: dated.length ? start : 0,
      stretches: [{ time: -Infinity, before: true, count: shown.length }],
      gaps: [],
      slots: shown.map((_, place) => ({ stretch: 0, place })),
      ordered: true,
      ...details(shown),
    };
  }
  return buildLevel(model, title, events, start, end, shows);
}

function buildLevel(
  model: TimelineModel,
  title: string,
  events: readonly TimelineEvent[],
  start: number,
  end: number,
  shows: Filter,
): Level {
  // Hidden events still count here, so that filtering doesn't change which dates are covered.
  const ordered = events.length > 0 && events.every((event) => event.undated);
  const shown = events.filter(shows);
  const stretches: LevelStretch[] = [];
  const indexes = new Map<number, number>();
  const slots = shown.map((event) => {
    if (event.stretch === null) return null;
    let stretch = indexes.get(event.stretch);
    if (stretch === undefined) {
      stretch = stretches.length;
      indexes.set(event.stretch, stretch);
      stretches.push({ ...model.stretches[event.stretch]!, count: 0 });
    }
    return { stretch, place: stretches[stretch]!.count++ };
  });
  // A single moment has no length, so show a day around it.
  if (!ordered && start === end) {
    start -= HALF_DAY;
    end += HALF_DAY;
  }
  const gaps = model.gaps
    .map((gap) => ({ start: Math.max(gap.start, start), end: Math.min(gap.end, end) }))
    .filter((gap) => gap.end > gap.start);
  return { title, events: shown, start, end, stretches, gaps, slots, ordered, ...details(shown) };
}

function details(events: readonly TimelineEvent[]) {
  return {
    importance: events.map((event) => event.definition.importance ?? 0),
    bars: events.filter((event) => event.end > event.start).sort((a, b) => a.start - b.start),
  };
}

/** The zoom that makes a level's dated time a certain length, with its gaps shortened. */
export function scaleToFit({ start, end, gaps }: Level, length: number): number {
  let short = [...gaps];
  for (;;) {
    const skipped = short.reduce((sum, gap) => sum + gap.end - gap.start, 0);
    const scale =
      Math.max(length - short.length * GAP_LENGTH, 1) / Math.max(end - start - skipped, 1);
    // A gap that takes less room than a break would is left as it is.
    const still = short.filter((gap) => (gap.end - gap.start) * scale > GAP_LENGTH);
    if (still.length === short.length) return scale;
    short = still;
  }
}

/** A place on the line that means the same thing at any zoom. */
export type Point = { time: number } | { stretch: number; part: number };

/**
 * Turns times into distances along the line and back, at one zoom.
 *
 * Dated time grows with the zoom, while undated stretches and shortened gaps
 * keep the same size on screen.
 */
export class Axis {
  /** The distance where each stretch starts. */
  readonly stretchStarts: number[] = [];
  readonly stretchLengths: number[];
  /** The gaps that are shorter than they would be to scale, and by how many pixels. */
  readonly breaks: { start: number; end: number; length: number; saved: number }[] = [];
  readonly length: number;

  constructor(
    readonly level: Level,
    /** Pixels per second. */
    readonly scale: number,
    private readonly step: number,
  ) {
    this.stretchLengths = level.stretches.map((stretch) => stretch.count * step);
    for (const { start, end } of level.gaps) {
      const saved = (end - start) * scale - GAP_LENGTH;
      if (saved > 0) this.breaks.push({ start, end, length: GAP_LENGTH, saved });
    }
    let used = 0;
    level.stretches.forEach((stretch, i) => {
      this.stretchStarts.push(this.dated(stretch.time) + used);
      used += this.stretchLengths[i]!;
    });
    this.length = this.dated(level.end) + used;
  }

  /** Where a time falls. With `closing`, a stretch right before that time is left out. */
  at(time: number, closing = false): number {
    let position = this.shortened(time);
    if (time < this.level.start) return position;
    // A plain loop, because this runs for every event on every frame of a zoom.
    const { stretches, end } = this.level;
    for (let i = 0; i < stretches.length; i++) {
      const stretch = stretches[i]!;
      if (
        time > end ||
        stretch.time < time ||
        (!closing && stretch.before && stretch.time === time)
      ) {
        position += this.stretchLengths[i]!;
      }
    }
    return position;
  }

  eventAt(index: number): number {
    const slot = this.level.slots[index];
    if (!slot) return this.at(this.level.events[index]!.at);
    return this.stretchStarts[slot.stretch]! + (slot.place + 0.5) * this.step;
  }

  /** Tells apart events that have a break between them. */
  sectionOf(index: number): number {
    const slot = this.level.slots[index];
    const time = slot ? this.level.stretches[slot.stretch]!.time : this.level.events[index]!.at;
    return this.breaks.filter(({ start }) => start < time).length;
  }

  pointAt(position: number): Point {
    let used = 0;
    for (let i = 0; i < this.stretchStarts.length; i++) {
      const start = this.stretchStarts[i]!;
      const length = this.stretchLengths[i]!;
      if (position < start) break;
      if (position < start + length) return { stretch: i, part: (position - start) / length };
      used += length;
    }
    return { time: this.unshortened(position - used) };
  }

  positionOf(point: Point): number {
    if ('time' in point) return this.at(point.time);
    return this.stretchStarts[point.stretch]! + point.part * this.stretchLengths[point.stretch]!;
  }

  /** The time at a position, or the nearest one if it falls in an undated stretch. */
  timeAt(position: number): number {
    const point = this.pointAt(position);
    if ('time' in point) return point.time;
    const { time } = this.level.stretches[point.stretch]!;
    return Math.min(Math.max(time, this.level.start), this.level.end);
  }

  private dated(time: number): number {
    const { start, end } = this.level;
    return this.shortened(Math.min(Math.max(time, start), end));
  }

  /** The distance to a time, without the undated stretches. */
  private shortened(time: number): number {
    let position = (time - this.level.start) * this.scale;
    for (let i = 0; i < this.breaks.length; i++) {
      const { start, end, saved } = this.breaks[i]!;
      if (time <= start) break;
      position -= time >= end ? saved : (saved * (time - start)) / (end - start);
    }
    return position;
  }

  private unshortened(position: number): number {
    let distance = position;
    for (const { start, end, length, saved } of this.breaks) {
      const from = (start - this.level.start) * this.scale;
      if (distance <= from) break;
      if (distance < from + length) return start + ((distance - from) / length) * (end - start);
      distance += saved;
    }
    return this.level.start + distance / this.scale;
  }
}
