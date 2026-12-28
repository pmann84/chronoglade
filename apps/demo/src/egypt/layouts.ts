import type { LayoutChoice } from 'chronoglade-react';

export const layouts: readonly LayoutChoice[] = [
  // A phone.
  { when: { maxWidth: 599 }, direction: 'vertical', details: 'panel' },
  // A phone on its side.
  { when: { maxHeight: 459 }, direction: 'horizontal', details: 'panel' },
  // A foldable that is open, or an upright tablet.
  { when: { maxWidth: 950 }, direction: 'vertical', details: 'pane', detailsWidth: 340 },
  { when: { shape: 'tall' }, direction: 'vertical', details: 'pane', detailsWidth: 420 },
  // A computer, or a tablet on its side.
  { direction: 'horizontal', details: 'pane', detailsWidth: 380 },
];
