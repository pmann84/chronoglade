export interface Lane {
  /** Which side of the line: -1 is above or left, 1 is below or right. */
  side: -1 | 1;
  /** 0 is the layer nearest the line. */
  layer: number;
}

/** A card on the timeline: one event, or several merged together. */
export interface Placed extends Lane {
  /** Distance along the timeline, in pixels. */
  at: number;
  /** Where the card is drawn. It is after `at` when another card is in the way and there is room. */
  shown: number;
  /** Indexes of the events it stands for, in order. */
  members: number[];
}

interface Entry {
  at: number;
  shown: number;
  /** Where the card before it in its layer ends. */
  after: number;
  importance: number;
  members: number[];
  lane: number;
}

/** The furthest that a card is moved along from its event, in pixels. */
export const MOST_SHIFT = 90;

/**
 * Gives every event a place on a card, so that no two cards in a layer overlap.
 *
 * `at` must be in order. Where there are more events than layers, the least
 * important ones merge. A merged card never covers more than `size` pixels of
 * the timeline, so zooming in always splits it unless its events share a date.
 *
 * A card moves along a little instead of merging when the timeline is empty there,
 * or when a merged card would reach across a break. `sections` says which events
 * have a break between them, by giving them different numbers.
 *
 * With one side, every card goes after the line.
 *
 * Every event takes part, not only those on screen, so that cards don't move
 * between layers while the timeline is panned.
 */
export function placeCards(
  at: ArrayLike<number>,
  importance: ArrayLike<number>,
  size: number,
  layers: number,
  sides: 1 | 2 = 2,
  sections?: ArrayLike<number>,
): Placed[] {
  const laneCount = layers * sides;
  const active: (Entry | null)[] = new Array<Entry | null>(laneCount).fill(null);
  const entries = new Set<Entry>();
  let flip = 0;

  const place = (entry: Entry, lane: number) => {
    active[lane] = entry;
    entries.add(entry);
    // Start on the other side next time, so that cards alternate.
    flip = sides === 2 && lane % 2 === 0 ? 1 : 0;
  };
  /** Merges two cards at the place of the earlier one, and returns the layer this frees. */
  const merge = (a: Entry, b: Entry): { lane: number; after: number } => {
    const [first, second] = a.at <= b.at ? [a, b] : [b, a];
    for (const member of second.members) first.members.push(member);
    entries.delete(second);
    if (active[second.lane] === second) active[second.lane] = null;
    return { lane: second.lane, after: second.after };
  };

  /** The layer that has room soonest, if a card can move there instead of joining `target`. */
  const besideInstead = (i: number, target: Entry): number => {
    let lane = 0;
    for (let n = 1; n < laneCount; n++) if (active[n]!.shown < active[lane]!.shown) lane = n;
    const shown = active[lane]!.shown + size;
    if (shown - at[i]! > Math.min(size, MOST_SHIFT)) return -1;
    const empty = i + 1 === at.length || at[i + 1]! >= shown + size;
    const last = target.members[target.members.length - 1]!;
    const across = sections !== undefined && sections[last] !== sections[i];
    return empty || across ? lane : -1;
  };

  for (let i = 0; i < at.length; i++) {
    const position = at[i]!;
    const weight = importance[i]!;
    let after = -Infinity;

    let free = -1;
    for (let n = 0; n < laneCount && free < 0; n++) {
      // The nearest layers come first, because lanes 0 and 1 are the two sides of layer 0.
      const occupant = active[n ^ flip];
      if (!occupant || occupant.shown + size <= position) free = n ^ flip;
    }

    if (free < 0) {
      // Every layer is taken. Find the two least important events, and the two latest merged
      // cards. Between equals the latest wins, because it is the closest to this event.
      let least: Entry | null = null;
      let nextLeast: Entry | null = null;
      let group: Entry | null = null;
      let nextGroup: Entry | null = null;
      for (const occupant of active as Entry[]) {
        if (occupant.members.length > 1) {
          if (!group || occupant.at > group.at) [group, nextGroup] = [occupant, group];
          else if (!nextGroup || occupant.at > nextGroup.at) nextGroup = occupant;
        } else if (!least || isLess(occupant, least)) {
          [least, nextLeast] = [occupant, least];
        } else if (!nextLeast || isLess(occupant, nextLeast)) {
          nextLeast = occupant;
        }
      }
      const beside = besideInstead(i, group ?? least!);
      // Make room for this event if it matters more than what is there. Otherwise it merges.
      if (beside >= 0) {
        free = beside;
      } else if (group) {
        if (least && least.importance < weight) ({ lane: free, after } = merge(group, least));
        else if (nextGroup && weight > 0) ({ lane: free, after } = merge(group, nextGroup));
        else group.members.push(i);
      } else if (nextLeast && nextLeast.importance < weight) {
        ({ lane: free, after } = merge(least!, nextLeast));
      } else {
        least!.members.push(i);
      }
    }
    if (free >= 0) {
      const before = active[free];
      if (before) after = before.shown + size;
      const shown = Math.max(position, after);
      place({ at: position, shown, after, importance: weight, members: [i], lane: free }, free);
    }
  }

  return [...entries]
    .sort((a, b) => a.at - b.at || a.members[0]! - b.members[0]!)
    .map(({ at: position, shown, members, lane }) => ({
      at: position,
      shown,
      members: members.sort((a, b) => a - b),
      side: sides === 2 && lane % 2 === 0 ? -1 : 1,
      layer: Math.floor(lane / sides),
    }));
}

function isLess(a: Entry, b: Entry): boolean {
  return a.importance < b.importance || (a.importance === b.importance && a.at > b.at);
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
