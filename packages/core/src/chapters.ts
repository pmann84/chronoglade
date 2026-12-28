import { chooseCards, shareOut } from './choose.js';
import { besideCard, CARD_OFFSET, slackOf, type Placed } from './layout.js';

/** A stretch of the line with a name, such as an era. */
export interface Chapter {
  /** The era's id, or null for a part of one. */
  id: string | null;
  title: string;
  dateLabel: string;
  /** When it starts and ends. */
  start: number;
  end: number;
  /** Where it starts and ends along the line, in pixels. */
  from: number;
  to: number;
  parts: readonly Chapter[];
}

/** A card for one event, for some events, or for a whole chapter. */
export interface ChapterCard extends Placed {
  /** The chapter it stands for, if it is all of one. */
  chapter: Chapter | null;
  /** The room it takes along the line. */
  size: number;
  /** The stretch of the line that it stands for. */
  from: number;
  to: number;
}

export interface Grouping {
  /** How far along the line each event is, in pixels and in order. */
  at: readonly number[];
  /** The events, starting with the one that should get a card first. */
  order: readonly number[];
  chapters: readonly Chapter[];
  /** The room a card needs along the line, and the least that one for a whole chapter can do with. */
  size: number;
  leastSize: number;
  /** The part of that which is the gap after the card. */
  gap: number;
  layers: number;
  sides: 1 | 2;
  /** Where the first card can go. */
  start: number;
  /** The length of the screen. */
  room: number;
  /** Says which events have a break between them. */
  sections?: readonly number[] | undefined;
}

/** A card that needs a place. */
interface Unit extends Pick<ChapterCard, 'members' | 'lead' | 'chapter' | 'size' | 'from' | 'to'> {
  /** The stem can leave the line anywhere between these. */
  first: number;
  last: number;
  /** How much sooner than that it should be placed, while there are other ways to make room. */
  tight: number;
}

/** Makes some of a block's cards, once it is known where every layer has room again. */
type Section = (ready: readonly number[]) => Unit[];

/** A chapter, or the events between two, with the ways to show it. The first has the most cards. */
interface Block {
  ways: (() => Section[] | null)[];
  way: number;
  /** These are in no chapter. */
  loose?: boolean;
}

/** How many cards long a chapter is before it shows its parts, or groups, instead of one card. */
const LONG_FOR_PARTS = 1.5;
const LONG_FOR_GROUPS = 2.5;
const LONG_PART = 6;
/** How much of a chapter its card has to be beside. */
const LEVEL = 0.65;
/** How much of the screen a chapter takes up when it has been opened, at least. */
const OPENED = 0.6;

/**
 * Groups events by the chapter they are in. A card never has events from two chapters.
 *
 * Each chapter is shown in as much detail as there is room for: every event, then its
 * parts, then groups inside it, then one card for all of it. Returns null when there
 * isn't even room for that.
 */
export function placeChapters(grouping: Grouping): ChapterCard[] | null {
  const { at, chapters } = grouping;
  const blocks: Block[] = [];
  let next = 0;
  const upTo = (end: number) => {
    const first = next;
    while (next < at.length && at[next]! < end) next++;
    return { first, last: next };
  };
  for (const chapter of [...chapters, null]) {
    const loose = upTo(chapter?.from ?? Infinity);
    if (loose.last > loose.first) {
      blocks.push({ ways: waysLoose(grouping, loose), way: 0, loose: true });
    }
    if (!chapter) break;
    const inside = upTo(chapter.to);
    if (inside.last > inside.first)
      blocks.push({ ways: waysOf(grouping, chapter, inside), way: 0 });
  }
  return arrange(blocks, grouping);
}

interface Range {
  first: number;
  last: number;
}

const inRange =
  ({ first, last }: Range) =>
  (i: number) =>
    i >= first && i < last;

const membersOf = ({ first, last }: Range) =>
  Array.from({ length: last - first }, (_, i) => first + i);

function waysOf(grouping: Grouping, chapter: Chapter, range: Range): Block['ways'] {
  const { at, size, room } = grouping;
  const long = chapter.to - chapter.from;
  // Opening one has to show what is in it, however few cards the screen has room for.
  const inGroups = long >= Math.min(size * LONG_FOR_GROUPS, room * OPENED);
  const parts = chapter.parts.map((part) => {
    const inside = membersOf(range).filter((i) => at[i]! >= part.from && at[i]! < part.to);
    return { part, first: inside[0] ?? 0, last: (inside[inside.length - 1] ?? -1) + 1 };
  });
  // Only when they cover everything, so that no event is left out.
  const covered = parts.reduce((sum, { first, last }) => sum + last - first, 0);
  const divided =
    parts.length > 1 && covered === range.last - range.first && long >= size * LONG_FOR_PARTS;
  const used = parts.filter(({ first, last }) => last > first);
  const isLong = ({ from, to }: Chapter) => to - from >= Math.min(size * LONG_PART, room * OPENED);
  const card = (part: Chapter, inside: Range): Section => {
    const unit = named(grouping, part, inside);
    return () => [unit];
  };
  return [
    () => singles(grouping, range, long),
    () =>
      divided
        ? used.flatMap(
            ({ part, ...inside }) =>
              singles(grouping, inside, part.to - part.from) ??
              (isLong(part) ? groups(grouping, inside) : card(part, inside)),
          )
        : null,
    () =>
      divided && !used.some(({ part }) => isLong(part))
        ? used.map(({ part, ...inside }) => card(part, inside))
        : null,
    () => (inGroups ? groups(grouping, range) : null),
    () => (inGroups ? null : [card(chapter, range)]),
  ];
}

/** The ways to show events that are in no chapter. */
function waysLoose(grouping: Grouping, range: Range): Block['ways'] {
  return [
    () => singles(grouping, range, Infinity),
    () => groups(grouping, range),
    // Only the one that matters most.
    () => groups({ ...grouping, order: grouping.order.filter(inRange(range)).slice(0, 1) }, range),
  ];
}

/** A card for each event, if there could be room for them all. */
function singles(
  { at, size, layers, sides }: Grouping,
  range: Range,
  length: number,
): Section[] | null {
  const count = range.last - range.first;
  if (count > 1 && count * size > (length + size) * layers * sides) return null;
  const units = membersOf(range).map((i) => single(at[i]!, i, size));
  return [() => units];
}

const single = (at: number, index: number, size: number): Unit => ({
  ...{ first: at, last: at, from: at, to: at, tight: 0 },
  ...{ members: [index], lead: index, chapter: null, size },
});

/** Cards for groups of events, each around the one that matters most. */
function groups(grouping: Grouping, { first, last }: Range): Section[] {
  const { at, order, size, gap, layers, sides, sections } = grouping;
  const inside = order.filter(inRange({ first, last }));
  return [
    (starts) => {
      let leads = chooseCards({ at, order: inside, size, gap, layers, sides, sections, starts });
      // With no room at all, the chapter before has to make some.
      if (leads.length === 0) leads = [{ index: inside[0]!, shown: 0, side: 1, layer: 0 }];
      return shareOut(leads, first, last, at, sections).map((share, i): Unit => {
        const lead = leads[i]!.index;
        return { ...share, first: at[lead]!, last: at[lead]!, lead, chapter: null, size, tight: 0 };
      });
    },
  ];
}

function named({ at, order, size, leastSize }: Grouping, chapter: Chapter, range: Range): Unit {
  const members = membersOf(range);
  // One event says more than the name of the chapter it is in.
  if (members.length === 1) return single(at[range.first]!, range.first, size);
  const { from, to } = chapter;
  const lead = order.find((i) => i >= range.first && i < range.last)!;
  const room = Math.min(Math.max(to - from, leastSize), size);
  // Its name should be level with most of it.
  const tight = (to - from) * LEVEL;
  return { first: from, last: to, from, to, members, lead, chapter, size: room, tight };
}

/** Finds a place for every card, with as many of them as there is room for. */
function arrange(blocks: readonly Block[], grouping: Grouping): ChapterCard[] | null {
  const { gap, layers, sides } = grouping;
  const lanes = layers * sides;
  // How things were before each block, to go back to when it has to have fewer cards.
  const before = [{ ends: new Array<number>(lanes).fill(grouping.start), flip: 0 }];
  // The first place for each card. There may be room for it to move on from there.
  const done: { unit: Unit; least: number; lane: number }[][] = [];
  let force = false;
  let index = 0;
  while (index < blocks.length) {
    const block = blocks[index]!;
    const ends = [...before[index]!.ends];
    let { flip } = before[index]!;
    const cards: (typeof done)[number] = [];
    const sections = block.ways[block.way]!();
    let fits = sections !== null;
    for (const section of sections ?? []) {
      if (!fits) break;
      for (const unit of section(ends)) {
        const { back, on } = slackOf(unit.size - gap);
        const early = unit.first - back;
        let lane = -1;
        let soonest = 0;
        for (let n = 0; n < lanes && lane < 0; n++) {
          // The nearest layers come first, on the other side from the card before.
          const other = sides === 2 ? n ^ flip : n;
          // Rounding can leave a sliver between a chapter and the next.
          if (ends[other]! <= early + 0.5) lane = other;
          else if (ends[other]! < ends[soonest]!) soonest = other;
        }
        if (lane < 0) lane = soonest;
        const least = Math.max(early, ends[lane]!);
        // An event's mark has to stay at its own time, but an era can give way a little.
        const further = force ? (unit.chapter ? grouping.size * 2 : 0) : -unit.tight;
        fits = least <= unit.last + on + 0.5 + further;
        if (!fits) break;
        ends[lane] = least + unit.size;
        flip = sides === 2 && lane % 2 === 0 ? 1 : 0;
        cards.push({ unit, least, lane });
      }
    }
    const previous = blocks[index - 1];
    if (fits && previous?.loose && crosses(cards, grouping) && simplify(previous)) {
      // With fewer cards there, these can keep to their own side of a break.
      index--;
    } else if (fits) {
      force = false;
      done[index] = cards;
      before[++index] = { ends, flip };
    } else if (simplify(block)) {
      // It is tried again with fewer cards.
    } else if (index > 0 && !force && simplify(previous!)) {
      // What comes before it was in the way.
      index--;
    } else if (!force) {
      force = true;
    } else {
      return null;
    }
  }
  return settle(done.flat(), lanes).map(({ unit, shown, lane }) => {
    const { first, last, from, to, members, lead, chapter, size } = unit;
    const side = sides === 2 && lane % 2 === 0 ? -1 : 1;
    const beside = besideCard(shown, size - gap);
    // In the middle of what the card is beside.
    const middle = (Math.max(first, beside.from) + Math.min(last, beside.to)) / 2;
    const at = Math.min(Math.max(middle, beside.from), beside.to);
    const card = { members, lead, chapter, from, to, size };
    return { ...card, shown, at, side, layer: Math.floor(lane / sides) };
  });
}

/** True when a card has events from both sides of a break. */
function crosses(cards: readonly { unit: Unit }[], { sections }: Grouping): boolean {
  if (!sections) return false;
  return cards.some(({ unit: { chapter, members } }) => {
    return !chapter && sections[members[0]!] !== sections[members[members.length - 1]!];
  });
}

/** Moves cards on to where they would rather be, as far as the next one in the layer lets them. */
function settle<T extends { unit: Unit; least: number; lane: number }>(
  cards: readonly T[],
  lanes: number,
): (T & { shown: number })[] {
  const next = new Array<number>(lanes).fill(Infinity);
  return [...cards]
    .reverse()
    .map((card) => {
      const { unit, least, lane } = card;
      const wanted = unit.chapter ? unit.from + CARD_OFFSET : unit.first;
      const shown = Math.max(Math.min(Math.max(wanted, least), next[lane]! - unit.size), least);
      next[lane] = shown;
      return { ...card, shown };
    })
    .reverse();
}

/** Goes on to the next way to show a block, with fewer cards. */
function simplify(block: Block): boolean {
  for (let way = block.way + 1; way < block.ways.length; way++) {
    if (!block.ways[way]!()) continue;
    block.way = way;
    return true;
  }
  return false;
}
