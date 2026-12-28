import type { LayoutChoice } from 'chronoglade-react';

/** Time runs down the page on every screen, with as much room as there is for reading. */
export const layouts: readonly LayoutChoice[] = [
  // A phone.
  { when: { maxWidth: 599 }, direction: 'vertical', details: 'panel' },
  // A phone on its side.
  { when: { maxHeight: 459 }, direction: 'horizontal', details: 'panel' },
  // A foldable that is open, or an upright tablet.
  { when: { maxWidth: 950 }, direction: 'vertical', details: 'pane', detailsWidth: 330 },
  // A computer. The pane never takes more than half.
  { direction: 'vertical', details: 'pane', detailsWidth: 760, cards: 'one-side' },
];
