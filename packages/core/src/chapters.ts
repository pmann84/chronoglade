import { MOST_SHIFT, placeCards, type Placed } from './layout.js';

/** A stretch of the line with a name, such as an era. */
export interface Chapter {
  /** The era's id, or null for a part of one. */
  id: string | null;
  title: string;
  dateLabel: string;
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
}

export interface Grouping {
  /** How far along the line each event is, in pixels and in order. */
  at: readonly number[];
  importance: readonly number[];
  chapters: readonly Chapter[];
  /** The room a card needs along the line, and the least that one for a whole chapter can do with. */
  size: number;
  leastSize: number;
  layers: number;
  sides: 1 | 2;
  /** The length of the screen. */
  room: number;
  /** Says which events have a break between them. */
  sections?: readonly number[] | undefined;
}

interface Unit extends Pick<ChapterCard, 'at' | 'members' | 'chapter' | 'size'> {
  /** The furthest it can move along to make room for the one before it. */
  most: number;
}

/** Makes some of a block's cards, once it is known where every layer has room again. */
type Section = (ready: number) => Unit[];

/** A chapter, or the events between two, with the ways to show it. The first has the most cards. */
interface Block {
  ways: (() => Section[] | null)[];
  way: number;
}

/** How many cards long a chapter is before it shows its parts, or groups, instead of one card. */
const LONG_FOR_PARTS = 1.5;
const LONG_FOR_GROUPS = 2.5;
const LONG_PART = 6;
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
    if (loose.last > loose.first) blocks.push({ ways: waysLoose(grouping, loose), way: 0 });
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
  return [() => singles(grouping, range, Infinity), () => groups(grouping, range)];
}

/** A card for each event, if there could be room for them all. */
function singles(
  { at, size, layers, sides }: Grouping,
  range: Range,
  length: number,
): Section[] | null {
  const count = range.last - range.first;
  if (count > 1 && count * size > (length + size) * layers * sides) return null;
  const units = membersOf(range).map((i): Unit => ({
    at: at[i]!,
    members: [i],
    chapter: null,
    size,
    most: shiftOf(size),
  }));
  return [() => units];
}

/** Cards for groups of events. The first ones make room for the chapter before, so they always fit. */
function groups(grouping: Grouping, { first, last }: Range): Section[] {
  const { at, importance, size, layers, sides, sections } = grouping;
  return [
    (ready) =>
      placeCards(
        at.slice(first, last).map((position) => Math.max(position, ready)),
        importance.slice(first, last),
        size,
        layers,
        sides,
        sections?.slice(first, last),
      ).map(({ members }) => ({
        at: at[first + members[0]!]!,
        members: members.map((i) => first + i),
        chapter: null,
        size,
        most: Infinity,
      })),
  ];
}

const shiftOf = (size: number) => Math.min(size, MOST_SHIFT);

function named({ at, size, leastSize }: Grouping, chapter: Chapter, range: Range): Unit {
  const members = membersOf(range);
  // One event says more than the name of the chapter it is in.
  if (members.length === 1)
    return { at: at[range.first]!, members, chapter: null, size, most: shiftOf(size) };
  const room = Math.min(Math.max(chapter.to - chapter.from, leastSize), size);
  return { at: chapter.from, members, chapter, size: room, most: room };
}

/** Finds a place for every card, with as many of them as there is room for. */
function arrange(
  blocks: readonly Block[],
  { size, layers, sides }: Grouping,
): ChapterCard[] | null {
  const lanes = layers * sides;
  // How things were before each block, to go back to when it has to have fewer cards.
  const before = [{ ends: new Array<number>(lanes).fill(-Infinity), flip: 0 }];
  const done: ChapterCard[][] = [];
  let force = false;
  let index = 0;
  while (index < blocks.length) {
    const block = blocks[index]!;
    const ends = [...before[index]!.ends];
    let { flip } = before[index]!;
    const cards: ChapterCard[] = [];
    const sections = block.ways[block.way]!();
    let fits = sections !== null;
    for (const section of sections ?? []) {
      if (!fits) break;
      for (const { most, ...unit } of section(Math.max(...ends))) {
        let lane = -1;
        let soonest = 0;
        for (let n = 0; n < lanes && lane < 0; n++) {
          // The nearest layers come first, on the other side from the card before.
          const other = sides === 2 ? n ^ flip : n;
          // Rounding can leave a sliver between a chapter and the next.
          if (ends[other]! <= unit.at + 0.5) lane = other;
          else if (ends[other]! < ends[soonest]!) soonest = other;
        }
        if (lane < 0) lane = soonest;
        const shown = Math.max(unit.at, ends[lane]!);
        fits = shown - unit.at <= (force ? Math.max(most, size * 2) : most);
        if (!fits) break;
        ends[lane] = shown + unit.size;
        flip = sides === 2 && lane % 2 === 0 ? 1 : 0;
        const side = sides === 2 && lane % 2 === 0 ? -1 : 1;
        cards.push({ ...unit, shown, side, layer: Math.floor(lane / sides) });
      }
    }
    if (fits) {
      force = false;
      done[index] = cards;
      before[++index] = { ends, flip };
    } else if (simplify(block)) {
      // It is tried again with fewer cards.
    } else if (index > 0 && !force && simplify(blocks[index - 1]!)) {
      // What comes before it was in the way.
      index--;
    } else if (!force) {
      force = true;
    } else {
      return null;
    }
  }
  return done.flat();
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
