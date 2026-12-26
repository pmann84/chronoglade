/** The stretch of time on screen, in seconds. */
export interface View {
  start: number;
  end: number;
}

/** How far the view can move and zoom. */
export interface Limits {
  start: number;
  end: number;
  minSpan: number;
}

const SHORTEST_VIEW = 10;

/** The view that shows everything, with some room at each end. */
export function fitView(start: number, end: number): View {
  const span = end - start;
  // A single moment has no length, so show a day around it.
  const pad = span > 0 ? span * 0.05 : 43_200;
  return { start: start - pad, end: end + pad };
}

export function limitsFor(start: number, end: number): Limits {
  const all = fitView(start, end);
  const room = (all.end - all.start) * 0.25;
  return { start: all.start - room, end: all.end + room, minSpan: SHORTEST_VIEW };
}

/** Moves a view inside its limits, keeping its length where possible. */
export function clampView(view: View, limits: Limits): View {
  const widest = limits.end - limits.start;
  const span = Math.min(Math.max(view.end - view.start, limits.minSpan), widest);
  const middle = (view.start + view.end) / 2;
  const start = Math.min(Math.max(middle - span / 2, limits.start), limits.end - span);
  return { start, end: start + span };
}

/**
 * Zooms by `factor` (above 1 zooms in), keeping the time at `anchor` still.
 * `anchor` is how far along the view it is, from 0 to 1.
 */
export function zoomView(view: View, factor: number, anchor: number, limits: Limits): View {
  const span = view.end - view.start;
  const widest = limits.end - limits.start;
  // Limit the length first, or zooming at a limit would slide the view sideways.
  const next = Math.min(Math.max(span / factor, limits.minSpan), widest);
  const start = view.start + (span - next) * anchor;
  return clampView({ start, end: start + next }, limits);
}
