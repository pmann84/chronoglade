import type { Axis, Level } from './axis.js';
import { placeChapters, type Chapter } from './chapters.js';
import { chooseCards, rankEvents } from './choose.js';
import { Slot, type CardProps, type MergedCardProps } from './components.js';
import type { TimelineEvent, TimelineModel } from './data.js';
import { rangeOf } from './dates.js';
import { add, setText } from './dom.js';
import { setBox } from './draw.js';
import { placeCards, type Placed } from './layout.js';
import type { Places, TrackPlace } from './places.js';
import { OFFSCREEN, type OpenLevel, type Scene } from './scene.js';
import type { Track } from './tags.js';
import { safeUrl } from './text.js';
import { paint, setIcon, type Look } from './theme.js';

/** A card, and the index of the track it is in. */
export interface TrackCard extends Placed {
  track: number;
  /** How many events at the same place have no card, because no zoom could make room. */
  also: number;
  /** The era it stands for, if it is all of one. */
  chapter: Chapter | null;
  /** The room it takes along the line, with the gap after it. */
  size: number;
}

interface CardElement {
  item: HTMLLIElement;
  button: HTMLButtonElement;
  stem: HTMLSpanElement;
  card: HTMLSpanElement;
  text: HTMLSpanElement;
  /** The icon, which goes before the title. */
  mark: HTMLSpanElement;
  title: HTMLSpanElement;
  date: HTMLSpanElement;
  /** The summary, or what is inside a merged card. */
  more: HTMLElement;
  /** The first image of an event, at the end of its card. */
  picture: HTMLImageElement;
  /** What the theme has for an era, at the end of its card. */
  symbol: HTMLSpanElement;
  /** What a custom component draws, instead of the title and date. */
  custom: Slot<CardProps> | Slot<MergedCardProps> | null;
  events: TimelineEvent[];
  dateLabel: string;
  /** The event that a merged card leads with. */
  main: TimelineEvent | null;
  /** How many of its events match the search. */
  found: number;
  /** What its text describes. Placing the cards again makes new objects. */
  shows: Placed | null;
  /** Changes with the search, which changes the text of merged cards. */
  search: unknown;
}

/** Without groups there are fewer cards, so that it is easy to see where each one belongs. */
/** The longest name of an era, in letters, that gets the bigger size. */
const LONG_NAME = 16;
const MOST_LAYERS = 2;
/** How many of its events a merged card names. */
const NAMED = 3;
/** The least height of a card for a whole era, in pixels. */
const LEAST_HEIGHT = 44;
/** The same without a card around it, and the space between two of those. */
const LEAST_ROW = 40;
const ROW_GAP = 2;
/** The card starts this far before its event, so the stem doesn't sit on its corner. */
export const CARD_OFFSET = 14;

/** The room a card needs along the line, with the gap after it. */
export function cardLength({ card }: Look, horizontal: boolean): number {
  return (horizontal ? card.width : card.height) + card.gap;
}

/** The cards on the stage, and the stems that join them to the line. */
export class Cards {
  /** Every card at the current zoom, on screen or not. */
  placed: readonly TrackCard[] = [];
  /** What `placed` was worked out from. */
  private placedKey: unknown[] = [];
  /** The order in which the events of each track get cards. It holds at every zoom. */
  private readonly ranks = new WeakMap<Track, number[]>();
  private readonly list: HTMLElement;
  private readonly elements = new Map<string, CardElement>();

  /** `onFocusLost` is called when the card with the focus goes, and none is selected. */
  constructor(
    parent: HTMLElement,
    private readonly onFocusLost: () => void,
  ) {
    this.list = add(parent, 'ul', 'cg-events');
  }

  /** Which card holds the selected event, or -1. */
  selectedIndex({ selected, selectedTrack, level, tracks }: OpenLevel): number {
    if (selected === null) return -1;
    const event = level.events.findIndex((e) => e.id === selected);
    const holds = (card: TrackCard) => card.members.includes(event);
    const inTrack = this.placed.findIndex(
      (card) => tracks[card.track]?.id === selectedTrack && holds(card),
    );
    return inTrack >= 0 ? inTrack : this.placed.findIndex(holds);
  }

  /** The card that holds the selected event. */
  selected(open: OpenLevel): TrackCard | undefined {
    return this.placed[this.selectedIndex(open)];
  }

  /** Moves the focus to the selected card. */
  focus(open: OpenLevel): void {
    const card = this.selected(open);
    if (!card) return;
    this.elements.get(this.keyOf(card, open.level))?.button.focus({ preventScroll: true });
  }

  /** Takes away every card, so that they are made again. */
  clear(): void {
    for (const { item, custom } of this.elements.values()) {
      custom?.clear();
      item.remove();
    }
    this.elements.clear();
  }

  render(scene: Scene, places: Places): void {
    const { horizontal, length, look, matches, model, open, components } = scene;
    const { level, camera } = open;
    const along = cardLength(look, horizontal) - look.card.gap;
    this.place(scene, places);
    const counts = places.tracks.map(() => ({ total: 0, seen: 0 }));
    for (const card of this.placed) counts[card.track]!.total++;

    const focused = this.list.contains(this.list.ownerDocument.activeElement);
    const selected = this.selected(open);
    const from = camera.left - along - OFFSCREEN;
    const to = camera.left + length + OFFSCREEN;
    const seen = new Set<string>();
    this.placed.forEach((placed) => {
      const count = counts[placed.track]!;
      count.seen++;
      const place = places.tracks[placed.track]!;
      // The selected card keeps its element when it is off screen, so it doesn't lose focus.
      if ((placed.shown < from || placed.at > to) && placed !== selected) return;
      const key = this.keyOf(placed, level);
      seen.add(key);
      const element = this.elementFor(key);
      const { button, stem, card, mark, title, date, more, picture } = element;
      const merged = placed.members.length > 1;
      if (element.shows !== placed || element.search !== matches) {
        element.shows = placed;
        element.search = matches;
        const events = placed.members.map((index) => level.events[index]!);
        const found = matches ? events.filter((event) => matches.has(event.id)).length : 0;
        element.events = events;
        element.found = found;
        button.dataset['event'] = events[0]!.id;
        button.dataset['track'] = place.track.id;
        button.classList.toggle('cg-merged', merged);
        button.classList.toggle('cg-match', found > 0);
        button.classList.toggle('cg-faded', matches !== null && found === 0);
        const color = look.shared(events);
        paint(button, color);
        button.classList.toggle('cg-colored', color !== null);
        const era = look.eraMark(placed.chapter?.id ?? null);
        setIcon(mark, merged ? null : look.event(events[0]!).icon);
        setIcon(element.symbol, merged ? (era.image ?? era.icon) : null);
        element.symbol.classList.toggle('cg-wide', era.image !== null);
        if (merged && era.color) paint(button, era.color);
        element.dateLabel = merged
          ? (placed.chapter?.dateLabel ?? rangeOf(model.calendar, events))
          : events[0]!.dateLabel;
        element.main = merged ? mainEvent(level, placed.members) : null;
        const words = merged
          ? describeMerged(element, placed, scene)
          : {
              title: events[0]!.title,
              line: element.dateLabel + (placed.also > 0 ? `, and ${placed.also} more` : ''),
              more: events[0]!.definition.summary ?? '',
            };
        setText(title, words.title);
        setText(date, words.line);
        setText(more, words.more);
        // Tapping the event it leads with opens that event. Anywhere else opens the card.
        const leads = merged && element.main !== null && !placed.chapter;
        if (leads) element.text.dataset['main'] = element.main!.id;
        else delete element.text.dataset['main'];
        button.classList.toggle('cg-chapter', placed.chapter !== null);
        button.classList.toggle('cg-long', (placed.chapter?.title.length ?? 0) > LONG_NAME);
        button.classList.toggle('cg-strip', element.main !== null);
        const url = merged ? null : pictureOf(events[0]!, look, picture.ownerDocument);
        picture.hidden = url === null;
        picture.classList.toggle('cg-art', !merged && look.image(events[0]!) !== null);
        if (url === null) picture.removeAttribute('src');
        else if (picture.src !== url) picture.src = url;
      }
      const where = place.track.label ? ` in ${place.track.label}` : '';
      const { card: ownCard, mergedCard } = components;
      // Says all that the card shows, in the same words, for people who use their voice.
      const parts = [title, date, ...((merged ? mergedCard : ownCard) ? [] : [more])]
        .map((part) => part.textContent)
        .filter(Boolean);
      const label = `${parts.join(', ')}, ${count.seen} of ${count.total}${where}`;
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
      button.classList.toggle('cg-selected', placed === selected);
      this.renderCustom(scene, element, placed === selected);

      // Not a transform: that would stop cards from covering the stems of other events.
      const at = placed.at - camera.left;
      const { cardDepth, barRoom, gap } = place;
      // The stem starts on the line, wherever that bends, but the card doesn't move with it.
      const bend = look.bend(at);
      const lineAt = place.lineAt + bend;
      const [left, top] = horizontal ? [at, lineAt] : [lineAt, at];
      button.style.left = `${left.toFixed(2)}px`;
      button.style.top = `${top.toFixed(2)}px`;
      const near = placed.layer * (cardDepth + look.card.gap);
      const across =
        (placed.side === -1 ? -barRoom - look.card.gap - near - cardDepth : gap + near) - bend;
      const shift = placed.shown - placed.at;
      const row = look.plain && !horizontal && placed.chapter !== null;
      const room = placed.size - (row ? ROW_GAP : look.card.gap);
      setBox(card, horizontal, shift - CARD_OFFSET, across, room, cardDepth);
      const reach = placed.side === -1 ? across + cardDepth : across;
      setBox(stem, horizontal, 0, 0, 1, Math.hypot(reach, shift));
      // It starts at the event and leans towards a card that has moved along.
      const lean = horizontal ? Math.atan2(-shift, reach) : Math.atan2(shift, reach);
      stem.style.transform = lean === 0 ? '' : `rotate(${lean}rad)`;
    });
    for (const [key, { item, custom }] of this.elements) {
      if (seen.has(key)) continue;
      custom?.clear();
      item.remove();
      this.elements.delete(key);
    }
    // Zooming can merge the focused card into another, or split it.
    if (focused && !this.list.contains(this.list.ownerDocument.activeElement)) {
      if (selected) this.focus(open);
      else this.onFocusLost();
    }
  }

  private keyOf(card: TrackCard, level: Level): string {
    const first = level.events[card.members[0]!]!.id;
    return `${card.members.length === 1 ? 'event' : 'merged'}:${card.track}:${first}`;
  }

  /** Gives every event a card. Panning keeps the zoom, so this is only needed after a zoom. */
  private place(scene: Scene, places: Places) {
    const { axis, look, horizontal, open, display, matches } = scene;
    const { level, camera, viewport, tracks } = open;
    const key = [
      viewport,
      camera.scale,
      tracks,
      display,
      ...(display === 'events' ? [matches, open.selected] : []),
      ...places.tracks.flatMap((place) => [place.layers, place.sides]),
    ];
    if (
      key.length === this.placedKey.length &&
      key.every((part, i) => part === this.placedKey[i])
    ) {
      return;
    }
    this.placedKey = key;
    if (display === 'events') {
      this.placed = places.tracks.flatMap((place, index) => this.choose(scene, place, index));
      return;
    }
    const size = cardLength(look, horizontal);
    const chapters = level.chapters.map((era) => chapterOf(era, axis));
    // Lower cards still have room for a name. Thinner ones don't.
    const least = look.plain ? LEAST_ROW + ROW_GAP : LEAST_HEIGHT + look.card.gap;
    const leastSize = horizontal ? size : Math.min(least, size);
    this.placed = places.tracks.flatMap(({ track, layers, sides }, index) => {
      const { members } = track;
      const at = members.map((i) => axis.eventAt(i));
      const importance = members.map((i) => level.importance[i]!);
      const sections = axis.breaks.length > 0 ? members.map((i) => axis.sectionOf(i)) : undefined;
      const grouping = {
        at,
        importance,
        chapters,
        size,
        leastSize,
        layers,
        sides,
        sections,
        room: scene.length,
      };
      const cards =
        (chapters.length > 0 ? placeChapters(grouping) : null) ??
        placeCards(at, importance, size, layers, sides, sections).map((card) => ({
          ...card,
          chapter: null,
          size,
        }));
      return cards.map((card) => ({
        ...card,
        track: index,
        also: 0,
        members: card.members.map((i) => members[i]!),
      }));
    });
  }

  /** Gives cards to the events that matter most in one track. */
  private choose(scene: Scene, place: TrackPlace, index: number): TrackCard[] {
    const { axis, look, horizontal, open, matches } = scene;
    const { level, viewport, selected } = open;
    const { track, sides } = place;
    const { members } = track;
    const layers = Math.min(place.layers, MOST_LAYERS);
    const size = cardLength(look, horizontal);
    let order = this.ranks.get(track);
    if (!order) {
      order = rankEvents(
        members.map((i) => level.importance[i]!),
        size,
        (zoom) => {
          const at = viewport.axis(viewport.fit.scale * 2 ** zoom);
          return members.map((i) => at.eventAt(i));
        },
      );
      this.ranks.set(track, order);
    }
    if (matches) {
      const found = (i: number) => matches.has(level.events[members[i]!]!.id);
      order = [...order.filter(found), ...order.filter((i) => !found(i))];
    }
    const at = members.map((i) => axis.eventAt(i));
    let cards = chooseCards({ at, order, size, layers, sides });
    // The selected event always has a card. When it has one anyway, nothing moves.
    const chosen = members.findIndex((i) => level.events[i]!.id === selected);
    if (chosen >= 0 && !cards.some((card) => card.members[0] === chosen)) {
      order = [chosen, ...order.filter((i) => i !== chosen)];
      cards = chooseCards({ at, order, size, layers, sides });
    }
    return cards.map((card) => ({
      ...card,
      track: index,
      chapter: null,
      size,
      members: card.members.map((i) => members[i]!),
    }));
  }

  /** Hands a card over to the app's own component, if it has one. */
  private renderCustom({ components, look }: Scene, element: CardElement, selected: boolean) {
    const { card, mergedCard } = components;
    const { events, dateLabel, found, search, main, shows } = element;
    const event = events[0]!;
    if (events.length > 1 ? !mergedCard : !card) return;
    if (!element.custom) {
      element.button.classList.add('cg-custom');
      element.card.replaceChildren();
      element.custom = new Slot<CardProps>(element.card);
    }
    if (events.length > 1) {
      (element.custom as Slot<MergedCardProps>).show(mergedCard!, {
        events,
        title: (shows as TrackCard | null)?.chapter?.title ?? null,
        main,
        dateLabel,
        color: look.shared(events),
        selected,
        matches: search ? found : null,
      });
    } else {
      const { color, icon } = look.event(event);
      const match = search ? found > 0 : null;
      (element.custom as Slot<CardProps>).show(card!, { event, color, icon, selected, match });
    }
  }

  private elementFor(key: string): CardElement {
    const existing = this.elements.get(key);
    if (existing) return existing;
    const doc = this.list.ownerDocument;
    const span = (className: string, parent: HTMLElement) => {
      const node = doc.createElement('span');
      node.className = className;
      parent.append(node);
      return node;
    };
    const item = doc.createElement('li');
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'cg-event';
    button.tabIndex = -1;
    item.append(button);
    const stem = span('cg-stem', button);
    const card = span('cg-card', button);
    const picture = doc.createElement('img');
    picture.className = 'cg-picture';
    // The details have its description, and the card's own name says what the event is.
    picture.alt = '';
    picture.draggable = false;
    picture.loading = 'lazy';
    picture.hidden = true;
    picture.addEventListener('error', () => (picture.hidden = true));
    card.append(picture);
    const symbol = span('cg-symbol', card);
    symbol.hidden = true;
    const text = span('cg-text', card);
    const heading = span('cg-title', text);
    const mark = span('cg-mark', heading);
    const title = span('', heading);
    // Keeps the title and the date apart for anything that reads the text.
    text.append(' ');
    const date = span('cg-date', text);
    text.append(' ');
    const more = span('cg-more', text);
    this.list.append(item);
    const created: CardElement = {
      item,
      button,
      stem,
      card,
      text,
      mark,
      title,
      date,
      more,
      picture,
      symbol,
      custom: null,
      events: [],
      dateLabel: '',
      main: null,
      found: 0,
      shows: null,
      search: null,
    };
    this.elements.set(key, created);
    return created;
  }
}

/** Turns an era's dates into places along the line. */
function chapterOf(
  era: Pick<Chapter, 'title' | 'dateLabel'> & {
    id?: string;
    start: number;
    end: number;
    parts?: readonly { title: string; dateLabel: string; start: number; end: number }[];
  },
  axis: Axis,
): Chapter {
  return {
    id: era.id ?? null,
    title: era.title,
    dateLabel: era.dateLabel,
    from: axis.at(era.start),
    to: axis.at(era.end, true),
    parts: (era.parts ?? []).map((part) => chapterOf(part, axis)),
  };
}

/** The event that matters most in a merged card, if they don't all matter as much. */
function mainEvent({ events, importance }: Level, members: readonly number[]) {
  const most = members.reduce((a, b) => (importance[b]! > importance[a]! ? b : a));
  const stands = members.some((i) => importance[i]! < importance[most]!);
  return stands ? events[most]! : null;
}

/** What a merged card says: its name or main event first, then how much more there is. */
function describeMerged(
  { events, main, dateLabel, found }: CardElement,
  { chapter, members }: TrackCard,
  { model, open }: Scene,
) {
  const count = countOf(model, events);
  const matches = found > 0 ? `${found} ${found === 1 ? 'match' : 'matches'}` : null;
  if (!main) {
    const about = mainTitles(open.level, members);
    if (chapter)
      return { title: chapter.title, line: matches ?? `${count}, ${dateLabel}`, more: about };
    return { title: count, line: matches ?? dateLabel, more: about };
  }
  return {
    title: chapter?.title ?? main.title,
    line: matches ?? (chapter ? main.title : main.dateLabel),
    more: `+ ${events.length - 1} more, ${dateLabel}`,
  };
}

/** Says how many events there are, with the name that a tag has for several of them. */
function countOf({ tags }: TimelineModel, events: readonly TimelineEvent[]): string {
  const shared = tags.find(
    ({ id, many }) => many !== undefined && events.every((event) => event.tags.includes(id)),
  );
  return `${events.length} ${shared?.many ?? 'events'}`;
}

/** Names what matters most in a merged card, in the order it happened. */
function mainTitles({ events, importance }: Level, members: readonly number[]): string {
  return [...members]
    .sort((a, b) => importance[b]! - importance[a]! || a - b)
    .slice(0, NAMED)
    .sort((a, b) => a - b)
    .map((index) => events[index]!.title)
    .join(' · ');
}

/** The address of the image for an event's card, if it has one. */
function pictureOf(event: TimelineEvent, look: Look, doc: Document): string | null {
  const { images } = event.definition;
  const first = Array.isArray(images) ? images[0] : undefined;
  return safeUrl(look.image(event) ?? first?.thumbnail ?? first?.src, doc, 'image');
}
