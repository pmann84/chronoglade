import type { Level } from './axis.js';
import { PRECISIONS, type Calendar } from './calendar.js';
import type { TimelineEvent, TimelineModel } from './data.js';
import type { View } from './viewport.js';

/** The first and last moments that the data covers. */
export interface Covered {
  first: number;
  last: number;
}

/** Finds the first and last moments that the data covers. */
export function coveredBy(model: TimelineModel): Covered {
  let first = model.view?.start ?? Infinity;
  // Anything with a length finishes just before its end.
  let last = model.view ? model.view.end - 1 : -Infinity;
  for (const event of model.events) {
    if (event.undated) continue;
    first = Math.min(first, event.start);
    last = Math.max(last, event.span ? event.end - 1 : event.end);
  }
  for (const era of model.eras) {
    first = Math.min(first, era.start);
    last = Math.max(last, era.end - 1);
  }
  return { first, last };
}

/**
 * The part of the view that has dates. The view goes further at the ends, to
 * make room for cards, but that room isn't time that the timeline covers.
 */
export function datesInView(covered: Covered, level: Level, view: View): View {
  let { first, last } = covered;
  // A single moment has no length, so its level covers the time around it.
  if (first >= last) ({ start: first, end: last } = level);
  const inside = (time: number) => Math.min(Math.max(time, first), last);
  return { start: inside(view.start), end: inside(view.end) };
}

/**
 * Describes in a few words when some events started, no more precisely than their dates are
 * written. Leaves out what a card says already when it is `bare`.
 */
export function rangeOf(
  calendar: Calendar,
  events: readonly TimelineEvent[],
  bare?: boolean,
): string {
  let start = Infinity;
  let end = -Infinity;
  let finest = PRECISIONS.length - 1;
  for (const event of events) {
    if (event.undated) continue;
    start = Math.min(start, event.start);
    end = Math.max(end, event.start);
    finest = Math.min(finest, PRECISIONS.indexOf(event.precision));
  }
  if (start > end) return 'Undated';
  return calendar.formatShort(start, end, PRECISIONS[finest], bare);
}
