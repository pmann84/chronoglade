import type { LayoutChoice } from 'chronoglade-react';

/** Every event opens in a panel that slides over the map. */
export const layouts: readonly LayoutChoice[] = [
  // A phone, and one on its side.
  { when: { maxWidth: 599 }, direction: 'vertical' },
  { when: { maxHeight: 459 }, direction: 'horizontal' },
  // A foldable that is open, or an upright tablet.
  { when: { maxWidth: 950 }, direction: 'vertical', cards: 'one-side' },
  { when: { shape: 'tall' }, direction: 'vertical', cards: 'one-side' },
  // A computer has room for a line for each theatre.
  {
    direction: 'horizontal',
    splitBy: 'theatre',
    trackNames: 'beside',
    display: 'events',
    detailsWidth: 380,
  },
];
