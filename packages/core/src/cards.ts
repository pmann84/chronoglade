import type { Axis, Level } from './axis.js';
import { placeChapters, type Chapter } from './chapters.js';
import { chooseCards, rankEvents, shareOut } from './choose.js';
import { Slot, type CardProps, type MergedCardProps } from './components.js';
import type { TimelineEvent, TimelineModel } from './data.js';
import { rangeOf } from './dates.js';
import { add, setText } from './dom.js';
import { setBox } from './draw.js';
import { CARD_OFFSET, type Placed } from './layout.js';
import type { Places, TrackPlace } from './places.js';
import { OFFSCREEN, type OpenLevel, type Scene } from './scene.js';
import type { Track } from './tags.js';
import { safeUrl } from './text.js';
import { paint, setIcon, type Look } from './theme.js';

/** A card, and the index of the track it is in. */
export interface TrackCard extends Placed {
  track: number;
  /** The era it stands for, if it is all of one. */
  chapter: Chapter | null;
  /** The room it takes along the line, with the gap after it. */
  size: number;
  /** The stretch of the line that it stands for. */
  from: number;
  to: number;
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

/** The longest name of an era, in letters, that gets the bigger size. */
const LONG_NAME = 16;
/** Without eras there are fewer cards, so that it is easy to see where each one belongs. */
const MOST_LAYERS = 2;
/** The most letters there is room for beside how many more events there are. */
const MOST_DATES = 22;
/** How many of its events a merged card names. */
const NAMED = 3;
/** The least height of a card for a whole era, in pixels. */
const LEAST_HEIGHT = 44;
/** The same without a card around it, and the space between two of those. */
const LEAST_ROW = 37;
const ROW_GAP = 2;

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
    const { horizontal, length, look, matches, open, components } = scene;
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
        const lead = level.events[placed.lead]!;
        button.dataset['event'] = lead.id;
        button.dataset['track'] = place.track.id;
        button.classList.toggle('cg-merged', merged);
        button.classList.toggle('cg-match', found > 0);
        button.classList.toggle('cg-faded', matches !== null && found === 0);
        element.main = merged ? this.mainOf(placed, scene) : null;
        const { main } = element;
        // A card with a main event looks like that event's own, with the rest at its foot.
        const face = placed.chapter ? null : merged ? main : lead;
        const color = face ? look.event(face).color : look.shared(events);
        paint(button, color);
        button.classList.toggle('cg-colored', color !== null);
        const era = look.eraMark(placed.chapter?.id ?? null);
        setIcon(mark, face ? look.event(face).icon : null);
        setIcon(element.symbol, merged ? (era.image ?? era.icon) : null);
        element.symbol.classList.toggle('cg-wide', era.image !== null);
        if (merged && era.color) paint(button, era.color);
        element.dateLabel = merged ? datesOf(placed, scene, events) : lead.dateLabel;
        const words = merged
          ? describeMerged(element, placed, scene)
          : {
              title: lead.title,
              line: lead.dateLabel,
              more: lead.definition.summary ?? '',
              rest: '',
            };
        setText(title, words.title);
        setText(date, words.line);
        setMore(more, words.more, words.rest);
        // Tapping the event it leads with opens that event. Anywhere else opens the card.
        if (main && !placed.chapter) element.text.dataset['main'] = main.id;
        else delete element.text.dataset['main'];
        button.classList.toggle('cg-chapter', placed.chapter !== null);
        button.classList.toggle('cg-long', (placed.chapter?.title.length ?? 0) > LONG_NAME);
        button.classList.toggle('cg-strip', main !== null);
        button.classList.toggle('cg-led', main !== null && !placed.chapter);
        // Next to a picture there is no room to say how much more there is.
        const url = face && !merged ? pictureOf(face, look, picture.ownerDocument) : null;
        picture.hidden = url === null;
        picture.classList.toggle('cg-art', !merged && look.image(lead) !== null);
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
      setBox(stem, horizontal, 0, Math.min(reach, 0), 1, Math.abs(reach));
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
    // It stays the same card when more events join it.
    return `${card.chapter ? 'era' : 'event'}:${card.track}:${level.events[card.lead]!.id}`;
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
    this.placed = places.tracks.flatMap(({ track, layers, sides }, index): TrackCard[] => {
      const { members } = track;
      const at = members.map((i) => axis.eventAt(i));
      const cards = placeChapters({
        ...{ at, chapters, size, leastSize, gap: look.card.gap, layers, sides },
        order: this.rank(scene, track),
        sections: sectionsOf(axis, members),
        room: scene.length,
        start: startOf(open),
      });
      if (!cards) return this.choose(scene, places.tracks[index]!, index);
      return cards.map((card) => ({
        ...card,
        track: index,
        lead: members[card.lead]!,
        members: card.members.map((i) => members[i]!),
      }));
    });
  }

  /** The events of a track, starting with the one that should get a card first. */
  private rank({ look, horizontal, open }: Scene, track: Track): number[] {
    let order = this.ranks.get(track);
    if (!order) {
      const { level, viewport } = open;
      order = rankEvents(
        track.members.map((i) => level.importance[i]!),
        cardLength(look, horizontal),
        look.card.gap,
        (zoom) => {
          const at = viewport.axis(viewport.fit.scale * 2 ** zoom);
          return track.members.map((i) => at.eventAt(i));
        },
      );
      this.ranks.set(track, order);
    }
    return order;
  }

  /** The event that a card leads with, if there is one that says more than how many there are. */
  private mainOf({ members, lead }: TrackCard, { display, open: { level } }: Scene) {
    const { importance, events } = level;
    const stands = members.some((i) => importance[i]! < importance[lead]!);
    return stands || display === 'events' ? events[lead]! : null;
  }

  /** Gives cards to the events that matter most in one track. The rest join the nearest one. */
  private choose(scene: Scene, place: TrackPlace, index: number): TrackCard[] {
    const { axis, look, horizontal, open, matches, display } = scene;
    const { level, selected } = open;
    const { track, sides } = place;
    const { members } = track;
    const layers = Math.min(place.layers, MOST_LAYERS);
    const size = cardLength(look, horizontal);
    const sections = sectionsOf(axis, members);
    const at = members.map((i) => axis.eventAt(i));
    // No card starts before the timeline does.
    const starts = new Array<number>(layers * sides).fill(startOf(open));
    const leadsIn = (order: readonly number[]) =>
      chooseCards({ at, order, size, gap: look.card.gap, layers, sides, sections, starts });
    let order = this.rank(scene, track);
    let leads;
    if (display === 'events') {
      if (matches) {
        const found = (i: number) => matches.has(level.events[members[i]!]!.id);
        order = [...order.filter(found), ...order.filter((i) => !found(i))];
      }
      leads = leadsIn(order);
      // The selected event always has a card. When it has one anyway, nothing moves.
      const chosen = members.findIndex((i) => level.events[i]!.id === selected);
      if (chosen >= 0 && !leads.some((lead) => lead.index === chosen))
        leads = leadsIn([chosen, ...order.filter((i) => i !== chosen)]);
    } else {
      leads = leadsIn(order);
    }
    const shares = shareOut(leads, 0, members.length, at, sections);
    return leads.map(({ index: lead, shown, side, layer }, i) => {
      const { members: share, from, to } = shares[i]!;
      return {
        ...{ track: index, chapter: null, size, shown, side, layer, at: at[lead]!, from, to },
        lead: members[lead]!,
        members: share.map((n) => members[n]!),
      };
    });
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
    start: era.start,
    end: era.end,
    from: axis.at(era.start),
    to: axis.at(era.end, true),
    parts: (era.parts ?? []).map((part) => chapterOf(part, axis)),
  };
}

/** Where the first card can go, a little after the start of the screen. */
const startOf = ({ viewport }: OpenLevel) => CARD_OFFSET + 2 - viewport.before;

/** Says which events have a break between them, if there are any breaks. */
const sectionsOf = (axis: Axis, members: readonly number[]) =>
  axis.breaks.length > 0 ? members.map((i) => axis.sectionOf(i)) : undefined;

/** Says when the events of a merged card were. An era's own words for that can be too long. */
function datesOf({ chapter }: TrackCard, scene: Scene, events: readonly TimelineEvent[]) {
  const { calendar } = scene.model;
  const { start, end } = scene.open.level;
  if (chapter && chapter.dateLabel.length <= MOST_DATES) return chapter.dateLabel;
  // The year goes without saying when nothing happens in another.
  const bare = calendar.sameYear(start, end);
  // An era finishes just before its end.
  if (chapter) return calendar.formatShort(chapter.start, chapter.end - 1, 'day', bare);
  return rangeOf(calendar, events, bare);
}

/** What a merged card says: its name or main event first, then how much more there is. */
function describeMerged(
  { events, main, dateLabel, found }: CardElement,
  { chapter, members }: TrackCard,
  scene: Scene,
) {
  const { model, open } = scene;
  const count = countOf(model, events);
  // The card says it already when it leads with the only match.
  const only = found === 1 && !chapter && main && scene.matches?.has(main.id);
  const matches = found > 0 && !only ? `${found} ${found === 1 ? 'match' : 'matches'}` : null;
  if (!main) {
    const about = mainTitles(open.level, members);
    if (chapter)
      return {
        title: chapter.title,
        line: matches ?? `${count}, ${dateLabel}`,
        more: about,
        rest: '',
      };
    return { title: count, line: matches ?? dateLabel, more: about, rest: '' };
  }
  return {
    title: chapter?.title ?? main.title,
    line: matches ?? (chapter ? main.title : main.dateLabel),
    more: `+ ${events.length - 1} more`,
    rest: dateLabel,
  };
}

/** Shows the last line of a card, with the `rest` at the other end of it. */
function setMore(node: HTMLElement, text: string, rest: string) {
  if (!rest) {
    setText(node, text);
    return;
  }
  node.replaceChildren();
  add(node, 'b', '', text);
  // Only for anything that reads the text.
  add(node, 'span', 'cg-hidden', ', ');
  add(node, 'span', 'cg-rest', rest);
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
