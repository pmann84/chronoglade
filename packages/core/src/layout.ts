/** A card on the timeline: one event, or several together. All places are along the line, in pixels. */
export interface Placed {
  /** Which side of the line: -1 is above or left, 1 is below or right. */
  side: -1 | 1;
  /** 0 is the layer nearest the line. */
  layer: number;
  /** Where the stem leaves the line. The card is always beside it, so the stem is never at an angle. */
  at: number;
  /** Where the card is drawn: this is {@link CARD_OFFSET} after its edge. */
  shown: number;
  /** Indexes of the events it stands for, in order. */
  members: number[];
  /** The one of those that matters most. */
  lead: number;
}

/** A card's edge is this far before the place it is drawn at, so the stem doesn't sit on its corner. */
export const CARD_OFFSET = 14;
/** The least distance between a stem and the corners of its card. */
const MARGIN = 12;

/** How far a card that is `room` long can move, back and on, and still be beside its stem. */
export function slackOf(room: number): { back: number; on: number } {
  return { back: Math.max(room - CARD_OFFSET - MARGIN, 0), on: CARD_OFFSET - MARGIN };
}

/** The part of a card that a stem can touch. */
export function besideCard(shown: number, room: number): { from: number; to: number } {
  const { back, on } = slackOf(room);
  return { from: shown - on, to: shown + back };
}

/**
 * Puts bars in as few rows as possible so that none overlap. `bars` must be in
 * order of their start. Bars that don't fit in `rows` get -1.
 */
export function placeBars(
  bars: readonly { from: number; to: number }[],
  rows: number,
  gap: number,
): number[] {
  const ends: number[] = [];
  return bars.map(({ from, to }) => {
    let row = ends.findIndex((end) => end + gap <= from);
    if (row < 0) {
      if (ends.length >= rows) return -1;
      row = ends.length;
    }
    ends[row] = to;
    return row;
  });
}
