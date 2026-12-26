export interface LayoutItem {
  id: string;
  /** Distance along the timeline, in pixels. */
  at: number;
}

export interface Slot {
  /** Which side of the line: -1 is above or left, 1 is below or right. */
  side: -1 | 1;
  /** 0 is the layer nearest the line. */
  layer: number;
}

/**
 * Gives each card a layer where it overlaps nothing. Items must be in order.
 * Items that fit nowhere are left out, and show as a dot until there is room.
 *
 * Every event takes part, not only those on screen, so that cards don't jump
 * between layers while the timeline is panned.
 */
export function placeCards(
  items: readonly LayoutItem[],
  size: number,
  layers: number,
  pinnedId: string | null,
): Map<string, Slot> {
  const slots = new Map<string, Slot>();
  const order: Slot[] = [];
  for (let layer = 0; layer < layers; layer++) {
    order.push({ side: -1, layer }, { side: 1, layer });
  }
  if (order.length === 0) return slots;

  // The pinned item always gets a card, so its place is kept free.
  const pinned = pinnedId === null ? undefined : items.find((item) => item.id === pinnedId);
  if (pinned) slots.set(pinned.id, order[0]!);

  const free = order.map(() => -Infinity);
  let flip = 0;
  for (const item of items) {
    if (item === pinned) continue;
    // Try the nearest layers first, and start on the other side each time so that cards alternate.
    for (let n = 0; n < order.length; n++) {
      const i = n ^ flip;
      if (free[i]! > item.at) continue;
      if (i === 0 && pinned && Math.abs(pinned.at - item.at) < size) continue;
      free[i] = item.at + size;
      slots.set(item.id, order[i]!);
      flip = i % 2 === 0 ? 1 : 0;
      break;
    }
  }
  return slots;
}
