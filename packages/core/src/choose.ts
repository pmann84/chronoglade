import type { Placed } from './layout.js';

/** What {@link chooseCards} works from. Everything is by event, and `at` must be in order. */
export interface Choice {
  /** How far along the line each event is, in pixels. */
  at: ArrayLike<number>;
  /** The events, starting with the one that should get a card first. */
  order: readonly number[];
  /** The room a card needs along the line. */
  size: number;
  layers: number;
  sides: 1 | 2;
}

/** An event with a card, and how many events at the same place have none. */
export interface Chosen extends Placed {
  also: number;
}

interface Card {
  index: number;
  shown: number;
}

/** The furthest a card moves from its event to make room, as a share of its size. */
const SHIFT = 0.4;
/** The same, in pixels. */
const MOST_SHIFT = 40;
/** How many zooms to try, each twice as far in as the last, when ranking events. */
const MOST_ZOOMS = 24;

/** The cards in one layer on one side, by how far along they are, so that neighbours are quick to find. */
class Lane {
  private readonly cards = new Map<number, Card[]>();

  constructor(private readonly size: number) {}

  /** Where a card could go, close to its event and in order with the rest, or null. */
  spot(index: number, at: number): number | null {
    const { size } = this;
    const near = Math.floor(at / size);
    let least = -Infinity;
    let most = Infinity;
    // Cards further away than this can't be in the way.
    for (let n = near - 2; n <= near + 2; n++) {
      for (const card of this.cards.get(n) ?? []) {
        if (card.index < index) least = Math.max(least, card.shown + size);
        else most = Math.min(most, card.shown - size);
      }
    }
    if (least > most) return null;
    const shown = Math.min(Math.max(at, least), most);
    return Math.abs(shown - at) <= Math.min(size * SHIFT, MOST_SHIFT) ? shown : null;
  }

  add(card: Card): void {
    const key = Math.floor(card.shown / this.size);
    const others = this.cards.get(key);
    if (others) others.push(card);
    else this.cards.set(key, [card]);
  }
}

/**
 * Gives a card to as many events as there is room for, in the order given.
 * The rest have none, and are only dots on the line until there is more room.
 */
export function chooseCards({ at, order, size, layers, sides }: Choice): Chosen[] {
  const lanes = Array.from({ length: layers * sides }, () => new Lane(size));
  const chosen: Chosen[] = [];
  const places = new Map<number, Chosen>();
  const left: number[] = [];
  for (const index of order) {
    const position = at[index]!;
    // An event prefers the same side at every zoom, so that cards don't swap over.
    const flip = sides === 2 ? index % 2 : 0;
    let placed = false;
    for (let i = 0; i < lanes.length && !placed; i++) {
      const lane = i ^ flip;
      const shown = lanes[lane]!.spot(index, position);
      if (shown === null) continue;
      placed = true;
      lanes[lane]!.add({ index, shown });
      const card: Chosen = {
        at: position,
        shown,
        members: [index],
        side: sides === 2 && lane % 2 === 0 ? -1 : 1,
        layer: Math.floor(lane / sides),
        also: 0,
      };
      chosen.push(card);
      if (!places.has(position)) places.set(position, card);
    }
    if (!placed) left.push(index);
  }
  for (const index of left) {
    const card = places.get(at[index]!);
    if (card) card.also++;
  }
  return chosen.sort((a, b) => a.members[0]! - b.members[0]!);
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
  placesAt: (zoom: number) => ArrayLike<number>,
): number[] {
  const order = Array.from({ length: importance.length }, (_, i) => i);
  const zooms = new Array<number>(order.length).fill(MOST_ZOOMS);
  const sort = () =>
    order.sort((a, b) => importance[b]! - importance[a]! || zooms[a]! - zooms[b]! || a - b);
  for (let zoom = 0; zoom < MOST_ZOOMS; zoom++) {
    sort();
    const cards = chooseCards({ at: placesAt(zoom), order, size, layers: 1, sides: 1 });
    for (const { members } of cards) {
      const index = members[0]!;
      zooms[index] = Math.min(zooms[index]!, zoom);
    }
    if (cards.length === order.length) break;
  }
  return sort();
}
