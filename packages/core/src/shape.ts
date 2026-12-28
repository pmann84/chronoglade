import type { Direction, Layout, LayoutChoice, TimelineOptions } from './options.js';

export type DetailsPlace = 'panel' | 'pane' | 'dialog';

/** What the options come to at the size that the timeline has. */
export interface Shape {
  direction: Direction;
  details: DetailsPlace;
  detailsWidth: number;
  cards: 'both-sides' | 'one-side';
}

const PLACES: readonly unknown[] = ['panel', 'pane', 'dialog'];
const DIRECTIONS: readonly unknown[] = ['horizontal', 'vertical'];
const SIDES: readonly unknown[] = ['both-sides', 'one-side'];
export const DETAILS_WIDTH = 340;
const [NARROWEST, WIDEST] = [240, 900];

/** Finds a mistake before anything is drawn, whichever layouts are in use. */
export function checkLayouts(options: TimelineOptions): void {
  const { layouts = [] } = options;
  if (!Array.isArray(layouts)) throw new TypeError('`layouts` must be a list.');
  const all: Layout[] = [options, ...(layouts as LayoutChoice[])];
  all.forEach(({ direction, details, detailsWidth: width, cards }, i) => {
    const where = i === 0 ? '' : `layouts[${i - 1}].`;
    if (direction !== undefined && !DIRECTIONS.includes(direction)) {
      throw new RangeError(`\`${where}direction\` must be "horizontal" or "vertical".`);
    }
    if (details !== undefined && !PLACES.includes(details)) {
      throw new RangeError(`\`${where}details\` must be "panel", "pane" or "dialog".`);
    }
    if (cards !== undefined && !SIDES.includes(cards)) {
      throw new RangeError(`\`${where}cards\` must be "both-sides" or "one-side".`);
    }
    if (width !== undefined && !(width >= NARROWEST && width <= WIDEST)) {
      throw new RangeError(
        `\`${where}detailsWidth\` must be from ${NARROWEST} to ${WIDEST} pixels.`,
      );
    }
  });
}

/** Takes the first layout that fits, and fills in what it leaves out. */
export function shapeFor(options: TimelineOptions, width: number, height: number): Shape {
  const layout = options.layouts?.find((choice) => fits(choice, width, height));
  return {
    direction: layout?.direction ?? options.direction ?? 'horizontal',
    details: layout?.details ?? options.details ?? 'panel',
    detailsWidth: layout?.detailsWidth ?? options.detailsWidth ?? DETAILS_WIDTH,
    cards: layout?.cards ?? options.cards ?? 'both-sides',
  };
}

function fits({ when = {} }: LayoutChoice, width: number, height: number): boolean {
  const { minWidth = 0, maxWidth = Infinity, minHeight = 0, maxHeight = Infinity, shape } = when;
  if (width < minWidth || width > maxWidth || height < minHeight || height > maxHeight) {
    return false;
  }
  return shape === undefined || (shape === 'tall') === height > width;
}
