import type { Direction, Display, Layout, LayoutChoice, TimelineOptions } from './options.js';

export type DetailsPlace = 'panel' | 'pane' | 'dialog';

/** What the options come to at the size that the timeline has. */
export interface Shape {
  direction: Direction;
  details: DetailsPlace;
  detailsWidth: number;
  cards: 'both-sides' | 'one-side';
  trackNames: 'above' | 'beside';
  /** Undefined when only the data says. */
  splitBy: string | null | undefined;
  display: Display;
}

const PLACES: readonly unknown[] = ['panel', 'pane', 'dialog'];
const DIRECTIONS: readonly unknown[] = ['horizontal', 'vertical'];
const NAMES: readonly unknown[] = ['above', 'beside'];
const SIDES: readonly unknown[] = ['both-sides', 'one-side'];
export const DETAILS_WIDTH = 340;
const [NARROWEST, WIDEST] = [240, 900];

/** Finds a mistake before anything is drawn, whichever layouts are in use. */
export function checkLayouts(
  options: TimelineOptions,
  tagGroups: readonly { id: string }[] = [],
): void {
  const { layouts = [], quickFilter } = options;
  const checkGroup = (name: string, id: string | null | undefined) => {
    if (id == null || tagGroups.some((group) => group.id === id)) return;
    throw new RangeError(`\`${name}\` is "${id}", and there is no tag group with that id.`);
  };
  checkGroup('quickFilter', quickFilter);
  if (!Array.isArray(layouts)) throw new TypeError('`layouts` must be a list.');
  const all: Layout[] = [options, ...(layouts as LayoutChoice[])];
  all.forEach(({ direction, details, detailsWidth: width, cards, trackNames, splitBy }, i) => {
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
    if (trackNames !== undefined && !NAMES.includes(trackNames)) {
      throw new RangeError(`\`${where}trackNames\` must be "above" or "beside".`);
    }
    checkGroup(`${where}splitBy`, splitBy);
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
    trackNames: layout?.trackNames ?? options.trackNames ?? 'above',
    splitBy: layout?.splitBy === undefined ? options.splitBy : layout.splitBy,
    display: layout?.display ?? options.display ?? 'groups',
  };
}

function fits({ when = {} }: LayoutChoice, width: number, height: number): boolean {
  const { minWidth = 0, maxWidth = Infinity, minHeight = 0, maxHeight = Infinity, shape } = when;
  if (width < minWidth || width > maxWidth || height < minHeight || height > maxHeight) {
    return false;
  }
  return shape === undefined || (shape === 'tall') === height > width;
}
