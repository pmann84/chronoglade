import { slackOf } from './layout.js';

/** What {@link chooseCards} works from. Everything is by event, and `at` must be in order. */
export interface Choice {
  /** How far along the line each event is, in pixels. */
  at: ArrayLike<number>;
  /** The events, starting with the one that should get a card first. */
  order: readonly number[];
  /** The room a card needs along the line, and how much of that is the gap after it. */
  size: number;
  gap: number;
  layers: number;
  sides: 1 | 2;
  /** Says which events have a break between them, by giving them different numbers. */
  sections?: ArrayLike<number> | undefined;
  /** Where the first card can go in each layer: with two sides, those take turns. */
  starts?: readonly number[];
}

/** An event with a card, and where that goes. */
export interface Lead {
  index: number;
  shown: number;
  side: -1 | 1;
  layer: number;
}

/** How many zooms to try, each twice as far in as the last, when ranking events. */
const MOST_ZOOMS = 24;

/** The cards in one layer on one side, in order. They can still move along, to make room for more. */
class Lane {
  readonly cards: number[] = [];
  /** The first and last places for each card that leave the others enough room. */
  private readonly least: number[] = [];
  private readonly most: number[] = [];

  constructor(
    private readonly at: ArrayLike<number>,
    private readonly size: number,
    private readonly slack: ReturnType<typeof slackOf>,
    private readonly start: number,
  ) {}

  /** Adds a card for an event, if there is room for it beside that. */
  add(index: number): boolean {
    const { at, cards, least, most, size, slack, start } = this;
    let place = cards.length;
    if (place > 0 && cards[place - 1]! > index) {
      let low = 0;
      while (low < place) {
        const middle = (low + place) >> 1;
        if (cards[middle]! < index) low = middle + 1;
        else place = middle;
      }
    }
    const before = place > 0 ? least[place - 1]! + size : start;
    const after = place < cards.length ? most[place]! - size : Infinity;
    const first = Math.max(at[index]! - slack.back, before);
    const last = Math.min(at[index]! + slack.on, after);
    if (first > last) return false;
    cards.splice(place, 0, index);
    least.splice(place, 0, first);
    most.splice(place, 0, last);
    for (let i = place + 1; i < cards.length && least[i]! < least[i - 1]! + size; i++)
      least[i] = least[i - 1]! + size;
    for (let i = place - 1; i >= 0 && most[i]! > most[i + 1]! - size; i--)
      most[i] = most[i + 1]! - size;
    return true;
  }

  /** Puts every card as near to its event as the others let it. */
  places(): number[] {
    const { at, cards, least, most, size } = this;
    let next = -Infinity;
    return cards.map((index, i) => {
      const shown = Math.min(Math.max(at[index]!, least[i]!, next), most[i]!);
      next = shown + size;
      return shown;
    });
  }
}

/** Gives a card to as many events as there is room for, in the order given. */
export function chooseCards({
  at,
  order,
  size,
  gap,
  layers,
  sides,
  sections,
  starts = [],
}: Choice): Lead[] {
  const slack = slackOf(size - gap);
  const lanes = Array.from(
    { length: layers * sides },
    (_, i) => new Lane(at, size, slack, starts[i] ?? -Infinity),
  );
  const add = (index: number) => {
    // An event prefers the same side at every zoom, so that cards don't swap over.
    const flip = sides === 2 ? index % 2 : 0;
    lanes.some((_, i) => lanes[i ^ flip]!.add(index));
  };
  // Every stretch between two breaks has a card first, so that none has to reach across.
  const first = new Map<number, number>();
  if (sections) {
    for (const index of order) {
      if (!first.has(sections[index]!)) first.set(sections[index]!, index);
    }
  }
  const early = new Set(first.size > 1 ? first.values() : []);
  for (const index of early) add(index);
  for (const index of order) if (!early.has(index)) add(index);
  return lanes
    .flatMap((lane, i) => {
      const shown = lane.places();
      const side = sides === 2 && i % 2 === 0 ? -1 : 1;
      const layer = Math.floor(i / sides);
      return lane.cards.map((index, n): Lead => ({ index, shown: shown[n]!, side, layer }));
    })
    .sort((a, b) => a.index - b.index);
}

/** The events that a card stands for, and the stretch of the line that those are on. */
export interface Share {
  members: number[];
  from: number;
  to: number;
}

/**
 * Shares out the events from `first` up to `last` between the cards: each one joins the nearest.
 * The stretches of two groups meet halfway, unless there is a break in between.
 */
export function shareOut(
  leads: readonly { index: number }[],
  first: number,
  last: number,
  at: ArrayLike<number>,
  sections?: ArrayLike<number>,
): Share[] {
  let next = first;
  const shares = leads.map(({ index }, i): Share => {
    const from = next;
    const other = leads[i + 1]?.index;
    if (other === undefined) next = last;
    else {
      next = index + 1;
      while (next < other) {
        const before = sections?.[next] === sections?.[index];
        const after = sections?.[next] === sections?.[other];
        const nearer = at[next]! - at[index]! > at[other]! - at[next]!;
        if (before === after ? nearer : after) break;
        next++;
      }
    }
    const members = Array.from({ length: next - from }, (_, n) => from + n);
    return { members, from: at[from]!, to: at[next - 1]! };
  });
  shares.forEach((share, i) => {
    const after = shares[i + 1];
    const [end, start] = [share.members[share.members.length - 1]!, after?.members[0]];
    if (!after || sections?.[end] !== sections?.[start!]) return;
    const middle = (at[end]! + at[start!]!) / 2;
    // One event is only a place on the line.
    if (share.members.length > 1) share.to = middle;
    if (after.members.length > 1) after.from = middle;
  });
  return shares;
}

/**
 * Puts events in the order they should get cards: the most important first.
 *
 * Between equals, whichever gets a card when zoomed further out goes first.
 * That way, zooming in adds cards and rarely takes one away.
 *
 * `placesAt` says where the events are at each zoom, where 0 is the furthest out.
 */
export function rankEvents(
  importance: ArrayLike<number>,
  size: number,
  gap: number,
  placesAt: (zoom: number) => ArrayLike<number>,
): number[] {
  const order = Array.from({ length: importance.length }, (_, i) => i);
  const zooms = new Array<number>(order.length).fill(MOST_ZOOMS);
  const sort = () =>
    order.sort((a, b) => importance[b]! - importance[a]! || zooms[a]! - zooms[b]! || a - b);
  for (let zoom = 0; zoom < MOST_ZOOMS; zoom++) {
    sort();
    const cards = chooseCards({ at: placesAt(zoom), order, size, gap, layers: 1, sides: 1 });
    for (const { index } of cards) zooms[index] = Math.min(zooms[index]!, zoom);
    if (cards.length === order.length) break;
  }
  return sort();
}
