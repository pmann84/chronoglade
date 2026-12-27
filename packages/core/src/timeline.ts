import { PRECISIONS, type Tick } from './calendar.js';
import { focusLevel, topLevel, type Axis, type Level } from './axis.js';
import { parseTimeline } from './data.js';
import { Slot, type CardProps, type Components } from './components.js';
import type { EraProps, MergedCardProps } from './components.js';
import type { Part, TimelineDefinition, TimelineEvent, TimelineModel } from './data.js';
import { Details } from './details.js';
import { add, addButton, icon, setText } from './dom.js';
import { fade, setBox, translate } from './draw.js';
import { connectPointer, touchAction, type InputOptions } from './input.js';
import { placeBars, placeCards, type Placed } from './layout.js';
import { Overview } from './overview.js';
import { Options, READ, SearchBar } from './panels.js';
import { Reader } from './reading.js';
import { SearchIndex } from './search.js';
import { addStyles } from './styles.js';
import { hideAllBut, splitIntoTracks, tagFilter, withoutTag, type Track } from './tags.js';
import { safeUrl } from './text.js';
import { isImage, Look, paint, removeTheme, setIcon, type Theme } from './theme.js';
import { Viewport, type Camera, type View } from './viewport.js';

export type Direction = 'horizontal' | 'vertical';

export interface TimelineOptions {
  data: TimelineDefinition;
  /** How it looks. Without one, it has the default theme. */
  theme?: Theme;
  /** Your own cards, era bands and details, in place of the built-in ones. */
  components?: Components;
  /** Left to right ("horizontal", the default) or top to bottom ("vertical"). */
  direction?: Direction;
  /**
   * Shows the timeline as plain text, in a list that suits a screen reader.
   * People can switch this themselves, and `onStateChange` says when they do.
   */
  reading?: boolean;
  /** Called when someone opens an event, by click, tap or the Enter key. */
  onEventOpen?: (event: TimelineEvent) => void;
  /** Called when the visible stretch of time changes, at most once a frame. */
  onViewChange?: (view: View) => void;
  /** Called when the search, the filters, the tracks or the open event change. */
  onStateChange?: (state: TimelineState) => void;
  /**
   * For a timeline partway down a longer page. Scrolling moves the page, and
   * zooming with the wheel needs Ctrl, or Cmd on a Mac.
   */
  embedded?: boolean;
  /** Turns off ways of moving around with a mouse, touch or keyboard. */
  input?: InputOptions;
  /** Turns off built-in controls. They are all on by default. */
  controls?: TimelineControls;
}

/** Each one can still be used from code when its control is off. */
export interface TimelineControls {
  zoom?: boolean;
  search?: boolean;
  /** The panel for tags, tracks and what is shown. */
  options?: boolean;
  /** The choice of tracks in that panel. */
  tracks?: boolean;
  overview?: boolean;
  /** The switches between the timeline and a list that is easier to read out. */
  reading?: boolean;
  /** The panel that opens with an event. Turn it off to show your own from `onEventOpen`. */
  details?: boolean;
}

export interface TimelineState {
  query: string;
  /** How many events in the current view match the search. */
  matches: number;
  /** The tags that are shown, or null when none are hidden. */
  tags: string[] | null;
  /** The id of the tag group that the timeline is split by. */
  splitBy: string | null;
  hide: Part[];
  /** Whether the timeline is shown as a list. */
  reading: boolean;
  /** The id of the event that is open in the details panel. */
  open: string | null;
}

/** A level that is open, and how it was left when a deeper one was opened. */
interface OpenLevel {
  /** Its events, including any that are filtered out. */
  all: readonly TimelineEvent[];
  level: Level;
  tracks: Track[];
  viewport: Viewport;
  camera: Camera;
  /** Nobody has moved the view yet, so it keeps fitting everything as the size changes. */
  fitted: boolean;
  selected: string | null;
  /** The track of the card that was selected, because an event can be in several. */
  selectedTrack: string;
}

/** A card, and the index of the track it is in. */
interface TrackCard extends Placed {
  track: number;
}

/** Where one track goes, across the direction of time. */
interface TrackPlace {
  track: Track;
  /** Where it starts, and how much room it has. */
  from: number;
  size: number;
  lineAt: number;
  sides: 1 | 2;
  layers: number;
  cardDepth: number;
  /** The room between the line and the cards after it. */
  gap: number;
  bars: BarPlace[];
  /** The room that the bars take up before the line. */
  barRoom: number;
}

interface BarPlace {
  event: TimelineEvent;
  from: number;
  to: number;
  row: number;
}

type PoolKind = 'era' | 'stretch' | 'break' | 'tick' | 'track' | 'bar' | 'dot';

interface CardElement {
  item: HTMLLIElement;
  button: HTMLButtonElement;
  stem: HTMLSpanElement;
  card: HTMLSpanElement;
  /** The icon, which goes before the title. */
  mark: HTMLSpanElement;
  title: HTMLSpanElement;
  date: HTMLSpanElement;
  /** The summary, or what is inside a merged card. */
  more: HTMLElement;
  /** The first image of an event, at the end of its card. */
  picture: HTMLImageElement;
  /** What a custom component draws, instead of the title and date. */
  custom: Slot<CardProps> | Slot<MergedCardProps> | null;
  events: TimelineEvent[];
  dateLabel: string;
  /** How many of its events match the search. */
  found: number;
  /** What its text describes. Placing the cards again makes new objects. */
  shows: Placed | null;
  /** Changes with the search, which changes the text of merged cards. */
  search: unknown;
}

/** Room around the line for the date labels. */
const BAND = { horizontal: 30, vertical: 70 };
/** Room for the date labels before the line, when all the cards are after it. */
const DATES_BEFORE = 66;
const LINE = 2;
/** How many of its events a merged card names. */
const NAMED = 3;
/** The card starts this far before its event, so the stem doesn't sit on its corner. */
const CARD_OFFSET = 14;
const MAX_LAYERS = 6;
const TICK_GAP = { horizontal: 96, vertical: 56 };
const OFFSCREEN = 40;
const ZOOM_STEP = 1.6;
const ERA_ROW = 22;
const MAX_ERA_ROWS = 3;
const BAR_ROW = 9;
const MAX_BAR_ROWS = 3;
/** Dots closer together than this look the same as one. */
const DOT_GAP = 3;
const TRACK_LABEL = 24;
/** The least room for cards in a track. Beyond that, the tracks scroll. */
const TRACK_CARD_WIDTH = 156;
/** Cards are never lower than this, or thinner when time runs down the page. */
const LEAST_DEPTH = 40;
/** With cards on one side of a thin vertical timeline, they fill the room up to this width. */
const MOST_FILL = 420;
/** Below this width, panels open from the bottom instead of the side. */
const NARROW = 600;
/** With less height than this, such as on a phone on its side, the buttons go beside the timeline. */
const SHORT = 340;
/** The least width that leaves room for the buttons there. */
const SHORT_WIDTH = 480;

/** A timeline inside an element of the page. The element decides its size. */
export class Timeline {
  private model: TimelineModel;
  private options: TimelineOptions;
  private look: Look;
  /** The whole timeline, then each merged card that has been opened inside it. */
  private levels: OpenLevel[];

  /** How far the date labels are before the line, or 0 if they are after it. */
  private datesBefore = 0;

  private readonly root: HTMLElement;
  /** Goes between the timeline and the list. It comes before everything else. */
  private readonly readingSwitch: HTMLButtonElement;
  private readonly reader: Reader;
  private readonly body: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly trailBar: HTMLElement;
  private readonly trail: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly line: HTMLElement;
  private readonly tracks: HTMLElement;
  private readonly list: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly hint: HTMLElement;
  private hintTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly overview: Overview;
  private readonly details: Details;
  private readonly searchBar: SearchBar;
  private readonly optionsPanel: Options;
  private readonly buttons: Record<'search' | 'options', HTMLButtonElement>;
  private readonly zoomButtons: HTMLButtonElement[];
  private readonly range: HTMLElement;
  private readonly announcer: HTMLElement;
  private readonly cards = new Map<string, CardElement>();
  /** Custom era bands, by era. */
  private readonly eraSlots = new Map<string, Slot<EraProps>>();
  private readonly pools: Record<PoolKind, HTMLElement[]> = {
    era: [],
    stretch: [],
    break: [],
    tick: [],
    track: [],
    bar: [],
    dot: [],
  };
  private readonly poolLayers: Record<PoolKind, HTMLElement>;

  private size = { width: 0, height: 0 };
  /** Every card at the current zoom, on screen or not. */
  private placed: TrackCard[] = [];
  private places: TrackPlace[] = [];
  /** How far the tracks are scrolled, across the direction of time. */
  private across = 0;
  private acrossLimit = 0;

  private index: SearchIndex;
  private query = '';
  /** The ids of every event that matches the search, or null without one. */
  private matches: Set<string> | null = null;
  private hidden = new Set<string>();
  private off = new Set<Part>();
  private splitBy: string | null = null;
  private reading = false;
  /** The id of the event in the details panel. */
  private opened: string | null = null;
  private lastState = '';
  private placedKey: unknown[] = [];
  private frame = 0;
  private animation = 0;
  /** Where the camera is on its way to, while it is moving there by itself. */
  private target: Camera | null = null;
  private announceTimer: ReturnType<typeof setTimeout> | undefined;
  private reported: View | null = null;
  private covered: ReturnType<typeof coveredBy> | null = null;
  private readonly observer: ResizeObserver | null;
  private readonly disconnectPointer: () => void;

  constructor(container: HTMLElement, options: TimelineOptions) {
    // Check the data before touching the page, so that a mistake leaves it as it was.
    this.model = parseTimeline(options.data);
    this.look = new Look(this.model, options.theme);
    this.options = { ...options };

    this.index = new SearchIndex(this.model);
    this.applyOpening();

    const doc = container.ownerDocument;
    this.root = add(container, 'div', 'chronoglade');
    this.readingSwitch = addButton(this.root, READ, READ, () => this.setReading(!this.reading));
    this.readingSwitch.classList.add('cg-switch');
    this.reader = new Reader(
      this.root,
      (query) => this.search(query),
      (hidden) => this.setHidden(hidden),
    );
    this.trailBar = add(this.root, 'nav', 'cg-trail');
    this.trailBar.setAttribute('aria-label', 'Focused view');
    this.trailBar.hidden = true;
    addButton(this.trailBar, 'Back', '‹ Back', () => this.back());
    addButton(this.trailBar, 'Back to top', '« Top', () => this.backToTop());
    this.trail = add(this.trailBar, 'ol');

    const body = add(this.root, 'div', 'cg-body');
    this.body = body;
    const main = add(body, 'div', 'cg-main');
    this.stage = add(main, 'div', 'cg-stage');
    this.stage.tabIndex = 0;
    // Arrow keys must reach the timeline when a screen reader is on.
    this.stage.setAttribute('role', 'application');
    this.stage.setAttribute('aria-roledescription', 'timeline');
    const layer = (parent: HTMLElement) => {
      const node = add(parent, 'div');
      node.setAttribute('aria-hidden', 'true');
      return node;
    };
    const era = layer(this.stage);
    this.line = add(this.stage, 'div', 'cg-line');
    const [stretch, broken, tick] = [layer(this.stage), layer(this.stage), layer(this.stage)];
    this.tracks = add(this.stage, 'div', 'cg-tracks');
    const [track, bar, dot] = [layer(this.tracks), layer(this.tracks), layer(this.tracks)];
    this.poolLayers = { era, stretch, break: broken, tick, track, bar, dot };
    this.list = add(this.tracks, 'ul', 'cg-events');
    this.empty = add(main, 'p', 'cg-empty', 'No events match the filters.');
    const mac = /Mac|iPhone|iPad/.test(globalThis.navigator?.userAgent ?? '');
    this.hint = add(main, 'p', 'cg-hint', `Hold ${mac ? '⌘' : 'Ctrl'} and scroll to zoom`);
    // The zoom buttons and keys do the same for a screen reader.
    this.hint.setAttribute('aria-hidden', 'true');
    this.hint.hidden = true;

    this.optionsPanel = new Options(main, {
      onHidden: (hidden) => this.setHidden(hidden),
      onSplit: (group) => this.splitInto(group),
      onPart: (part, shown) => this.show(part, shown),
      onRead: () => this.setReading(true),
      onClose: () => this.toggleOptions(false),
    });
    this.details = new Details(
      main,
      (by) => this.step(by),
      () => this.close(),
      () => {
        const card = this.placed[this.selectedIndex()];
        if (card && this.details.isOpen) this.reveal(card);
      },
    );
    this.overview = new Overview(body, {
      isHorizontal: () => this.horizontal,
      viewport: () => this.current.viewport,
      camera: () => this.current.camera,
      stop: () => this.stop(),
      moveTo: (camera) => this.moveTo(camera),
      animateTo: (camera) => this.animateTo(camera),
      zoomBy: (factor) => this.zoomBy(factor),
    });

    this.searchBar = new SearchBar(
      this.root,
      (query) => this.search(query),
      (by) => this.stepMatch(by),
      () => this.toggleSearch(false),
    );
    const controls = add(this.root, 'div', 'cg-bar');
    this.bar = controls;
    this.range = add(controls, 'div', 'cg-range');
    const magnifier = icon(doc, 'M13 13l4 4M8.5 14a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11z');
    const sliders = icon(doc, 'M3 6h7m4 0h3M12 4v4M3 14h3m4 0h7M8 12v4');
    this.buttons = {
      search: addButton(controls, 'Search', magnifier, () => this.toggleSearch()),
      options: addButton(controls, 'View options', sliders, () => this.toggleOptions()),
    };
    for (const button of Object.values(this.buttons)) button.setAttribute('aria-expanded', 'false');
    const control = (label: string, content: string | Node, action: () => void) =>
      addButton(controls, label, content, () => {
        action();
        this.announceRange();
      });
    this.zoomButtons = [
      control('Zoom in', icon(doc, 'M10 4v12M4 10h12'), () => this.zoomBy(ZOOM_STEP)),
      control('Zoom out', icon(doc, 'M4 10h12'), () => this.zoomBy(1 / ZOOM_STEP)),
      control('Fit everything', 'Fit', () => this.fit()),
    ];
    this.announcer = add(this.root, 'div', 'cg-hidden');
    this.announcer.setAttribute('role', 'status');
    addStyles(this.root);
    this.look.apply(this.root);

    this.syncControls();
    this.arrange();
    this.syncDirection();
    this.size = this.measure();
    this.levels = [this.startingLevel()];

    this.disconnectPointer = connectPointer(this.stage, {
      options: () => this.options.input ?? {},
      isEmbedded: () => this.options.embedded === true,
      explainWheel: () => this.showHint(),
      isHorizontal: () => this.horizontal,
      panBy: (along, across) => this.panBy(along, across),
      zoomAt: (factor, x, y) => {
        const box = this.stage.getBoundingClientRect();
        const at = this.horizontal ? x - box.left : y - box.top;
        const { viewport, camera } = this.current;
        this.moveTo(viewport.zoom(camera, factor, at));
      },
      stop: () => this.stop(),
      release: (velocity) => this.glide(velocity),
    });
    this.stage.addEventListener('keydown', this.onKey);
    this.stage.addEventListener('click', this.onClick);
    this.stage.addEventListener('pointerdown', () => this.toggleOptions(false, false));
    // The panel can cover whatever the focus goes to next.
    this.optionsPanel.element.addEventListener('focusout', ({ relatedTarget: next }) => {
      if (!next || next === this.buttons.options) return;
      if (!this.optionsPanel.element.contains(next as Node)) this.toggleOptions(false, false);
    });

    this.observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.resize());
    this.observer?.observe(this.stage);
    this.describe();
    this.render();
    if (options.reading) this.switchReading(true);
    this.lastState = JSON.stringify(this.state);
  }

  /** The stretch of time on screen, in seconds on the timeline's number line. */
  get view(): View {
    return this.current.viewport.view(this.current.camera);
  }

  /** The checked data, with every event's place worked out. */
  get data(): TimelineModel {
    return this.model;
  }

  /** How many merged cards have been opened, one inside the other. */
  get depth(): number {
    return this.levels.length - 1;
  }

  /** Changes any of the options. New data keeps the current view when it still makes sense. */
  update(changes: Partial<TimelineOptions>): void {
    const next = { ...this.options, ...changes };
    const model = next.data === this.options.data ? null : parseTimeline(next.data);
    if (model || next.theme !== this.options.theme) {
      this.look = new Look(model ?? this.model, next.theme);
      if (!this.reading) this.look.apply(this.root);
      this.clearCards();
    }
    if (next.components !== this.options.components) {
      this.clearCards();
      this.clearEras();
    }
    // Only a change counts, so that other updates don't undo what someone has chosen.
    const reading = next.reading === this.options.reading ? this.reading : next.reading === true;
    this.options = next;
    if (model) {
      this.stop();
      this.replaceModel(model);
    }
    if (reading !== this.reading) this.switchReading(reading);
    this.syncControls();
    this.refreshDetails();
    this.resize();
    this.reportState();
  }

  /** What is searched for, filtered, split and open. */
  get state(): TimelineState {
    return {
      query: this.query,
      matches: this.matchesHere().length,
      tags:
        this.hidden.size === 0
          ? null
          : this.model.tags.map((tag) => tag.id).filter((id) => !this.hidden.has(id)),
      splitBy: this.splitBy,
      hide: [...this.off],
      reading: this.reading,
      open: this.opened,
    };
  }

  /**
   * Highlights the events that contain every word of `query`, and fades the
   * rest. An empty query ends the search.
   */
  search(query: string): void {
    this.query = query;
    this.matches = this.index.find(query, this.model.events);
    this.render();
    this.reportState();
  }

  /** Moves to the next event that matches the search, going round at the end. */
  nextMatch(): void {
    this.stepMatch(1);
  }

  previousMatch(): void {
    this.stepMatch(-1);
  }

  /**
   * Shows only events with these tags. With tags from several groups, an event
   * needs one from each. Pass null to show everything.
   */
  showTags(ids: readonly string[] | null): void {
    const unknown = ids?.find((id) => !this.model.tags.some((tag) => tag.id === id));
    if (unknown !== undefined) throw new RangeError(`There is no tag "${unknown}".`);
    this.setHidden(ids === null ? new Set() : hideAllBut(this.model, ids));
  }

  /** Splits the timeline into a track for each tag in a group, or null for one timeline. */
  splitInto(group: string | null): void {
    if (group !== null && !this.model.tagGroups.some(({ id }) => id === group)) {
      throw new RangeError(`There is no tag group "${group}".`);
    }
    if (group === this.splitBy) return;
    this.splitBy = group;
    this.across = 0;
    for (const open of this.levels) {
      open.tracks = this.tracksOf(open.level);
      this.refit(open, this.viewportFor(open.level));
    }
    this.clearCards();
    this.syncOptions();
    this.render();
    this.reportState();
  }

  /** Shows or hides the eras, the bars for spans or the overview strip. */
  show(part: Part, shown: boolean): void {
    if (shown) this.off.delete(part);
    else this.off.add(part);
    this.syncOptions();
    this.syncOverview();
    this.resize();
    this.reportState();
  }

  /**
   * Shows the timeline as a plain list without the theme, or goes back to the
   * timeline. The search and the filters stay as they are.
   */
  setReading(on: boolean): void {
    if (on === this.reading) return;
    const active = this.stage.ownerDocument.activeElement;
    // Whatever has the focus is about to disappear, unless it is the switch.
    const focused = this.root.contains(active);
    this.switchReading(on);
    if (focused) this.readingSwitch.focus({ preventScroll: true });
    this.announce(on ? 'Showing a list' : 'Showing the timeline');
    this.reportState();
  }

  /** Opens an event, as a click on its card does. In the list, it goes to the event. */
  open(id: string): void {
    if (!this.model.events.some((event) => event.id === id)) {
      throw new RangeError(`There is no event "${id}".`);
    }
    this.openEvent(id);
  }

  /** Closes the details panel. */
  close(): void {
    if (this.opened === null) return;
    const focused = this.details.element.contains(this.stage.ownerDocument.activeElement);
    this.opened = null;
    this.details.hide();
    if (focused) {
      this.stage.focus({ preventScroll: true });
      this.focusSelected();
    }
    this.reportState();
  }

  /**
   * Zooms in (above 1) or out (below 1), around the selected event if it is on
   * screen and around the middle of the view if not.
   */
  zoomBy(factor: number): void {
    const { level, viewport } = this.current;
    // Quick presses add up, instead of each starting from wherever the last one had got to.
    const camera = this.target ?? this.current.camera;
    const selected = level.events.findIndex((event) => event.id === this.current.selected);
    // The event's own place, because its card may be merged with earlier ones.
    const at = selected < 0 ? -1 : viewport.axis(camera.scale).eventAt(selected) - camera.left;
    const anchor = at >= 0 && at <= this.length ? at : this.length / 2;
    this.animateTo(viewport.zoom(camera, factor, anchor));
  }

  /** Shows everything in the current view. */
  fit(): void {
    this.animateTo(this.current.viewport.fit);
    this.current.fitted = true;
  }

  /**
   * Shows the time between two dates, written as they are in the data. This
   * leaves an open merged card that has nothing between them.
   */
  showRange(start: string, end: string): void {
    const from = this.model.calendar.parse(start).start;
    const to = this.model.calendar.parse(end).end;
    if (to <= from) throw new RangeError(`"${end}" is before "${start}".`);
    // A merged card that is open may have nothing at that time.
    const inside = ({ start, end }: Level) => from <= end && to > start;
    let depth = this.depth;
    while (depth > 0 && !inside(this.levels[depth]!.level)) depth--;
    if (depth < this.depth) this.returnTo(depth);
    this.animateTo(this.current.viewport.show({ start: from, end: to }));
  }

  /**
   * Highlights an event and brings it into view. If it is inside a merged
   * card, that card is highlighted. Pass null to clear it.
   */
  select(id: string | null): void {
    this.finishZoom();
    // The search can leave it out of the list.
    if (this.reading && id !== null && this.matches?.has(id) === false) this.search('');
    if (id !== null && !this.current.level.events.some((event) => event.id === id)) {
      if (!this.model.events.some((event) => event.id === id)) {
        throw new RangeError(`There is no event "${id}".`);
      }
      // It exists, but it is filtered out, or not inside the merged card that is open.
      if (!this.levels[0]!.level.events.some((event) => event.id === id)) {
        this.setHidden(new Set());
      }
      if (!this.current.level.events.some((event) => event.id === id)) this.backToTop();
    }
    this.current.selected = id;
    if (this.reading) {
      this.render();
      if (id !== null) this.reader.goTo(id, false);
      return;
    }
    const card = this.placed[this.selectedIndex()];
    if (card) this.reveal(card);
    this.render();
  }

  /** Leaves the merged card that is open and returns to where it was opened from. */
  back(): void {
    if (this.depth > 0) this.returnTo(this.depth - 1);
  }

  /** Leaves every open merged card and returns to the whole timeline. */
  backToTop(): void {
    if (this.depth > 0) this.returnTo(0);
  }

  /** Removes the timeline from the page. */
  destroy(): void {
    this.stop();
    cancelAnimationFrame(this.frame);
    clearTimeout(this.announceTimer);
    clearTimeout(this.hintTimer);
    this.observer?.disconnect();
    this.disconnectPointer();
    // Custom components may have something to clean up.
    this.clearCards();
    this.clearEras();
    this.details.hide();
    this.root.remove();
  }

  private get current(): OpenLevel {
    return this.levels[this.levels.length - 1]!;
  }

  /** The list always has the whole timeline, even if a merged card was open before. */
  private get levelInUse(): OpenLevel {
    return this.reading ? this.levels[0]! : this.current;
  }

  private get horizontal() {
    return this.options.direction !== 'vertical';
  }

  /** The size of the stage in the direction that time runs. */
  private get length() {
    return this.horizontal ? this.size.width : this.size.height;
  }

  /** The room a card needs along the line, with the gap after it. */
  private get cardLength() {
    return (this.horizontal ? this.look.card.width : this.look.card.height) + this.look.card.gap;
  }

  private measure() {
    return { width: this.stage.clientWidth, height: this.stage.clientHeight };
  }

  /** Fits the arrangement of the panels and buttons to the room there is. */
  private arrange() {
    const { clientWidth: width, clientHeight: height } = this.root;
    const short = height > 0 && height < SHORT && width >= SHORT_WIDTH;
    this.root.classList.toggle('cg-short', short);
    this.root.classList.toggle('cg-narrow', width < NARROW && !short);
  }

  private viewportFor(level: Level): Viewport {
    // A hidden timeline has no size. It is worked out again once it has one.
    const { cardLength } = this;
    return new Viewport(level, { length: this.length || 600, cardLength, single: this.single });
  }

  /** True when a vertical timeline is too thin for cards on both sides of the line. */
  private get oneColumn() {
    if (this.horizontal || this.splitBy !== null) return false;
    const side = (this.size.width - ERA_ROW - BAND.vertical) / 2;
    return this.size.width > 0 && side < this.look.card.width + this.look.card.gap;
  }

  /** True when there may be room for only one card at each point of the line. */
  private get single() {
    const { height } = this.size;
    const side = (height - BAND.horizontal) / 2 - ERA_ROW;
    const low = this.horizontal && height > 0 && side < LEAST_DEPTH + this.look.card.gap * 2;
    return low || this.oneColumn || this.splitBy !== null;
  }

  private openLevel(level: Level, all: readonly TimelineEvent[]): OpenLevel {
    const viewport = this.viewportFor(level);
    return {
      all,
      level,
      tracks: this.tracksOf(level),
      viewport,
      camera: viewport.fit,
      fitted: true,
      selected: null,
      selectedTrack: '',
    };
  }

  private tracksOf(level: Level): Track[] {
    if (this.splitBy === null) {
      return [{ id: '', label: '', members: level.events.map((_, i) => i) }];
    }
    const tags = this.model.tags.filter((tag) => tag.group === this.splitBy);
    return splitIntoTracks(level.events, tags);
  }

  private startingLevel(): OpenLevel {
    const { model } = this;
    const level = topLevel(model, tagFilter(model, this.hidden));
    const open = this.openLevel(level, model.events);
    if (this.model.view) {
      open.camera = open.viewport.show(this.model.view);
      open.fitted = false;
    }
    return open;
  }

  private resize() {
    if (this.reading) {
      this.render();
      return;
    }
    this.settle();
    this.arrange();
    this.syncDirection();
    this.size = this.measure();
    for (const open of this.levels) this.refit(open, this.viewportFor(open.level));
    this.render();
  }

  private syncDirection() {
    const { embedded = false, input = {} } = this.options;
    this.root.dataset['direction'] = this.horizontal ? 'horizontal' : 'vertical';
    this.stage.style.touchAction = touchAction(this.horizontal, embedded, input);
    // The strip is always dragged along, so it only has to leave swipes across it.
    this.overview.element.style.touchAction = touchAction(this.horizontal, embedded, {});
  }

  private refit(open: OpenLevel, viewport: Viewport) {
    const before = open.viewport.frame;
    const { frame } = viewport;
    if (viewport.level === open.level) {
      const same = (part: keyof typeof frame) => before[part] === frame[part];
      if (same('length') && same('cardLength') && same('single')) return;
      open.camera = open.fitted ? viewport.fit : viewport.carryOver(open.viewport, open.camera);
    }
    open.viewport = viewport;
  }

  /** Sets up what the data asks for at the start. */
  private applyOpening() {
    const { tags, splitBy, hide } = this.model.opening;
    this.hidden = tags === null ? new Set() : hideAllBut(this.model, tags);
    this.splitBy = splitBy;
    this.off = new Set(hide);
  }

  private setHidden(hidden: Set<string>) {
    this.stop();
    this.hidden = hidden;
    this.reopenLevels();
    this.syncOptions();
    this.refreshDetails();
    this.render();
    this.reportState();
    // The list says this itself.
    if (!this.reading) {
      const { length } = this.levels[0]!.level.events;
      this.announce(`Showing ${length} of ${this.model.events.length} events`);
    }
  }

  private replaceModel(model: TimelineModel) {
    this.model = model;
    this.index = new SearchIndex(model);
    this.matches = this.index.find(this.query, model.events);
    const known = new Set(model.tags.flatMap((tag) => [tag.id, withoutTag(tag.group)]));
    this.hidden = new Set([...this.hidden].filter((id) => known.has(id)));
    if (!model.tagGroups.some((group) => group.id === this.splitBy)) this.splitBy = null;
    this.reopenLevels();
  }

  /** Works out every open level again, after the data or the filters change. */
  private reopenLevels() {
    const { model } = this;
    const shows = tagFilter(model, this.hidden);
    const levels: OpenLevel[] = [];
    for (const old of this.levels) {
      const parent = levels[levels.length - 1];
      let next: OpenLevel;
      if (!parent) {
        next = this.openLevel(topLevel(model, shows), model.events);
      } else {
        const ids = new Set(old.all.map((event) => event.id));
        const events = parent.all.filter((event) => ids.has(event.id));
        if (events.length === 0) break;
        const ordered = old.level.ordered && events.length === parent.all.length;
        const title = this.rangeOf(events);
        next = this.openLevel(focusLevel(model, title, events, ordered, shows), events);
      }
      if (!old.fitted && !old.level.ordered && !next.level.ordered) {
        const view = old.viewport.view(old.camera);
        if (view.start < next.level.end && view.end > next.level.start) {
          next.camera = this.keepPlace(old, next.viewport);
          next.fitted = false;
        } else if (!parent) {
          next = this.startingLevel();
        }
      }
      if (next.level.events.some((event) => event.id === old.selected)) {
        next.selected = old.selected;
        next.selectedTrack = old.selectedTrack;
      }
      levels.push(next);
    }
    this.levels = levels;
    this.clearCards();
    this.describe();
  }

  private keepPlace({ viewport, camera, level }: OpenLevel, next: Viewport): Camera {
    const same =
      level.start === next.level.start &&
      level.end === next.level.end &&
      level.gaps.length === next.level.gaps.length &&
      level.gaps.every((gap, i) => {
        const other = next.level.gaps[i]!;
        return gap.start === other.start && gap.end === other.end;
      }) &&
      level.stretches.length === next.level.stretches.length &&
      level.stretches.every((stretch, i) => stretch.count === next.level.stretches[i]!.count);
    if (same) return next.clamp(camera);
    const middle = viewport.axis(camera.scale).timeAt(camera.left + viewport.frame.length / 2);
    return next.centreOn(camera.scale, middle);
  }

  private isOn(control: keyof TimelineControls): boolean {
    return this.options.controls?.[control] !== false;
  }

  /** Matches the built-in controls to the options and the data. */
  private syncControls() {
    const { model } = this;
    const parts: Part[] = [];
    if (model.eras.length > 0) parts.push('eras');
    if (model.events.some((event) => event.end > event.start)) parts.push('spans');
    if (this.isOn('overview')) parts.push('overview');
    const [tracks, reading] = [this.isOn('tracks'), this.isOn('reading')];
    const choices = this.optionsPanel.build(model, this.look, { parts, tracks, reading });
    this.readingSwitch.hidden = !reading;
    this.syncOptions();
    this.buttons.options.hidden = !choices || !this.isOn('options');
    this.buttons.search.hidden = !this.isOn('search');
    for (const button of this.zoomButtons) button.hidden = !this.isOn('zoom');
    if (this.buttons.options.hidden) this.toggleOptions(false, false);
    if (this.buttons.search.hidden) this.searchBar.element.hidden = true;
    if (!this.isOn('details') && this.opened !== null) this.close();
    this.syncOverview();
  }

  private syncOverview() {
    this.overview.element.hidden = !this.isOn('overview') || this.off.has('overview');
  }

  private syncOptions() {
    const { hidden, splitBy, off } = this;
    this.optionsPanel.sync({ hidden, splitBy, off });
    // A mark on the button, because some events are missing.
    this.buttons.options.classList.toggle('cg-filtering', hidden.size > 0);
    const label = hidden.size > 0 ? 'View options, some events are hidden' : 'View options';
    this.buttons.options.setAttribute('aria-label', label);
  }

  private toggleSearch(open = this.searchBar.element.hidden) {
    this.searchBar.element.hidden = !open;
    this.buttons.search.setAttribute('aria-expanded', String(open));
    // The search bar takes room from the timeline.
    this.resize();
    if (open) {
      this.searchBar.focus();
    } else {
      if (this.query) this.search('');
      this.buttons.search.focus({ preventScroll: true });
    }
  }

  private toggleOptions(open = this.optionsPanel.element.hidden, focus = true) {
    this.buttons.options.setAttribute('aria-expanded', String(open));
    if (this.optionsPanel.element.hidden !== open) return;
    this.optionsPanel.element.hidden = !open;
    if (!focus) return;
    if (open) this.optionsPanel.focus();
    else this.buttons.options.focus({ preventScroll: true });
  }

  private switchReading(on: boolean) {
    if (on) {
      this.settle();
      this.stop();
      this.close();
      this.toggleOptions(false, false);
      removeTheme(this.root);
    } else {
      this.look.apply(this.root);
    }
    this.reading = on;
    this.root.classList.toggle('cg-reading', on);
    const label = on ? 'Show the timeline' : READ;
    this.readingSwitch.setAttribute('aria-label', label);
    this.readingSwitch.textContent = label;
    this.reader.element.hidden = !on;
    this.body.hidden = on;
    this.bar.hidden = on;
    this.trailBar.hidden = on || this.depth === 0;
    // Someone who searched the list needs a way to clear it.
    const searching = !on && this.query !== '' && this.isOn('search');
    this.searchBar.element.hidden = !searching;
    this.buttons.search.setAttribute('aria-expanded', String(searching));
    this.resize();
  }

  /** Says how to zoom, because scrolling moves the page instead. */
  private showHint() {
    clearTimeout(this.hintTimer);
    this.hint.hidden = false;
    this.hintTimer = setTimeout(() => (this.hint.hidden = true), 1500);
  }

  private reportState() {
    const text = JSON.stringify(this.state);
    if (text === this.lastState) return;
    this.lastState = text;
    this.options.onStateChange?.(this.state);
  }

  /** The indexes of the events in the current view that match the search. */
  private matchesHere(): number[] {
    const { matches } = this;
    if (!matches) return [];
    return this.levelInUse.level.events.flatMap((event, i) => (matches.has(event.id) ? [i] : []));
  }

  private stepMatch(by: 1 | -1) {
    this.finishZoom();
    const found = this.matchesHere();
    if (found.length === 0) return;
    const { level, viewport, camera, selected } = this.levelInUse;
    let from = level.events.findIndex((event) => event.id === selected);
    if (from < 0) {
      // Start from what is on screen.
      const first = this.firstEventAfter(viewport.axis(camera.scale), camera.left);
      from = by === 1 ? first - 1 : first;
    }
    const next =
      by === 1
        ? (found.find((i) => i > from) ?? found[0]!)
        : (found.findLast((i) => i < from) ?? found[found.length - 1]!);
    const { id, title } = level.events[next]!;
    this.select(id);
    this.announce(`${title}, ${found.indexOf(next) + 1} of ${found.length} matches`);
    if (this.opened !== null) this.openEvent(id, false);
  }

  private clearCards() {
    for (const { item, custom } of this.cards.values()) {
      custom?.clear();
      item.remove();
    }
    this.cards.clear();
  }

  private clearEras() {
    for (const slot of this.eraSlots.values()) {
      slot.clear();
      slot.element.remove();
    }
    this.eraSlots.clear();
  }

  private describe() {
    const { title, events } = this.current.level;
    const count = events.length;
    this.stage.setAttribute(
      'aria-label',
      `${title}, ${count} ${count === 1 ? 'event' : 'events'}. ` +
        'Use the arrow keys to move between events, Enter to open one, and plus and minus to zoom.',
    );
    this.trailBar.hidden = this.reading || this.depth === 0;
    this.empty.hidden = count > 0;
    this.trail.replaceChildren(
      ...this.levels.map((open, i) => {
        const item = this.stage.ownerDocument.createElement('li');
        item.textContent = open.level.title;
        if (i === this.depth) item.setAttribute('aria-current', 'location');
        return item;
      }),
    );
  }

  private panBy(pixels: number, across = 0) {
    const { scale, left } = this.current.camera;
    this.across = Math.min(Math.max(this.across - across, 0), this.acrossLimit);
    this.moveTo(this.current.viewport.clamp({ scale, left: left - pixels }));
  }

  private moveTo(camera: Camera) {
    this.current.camera = camera;
    this.current.fitted = false;
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  private stop() {
    cancelAnimationFrame(this.animation);
    this.animation = 0;
    if (this.target) {
      this.target = null;
      this.current.fitted = false;
    }
  }

  /** Goes straight to where the view is gliding to, for changes that can't wait for it. */
  private settle() {
    if (!this.target) return;
    const { current, target } = this;
    const { fitted } = current;
    this.stop();
    current.camera = target;
    current.fitted = fitted;
  }

  /** Which cards there are depends on the zoom, so moving between them needs the final one. */
  private finishZoom() {
    if (!this.target || this.target.scale === this.current.camera.scale) return;
    this.settle();
    this.render();
  }

  private get reducedMotion() {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  private animateTo(target: Camera) {
    this.stop();
    const open = this.current;
    if (this.reducedMotion || this.length === 0) {
      this.moveTo(target);
      return;
    }
    const from = open.camera;
    const { viewport, fitted } = open;
    const began = performance.now();
    this.target = target;
    const step = (now: number) => {
      const t = Math.min(Math.max((now - began) / 220, 0), 1);
      const wasFitted = open.fitted;
      this.moveTo(viewport.between(from, target, 1 - (1 - t) ** 3));
      open.fitted = wasFitted;
      if (t === 1) this.target = null;
      this.animation = t < 1 ? requestAnimationFrame(step) : 0;
    };
    open.fitted = fitted && target === viewport.fit;
    this.animation = requestAnimationFrame(step);
  }

  /** Lets a drag carry on and slow down after it is let go. */
  private glide(velocity: number) {
    if (this.reducedMotion || Math.abs(velocity) < 0.1) return;
    let last = performance.now();
    const step = (now: number) => {
      const elapsed = Math.max(now - last, 0);
      last = now;
      this.panBy(velocity * elapsed);
      velocity *= Math.exp(-elapsed / 180);
      this.animation = Math.abs(velocity) > 0.02 ? requestAnimationFrame(step) : 0;
    };
    this.animation = requestAnimationFrame(step);
  }

  /** Moves a card into view, clear of a details panel that covers the end of the timeline. */
  private reveal(card: TrackCard) {
    const { viewport, camera } = this.current;
    const place = this.places[card.track];
    if (place && this.acrossLimit > 0) {
      const top = place.from + this.across;
      const visible = this.places.reduce((sum, { size }) => sum + size, 0) - this.acrossLimit;
      const least = top + place.size - visible;
      this.across = Math.min(Math.max(this.across, least), Math.max(top, 0));
      this.across = Math.min(Math.max(this.across, 0), this.acrossLimit);
    }
    const length = this.length - this.coveredLength();
    const at = card.at - camera.left;
    const end = card.shown - camera.left - CARD_OFFSET + this.cardLength - this.look.card.gap;
    if (at >= CARD_OFFSET && end <= length) return;
    this.animateTo(viewport.clamp({ scale: camera.scale, left: card.at - length / 2 }));
  }

  private coveredLength(): number {
    // Nothing is in sight behind the bigger details, so what matters is where they go back to.
    if (this.details.expanded) return 0;
    if (!this.details.isOpen || this.horizontal === this.root.classList.contains('cg-narrow'))
      return 0;
    const { offsetWidth, offsetHeight } = this.details.element;
    // At the side it is a little way in from the edge.
    return this.horizontal ? offsetWidth + 8 : offsetHeight;
  }

  private readonly onClick = (event: MouseEvent) => {
    const target = (event.target as Element).closest<HTMLElement>('[data-event]');
    const id = target?.dataset['event'];
    if (id === undefined) return;
    this.current.selected = id;
    this.current.selectedTrack = target!.dataset['track'] ?? '';
    // A bar belongs to one event, even if that event's card is merged.
    if (target!.classList.contains('cg-span')) this.openEvent(id);
    else this.openSelected();
  };

  private openSelected() {
    const card = this.placed[this.selectedIndex()];
    if (!card) return;
    if (card.members.length === 1) this.openEvent(this.current.level.events[card.members[0]!]!.id);
    else this.focusOn(card);
  }

  private openEvent(id: string, focus = true) {
    // Select it first, because that can lead to another level or change the filters.
    this.select(id);
    if (this.reading) {
      this.reader.goTo(id, focus);
    } else if (this.isOn('details')) {
      this.opened = id;
      this.refreshDetails();
      // The panel may cover it now.
      const card = this.placed[this.selectedIndex()];
      if (card) this.reveal(card);
      if (focus) this.details.focus();
    } else if (focus) {
      this.focusSelected();
    }
    this.reportState();
    const event = this.model.events.find((e) => e.id === id);
    if (event) this.options.onEventOpen?.(event);
  }

  /** Moves the details panel to the event before or after the one it shows. */
  private step(by: 1 | -1) {
    const { events } = this.current.level;
    const next = events[events.findIndex((event) => event.id === this.opened) + by];
    if (next) this.openEvent(next.id, false);
  }

  /** Updates the details panel, or closes it if its event is no longer in view. */
  private refreshDetails() {
    if (this.opened === null) return;
    const { events } = this.current.level;
    const index = events.findIndex((event) => event.id === this.opened);
    if (index < 0) {
      this.close();
      return;
    }
    const event = events[index]!;
    const labels = new Map(this.model.tags.map((tag) => [tag.id, tag.label]));
    this.details.show(event, {
      number: index + 1,
      total: events.length,
      mark: this.look.event(event),
      tags: event.tags.map((id) => ({ id, label: labels.get(id) ?? id, ...this.look.tag(id) })),
      custom: this.options.components?.details,
    });
  }

  /** Opens a merged card, which then takes over the whole area. */
  private focusOn(card: TrackCard) {
    this.stop();
    const { level } = this.current;
    const events = card.members.map((index) => level.events[index]!);
    const title = this.rangeOf(events);
    // Spreading them out by date would only merge them all again.
    const ordered = events.length === level.events.length;
    this.levels.push(this.openLevel(focusLevel(this.model, title, events, ordered), events));
    this.changeLevel();
    this.stage.focus({ preventScroll: true });
    this.announce(`Focused on ${events.length} events, ${title}`);
  }

  private returnTo(depth: number) {
    this.stop();
    const focused = this.root.contains(this.stage.ownerDocument.activeElement);
    this.levels.length = depth + 1;
    this.changeLevel();
    if (focused) {
      this.stage.focus({ preventScroll: true });
      this.focusSelected();
    }
    this.announce(`Back to ${this.current.level.title}`);
  }

  private changeLevel() {
    this.clearCards();
    this.across = 0;
    this.describe();
    this.refreshDetails();
    this.reportState();
    // The trail takes up room when it appears, or when it wraps onto another line.
    this.resize();
  }

  private readonly onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.options.input?.keyboard === false) return;
    const last = this.placed.length - 1;
    const go = (index: number) => {
      const card = this.placed[Math.min(Math.max(index, 0), last)];
      if (!card) return;
      this.current.selectedTrack = this.current.tracks[card.track]!.id;
      this.select(this.current.level.events[card.members[0]!]!.id);
      this.focusSelected();
    };
    /** Goes to the nearest card in the track before or after this one. */
    const changeTrack = (by: 1 | -1) => {
      const from = this.placed[index];
      if (!from) {
        go(Math.max(visible, 0));
        return;
      }
      let nearest = -1;
      this.placed.forEach((card, i) => {
        if (card.track !== from.track + by) return;
        const best = this.placed[nearest];
        if (!best || Math.abs(card.at - from.at) < Math.abs(best.at - from.at)) nearest = i;
      });
      if (nearest >= 0) go(nearest);
    };
    const index = this.selectedIndex();
    // With nothing selected, start from what is on screen.
    const visible = this.placed.findIndex((card) => card.at >= this.current.camera.left);
    const zoom = (factor: number) => {
      this.zoomBy(factor);
      this.announceRange();
    };
    const [back, on] = this.horizontal ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    if (this.current.tracks.length > 1 && (event.key === back || event.key === on)) {
      changeTrack(event.key === on ? 1 : -1);
      event.preventDefault();
      return;
    }
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        go(index >= 0 ? index + 1 : visible >= 0 ? visible : last);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        go(index >= 0 ? index - 1 : visible >= 0 ? visible - 1 : last);
        break;
      case 'Home':
        go(0);
        break;
      case 'End':
        go(last);
        break;
      case '+':
      case '=':
        zoom(ZOOM_STEP);
        break;
      case '-':
      case '_':
        zoom(1 / ZOOM_STEP);
        break;
      case '/':
        if (!this.isOn('search')) return;
        this.toggleSearch(true);
        break;
      case 'Escape':
        if (this.opened !== null) {
          this.close();
        } else if (this.current.selected !== null) {
          this.select(null);
          this.stage.focus({ preventScroll: true });
        } else if (this.depth > 0) {
          this.back();
        } else {
          return;
        }
        break;
      case 'Enter':
      case ' ':
        if (index < 0) return;
        this.openSelected();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  /** Which card holds the selected event, or -1. */
  private selectedIndex(): number {
    const { selected, selectedTrack, level, tracks } = this.current;
    if (selected === null) return -1;
    const event = level.events.findIndex((e) => e.id === selected);
    const holds = (card: TrackCard) => card.members.includes(event);
    const inTrack = this.placed.findIndex(
      (card) => tracks[card.track]?.id === selectedTrack && holds(card),
    );
    return inTrack >= 0 ? inTrack : this.placed.findIndex(holds);
  }

  private focusSelected() {
    const card = this.placed[this.selectedIndex()];
    if (card) this.cards.get(this.keyOf(card))?.button.focus({ preventScroll: true });
  }

  private keyOf(card: TrackCard): string {
    const first = this.current.level.events[card.members[0]!]!.id;
    return `${card.members.length === 1 ? 'event' : 'merged'}:${card.track}:${first}`;
  }

  private announce(message: string) {
    clearTimeout(this.announceTimer);
    this.announcer.textContent = message;
  }

  /** Reads out the new range once zooming has settled. */
  private announceRange() {
    clearTimeout(this.announceTimer);
    this.announceTimer = setTimeout(() => this.announce(`Showing ${this.rangeInView()}`), 500);
  }

  private rangeInView(): string {
    const { level } = this.current;
    if (level.ordered) return level.events.every((e) => e.undated) ? 'Undated' : level.title;
    const { start, end } = this.datesInView();
    if (start === end) return 'Undated';
    return this.model.calendar.formatRange(start, end);
  }

  /**
   * The part of the view that has dates. The view goes further at the ends, to
   * make room for cards, but that room isn't time that the timeline covers.
   */
  private datesInView(): View {
    if (this.covered?.model !== this.model) this.covered = coveredBy(this.model);
    let { first, last } = this.covered;
    // A single moment has no length, so its level covers the time around it.
    if (first >= last) ({ start: first, end: last } = this.current.level);
    const inside = (time: number) => Math.min(Math.max(time, first), last);
    const { view } = this;
    return { start: inside(view.start), end: inside(view.end) };
  }

  /** Describes when some events happened, no more precisely than their dates are written. */
  private rangeOf(events: readonly TimelineEvent[]): string {
    let start = Infinity;
    let end = -Infinity;
    let finest = PRECISIONS.length - 1;
    for (const event of events) {
      if (event.undated) continue;
      start = Math.min(start, event.start);
      // A span finishes just before its end.
      end = Math.max(end, event.span ? event.end - 1 : event.end);
      finest = Math.min(finest, PRECISIONS.indexOf(event.precision));
    }
    if (start > end) return 'Undated';
    return this.model.calendar.formatRange(start, end, PRECISIONS[finest]);
  }

  private render() {
    if (this.reading) {
      const left = new Set(this.levels[0]!.level.events.map((event) => event.id));
      this.reader.show(this.model, {
        query: this.query,
        shows: ({ id }) => left.has(id) && this.matches?.has(id) !== false,
        hidden: this.hidden,
        search: this.isOn('search'),
        filters: this.isOn('options'),
      });
      return;
    }
    if (this.length === 0) return;
    const { horizontal } = this;
    const { level, viewport, camera } = this.current;
    const axis = viewport.axis(camera.scale);
    const breadth = horizontal ? this.size.height : this.size.width;
    const eras = this.placeEras(axis);
    const band = BAND[horizontal ? 'horizontal' : 'vertical'];
    const lineAt = this.placeTracks(axis, breadth, eras.rows * ERA_ROW, band);
    setBox(this.line, horizontal, 0, lineAt, this.length, LINE);

    this.renderEras(eras.items, breadth);
    this.renderStretches(axis, lineAt, band);
    this.renderBreaks(axis, lineAt);
    this.renderTicks(axis, lineAt, band);
    this.renderTracks();
    this.renderSpans();
    this.renderCards(axis);
    this.renderDots(axis);

    const label = this.rangeInView();
    this.range.textContent = label;
    if (!this.overview.element.hidden) {
      const shown = this.off.has('eras') ? [] : this.model.eras;
      this.overview.render({ look: this.look, eras: shown, matches: this.matches, label });
    }
    this.renderSearch();
    const view = viewport.view(camera);
    if (this.reported?.start !== view.start || this.reported.end !== view.end) {
      this.reported = view;
      if (!level.ordered) this.options.onViewChange?.({ ...view });
    }
  }

  private renderSearch() {
    if (this.searchBar.element.hidden) return;
    const found = this.matchesHere();
    const { level, selected } = this.current;
    const at = found.findIndex((i) => level.events[i]!.id === selected);
    let status = '';
    if (this.matches) {
      if (found.length === 0) status = 'No matches';
      else if (at >= 0) status = `${at + 1} of ${found.length}`;
      else status = `${found.length} ${found.length === 1 ? 'match' : 'matches'}`;
    }
    this.searchBar.sync(this.query, status, found.length > 0);
  }

  /** Works out where the line and each track go. Returns the place of the line. */
  private placeTracks(axis: Axis, breadth: number, gutter: number, band: number): number {
    const { tracks } = this.current;
    const { horizontal } = this;
    const depth = horizontal ? this.look.card.height : this.look.card.width;
    const layersIn = (room: number) =>
      Math.min(Math.max(Math.floor(room / (depth + this.look.card.gap)), 1), MAX_LAYERS);
    // A narrow vertical timeline has thinner cards rather than none.
    const depthIn = (room: number, layers: number, widest = depth) =>
      Math.max(Math.min(widest, room / layers - this.look.card.gap), LEAST_DEPTH);

    if (this.splitBy === null) {
      this.acrossLimit = 0;
      const track = tracks[0]!;
      const { bars, room: barRoom } = this.placeSpans(axis, track);
      // The bars sit just before the line, and the date labels just after it.
      let lineAt = Math.round((breadth + gutter + barRoom - band) / 2);
      let room = lineAt - gutter - barRoom - this.look.card.gap;
      let layers = layersIn(room);
      let sides: 1 | 2 = 2;
      let widest = depth;
      let gap = band - LINE / 2;
      this.datesBefore = 0;
      // With no room for cards on both sides, they all go after the line.
      if (horizontal && room < LEAST_DEPTH + this.look.card.gap) {
        sides = 1;
        lineAt = gutter + barRoom + 8;
        room = breadth - lineAt - band;
        const fits = Math.floor(room / (LEAST_DEPTH + this.look.card.gap));
        layers = Math.max(Math.min(fits, 2), layersIn(room));
      }
      // Two thin columns of cards have no room for their text, so there is one wide column instead.
      if (this.oneColumn) {
        sides = 1;
        layers = 1;
        gap = 16;
        this.datesBefore = barRoom + 8;
        lineAt = gutter + DATES_BEFORE + barRoom;
        // The card keeps its distance from the far edge too.
        room = breadth - lineAt - gap;
        widest = Math.max(depth, MOST_FILL);
      }
      const cardDepth = depthIn(room, layers, widest);
      this.places = [
        { track, from: 0, size: breadth, lineAt, sides, layers, cardDepth, gap, bars, barRoom },
      ];
      setBox(this.tracks, horizontal, 0, 0, this.length, breadth);
      return lineAt;
    }

    this.datesBefore = 0;
    // The dates stay in place along one edge, and the tracks share the rest.
    const lineAt = gutter + 10;
    const start = lineAt + band;
    const room = Math.max(breadth - start, 0);
    const before = horizontal ? TRACK_LABEL : 6;
    const spans = tracks.map((track) => this.placeSpans(axis, track));
    const least =
      (horizontal ? depth : Math.min(depth, TRACK_CARD_WIDTH)) + before + this.look.card.gap * 2;
    const sizes = spans.map((span) => Math.max(room / tracks.length, least + span.room));
    const total = sizes.reduce((sum, size) => sum + size, 0);
    this.acrossLimit = Math.max(total - room, 0);
    // Less than a pixel over is only rounding.
    if (this.acrossLimit < 1) this.acrossLimit = 0;
    this.across = Math.min(this.across, this.acrossLimit);
    let from = -this.across;
    this.places = tracks.map((track, i) => {
      const { bars, room: barRoom } = spans[i]!;
      const size = sizes[i]!;
      const cards = size - before - barRoom - this.look.card.gap;
      const layers = layersIn(cards);
      const place: TrackPlace = {
        track,
        from,
        size,
        lineAt: from + before + barRoom,
        sides: 1,
        layers,
        cardDepth: depthIn(cards, layers),
        gap: this.look.card.gap,
        bars,
        barRoom,
      };
      from += size;
      return place;
    });
    setBox(this.tracks, horizontal, 0, start, this.length, room);
    return lineAt;
  }

  private renderTracks() {
    const { horizontal } = this;
    const shown = this.splitBy === null ? [] : this.places;
    this.root.classList.toggle('cg-split', shown.length > 0);
    const nodes = this.pool('track', shown.length);
    shown.forEach(({ track, from, size, lineAt }, i) => {
      const node = nodes[i]!;
      setBox(node, horizontal, 0, from, this.length, size);
      node.style.setProperty('--cg-line-at', `${lineAt - from - LINE / 2}px`);
      const { color, icon } = this.look.tag(track.id);
      paint(node, color);
      setText(
        node.firstElementChild!,
        icon && !isImage(icon) ? `${icon} ${track.label}` : track.label,
      );
    });
  }

  /** Reuses elements between frames. Returns `count` elements of one kind. */
  private pool(kind: PoolKind, count: number): HTMLElement[] {
    const nodes = this.pools[kind];
    while (nodes.length < count) {
      const node = this.stage.ownerDocument.createElement('div');
      node.className = `cg-${kind === 'bar' ? 'span' : kind}`;
      if (kind !== 'dot' && kind !== 'bar') {
        node.append(this.stage.ownerDocument.createElement('span'));
      }
      this.poolLayers[kind].append(node);
      nodes.push(node);
    }
    for (const extra of nodes.splice(count)) extra.remove();
    return nodes;
  }

  private placeEras(axis: Axis) {
    const { level, camera } = this.current;
    const { eras } = this.model;
    if (level.ordered || this.off.has('eras')) return { items: [], rows: 0 };
    const all = eras.map((era) => ({ era, from: axis.at(era.start), to: axis.at(era.end, true) }));
    const rows = placeBars(all, MAX_ERA_ROWS, 0);
    return {
      items: all
        .map((item, i) => ({
          ...item,
          row: rows[i]!,
          tint: i % 2,
          color: this.look.era(item.era, i),
        }))
        .filter(({ from, to }) => to > camera.left && from < camera.left + this.length),
      rows: Math.max(...rows, -1) + 1,
    };
  }

  private renderEras(items: ReturnType<Timeline['placeEras']>['items'], breadth: number) {
    const { horizontal } = this;
    const { left } = this.current.camera;
    const axis = this.current.viewport.axis(this.current.camera.scale);
    const nodes = this.pool('era', items.length);
    const custom = this.options.components?.era;
    const seen = new Set<string>();
    items.forEach(({ era, from, to, row, tint, color }, i) => {
      const node = nodes[i]!;
      // Browsers can't draw boxes millions of pixels long, so only the visible part is.
      const start = Math.max(from - left, -OFFSCREEN);
      const end = Math.min(to - left, this.length + OFFSCREEN);
      setBox(node, horizontal, start, 0, end - start, breadth);
      node.dataset['tint'] = String(tint);
      paint(node, color, '--cg-era');
      const soft = [axis.at(era.startLatest) - left, axis.at(era.endEarliest, true) - left];
      fade(node, horizontal, start, end, soft[0]!, soft[1]!);
      const label = node.firstElementChild as HTMLElement;
      const visible = Math.min(end, this.length) - Math.max(start, 0);
      // The name stays in view for as long as its era does.
      node.classList.toggle('cg-custom', custom !== undefined);
      if (custom) {
        seen.add(era.id);
        label.hidden = true;
        let slot = this.eraSlots.get(era.id);
        if (!slot) this.eraSlots.set(era.id, (slot = new Slot(add(node, 'div'))));
        // The bands are reused as eras come and go, but each era keeps its own element.
        if (slot.element.parentElement !== node) node.append(slot.element);
        // Only the part on screen, so that whatever it says can be seen.
        const from = Math.max(-start, 0);
        setBox(slot.element, horizontal, from, 0, Math.max(visible, 0), breadth);
        slot.show(custom, { era, color });
        return;
      }
      label.hidden = row < 0 || visible < 30;
      setText(label, era.title);
      const along = Math.max(-start, 0);
      setBox(label, horizontal, along, Math.max(row, 0) * ERA_ROW, visible, ERA_ROW);
    });
    for (const [id, slot] of this.eraSlots) {
      if (seen.has(id)) continue;
      slot.clear();
      slot.element.remove();
      this.eraSlots.delete(id);
    }
  }

  private renderStretches(axis: Axis, lineAt: number, band: number) {
    const { level, camera } = this.current;
    const { horizontal } = this;
    // When everything shares one date the order is all there is, and there is no gap to mark.
    const shown = level.ordered && !level.events[0]?.undated ? [] : level.stretches;
    const nodes = this.pool('stretch', shown.length);
    shown.forEach((_, i) => {
      const node = nodes[i]!;
      const start = Math.max(axis.stretchStarts[i]! - camera.left, -OFFSCREEN);
      const finish = axis.stretchStarts[i]! + axis.stretchLengths[i]! - camera.left;
      const end = Math.min(finish, this.length + OFFSCREEN);
      node.hidden = end <= start;
      setBox(node, horizontal, start, lineAt - 6, Math.max(end - start, 0), 14);
      const label = node.firstElementChild as HTMLElement;
      setText(label, 'Undated');
      label.style.transform = horizontal
        ? `translate(-50%, ${(band - 16) / 2 + 8}px)`
        : this.besideLine(14);
    });
  }

  /** Moves a label to the side of a vertical line that has room for it. */
  private besideLine(gap: number): string {
    return this.datesBefore > 0
      ? `translate(calc(-100% - ${this.datesBefore}px), -50%)`
      : `translate(${gap}px, -50%)`;
  }

  /** Marks where empty time has been shortened. */
  private renderBreaks(axis: Axis, lineAt: number) {
    const { left } = this.current.camera;
    const shown = axis.breaks
      .map(({ start, length }) => ({ from: axis.at(start) - left, length }))
      .filter(({ from, length }) => from + length > 0 && from < this.length);
    const nodes = this.pool('break', shown.length);
    shown.forEach(({ from, length }, i) => {
      setBox(nodes[i]!, this.horizontal, from + length / 2 - 5, lineAt - 7, 10, 14);
    });
  }

  private renderTicks(axis: Axis, lineAt: number, band: number) {
    const { level, camera } = this.current;
    const { horizontal } = this;
    const gap = TICK_GAP[horizontal ? 'horizontal' : 'vertical'];
    const { start, end } = this.datesInView();
    const ticks = level.ordered || start === end ? [] : this.ticksBetween(axis, start, end, gap);
    const nodes = this.pool('tick', ticks.length);
    ticks.forEach((tick, i) => {
      const node = nodes[i]!;
      const label = node.firstElementChild as HTMLElement;
      node.classList.toggle('cg-major', tick.major);
      node.style.transform = translate(horizontal, axis.at(tick.time) - camera.left, lineAt);
      setText(label, tick.label);
      label.style.transform = horizontal
        ? `translate(-50%, ${(band - 16) / 2 + 2}px)`
        : this.besideLine(8);
    });
  }

  /** The marks for the dates on screen, without any for shortened gaps. */
  private ticksBetween(axis: Axis, start: number, end: number, gap: number): Tick[] {
    const { calendar } = this.model;
    const ticks: Tick[] = [];
    let from = start;
    for (const skipped of [...axis.breaks, { start: end, end }]) {
      const to = Math.min(skipped.start, end);
      if (to > from) {
        for (const tick of calendar.ticks(from, to, gap / axis.scale)) {
          const last = ticks[ticks.length - 1];
          // The marks on either side of a break can be too close together.
          if (last && axis.at(tick.time) - axis.at(last.time) < gap * 0.7) {
            if (last.major || !tick.major) continue;
            ticks.pop();
          }
          ticks.push(tick);
        }
      }
      from = Math.max(from, skipped.end);
    }
    return ticks;
  }

  /** Finds rows for spans and imprecise dates, which are drawn as bars beside the line. */
  private placeSpans(axis: Axis, track: Track): { bars: BarPlace[]; room: number } {
    const { level, camera } = this.current;
    if (level.ordered || this.off.has('spans')) return { bars: [], room: 0 };
    let events = level.bars;
    if (this.splitBy !== null) {
      const ids = new Set(track.members.map((i) => level.events[i]!.id));
      events = events.filter((event) => ids.has(event.id));
    }
    const all = events.map((event) => ({
      event,
      from: axis.at(event.start),
      to: axis.at(event.end, true),
    }));
    const rows = placeBars(all, MAX_BAR_ROWS, 2);
    const used = rows.reduce((most, row) => Math.max(most, row + 1), 0);
    return {
      bars: all
        .map((item, i) => ({ ...item, row: rows[i]! }))
        .filter(
          ({ from, to, row }) =>
            row >= 0 && to - from > DOT_GAP && to > camera.left && from < camera.left + this.length,
        ),
      room: used * BAR_ROW,
    };
  }

  private renderSpans() {
    const { horizontal } = this;
    const { camera, viewport, selected } = this.current;
    const axis = viewport.axis(camera.scale);
    const items = this.places.flatMap(({ bars, lineAt, track }) =>
      bars.map((bar) => ({ ...bar, lineAt, track: track.id })),
    );
    const nodes = this.pool('bar', items.length);
    items.forEach(({ event, from, to, row, lineAt, track }, i) => {
      const node = nodes[i]!;
      const start = Math.max(from - camera.left, -OFFSCREEN);
      const end = Math.min(to - camera.left, this.length + OFFSCREEN);
      setBox(node, horizontal, start, lineAt - (row + 1) * BAR_ROW, end - start, BAR_ROW - 3);
      node.dataset['event'] = event.id;
      node.dataset['track'] = track;
      paint(node, this.look.event(event).color);
      node.classList.toggle('cg-selected', event.id === selected);
      node.classList.toggle('cg-faded', this.matches?.has(event.id) === false);
      const solidFrom = event.span ? axis.at(event.startLatest) : (from + to) / 2;
      const solidTo = event.span ? axis.at(event.endEarliest, true) : (from + to) / 2;
      fade(node, horizontal, start, end, solidFrom - camera.left, solidTo - camera.left);
    });
  }

  private renderDots(axis: Axis) {
    const { camera } = this.current;
    const { events } = this.current.level;
    const spots: { at: number; lineAt: number; color: string | null }[] = [];
    for (const { track, lineAt } of this.places) {
      const first = this.firstEventAfter(axis, camera.left - OFFSCREEN, track.members);
      let last = -Infinity;
      for (let i = first; i < track.members.length; i++) {
        const at = axis.eventAt(track.members[i]!) - camera.left;
        if (at > this.length + OFFSCREEN) break;
        if (at - last < DOT_GAP) continue;
        last = at;
        spots.push({ at, lineAt, color: this.look.event(events[track.members[i]!]!).color });
      }
    }
    const nodes = this.pool('dot', spots.length);
    spots.forEach(({ at, lineAt, color }, i) => {
      paint(nodes[i]!, color);
      nodes[i]!.style.transform = translate(this.horizontal, at, lineAt + LINE / 2);
    });
  }

  /** Finds the first of some events, given by index, that is at or after a position. */
  private firstEventAfter(axis: Axis, position: number, members?: readonly number[]): number {
    let low = 0;
    let high = members ? members.length : this.current.level.events.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (axis.eventAt(members ? members[middle]! : middle) < position) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  /** Gives every event a card. Panning keeps the zoom, so this is only needed after a zoom. */
  private placeAllCards(axis: Axis) {
    const { level, camera, viewport, tracks } = this.current;
    const key = [
      viewport,
      camera.scale,
      tracks,
      ...this.places.flatMap((place) => [place.layers, place.sides]),
    ];
    if (
      key.length === this.placedKey.length &&
      key.every((part, i) => part === this.placedKey[i])
    ) {
      return;
    }
    this.placedKey = key;
    this.placed = this.places.flatMap(({ track, layers, sides }, index) => {
      const { members } = track;
      const cards = placeCards(
        members.map((i) => axis.eventAt(i)),
        members.map((i) => level.importance[i]!),
        this.cardLength,
        layers,
        sides,
        axis.breaks.length > 0 ? members.map((i) => axis.sectionOf(i)) : undefined,
      );
      return cards.map((card) => ({
        ...card,
        track: index,
        members: card.members.map((i) => members[i]!),
      }));
    });
  }

  private renderCards(axis: Axis) {
    const { level, camera } = this.current;
    const { horizontal, matches } = this;
    const cardLength = this.cardLength - this.look.card.gap;
    this.placeAllCards(axis);
    const counts = this.places.map(() => ({ total: 0, seen: 0 }));
    for (const card of this.placed) counts[card.track]!.total++;

    const focused = this.list.contains(this.stage.ownerDocument.activeElement);
    const selected = this.placed[this.selectedIndex()];
    const from = camera.left - cardLength - OFFSCREEN;
    const to = camera.left + this.length + OFFSCREEN;
    const seen = new Set<string>();
    this.placed.forEach((placed) => {
      const count = counts[placed.track]!;
      count.seen++;
      const place = this.places[placed.track]!;
      // The selected card keeps its element when it is off screen, so it doesn't lose focus.
      if ((placed.shown < from || placed.at > to) && placed !== selected) return;
      const key = this.keyOf(placed);
      seen.add(key);
      const element = this.cardFor(key);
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
        const color = this.look.shared(events);
        paint(button, color);
        button.classList.toggle('cg-colored', color !== null);
        setIcon(mark, merged ? null : this.look.event(events[0]!).icon);
        setText(title, merged ? `${events.length} events` : events[0]!.title);
        element.dateLabel = merged ? this.rangeOf(events) : events[0]!.dateLabel;
        let line = element.dateLabel;
        if (merged && found > 0) line = `${found} ${found === 1 ? 'match' : 'matches'}`;
        setText(date, line);
        const about = merged ? this.mainTitles(placed.members) : events[0]!.definition.summary;
        setText(more, about ?? '');
        const url = merged ? null : pictureOf(events[0]!, picture.ownerDocument);
        picture.hidden = url === null;
        if (url === null) picture.removeAttribute('src');
        else if (picture.src !== url) picture.src = url;
      }
      const where = place.track.label ? ` in ${place.track.label}` : '';
      const { card: ownCard, mergedCard } = this.options.components ?? {};
      // Says all that the card shows, in the same words, for people who use their voice.
      const parts = [title, date, ...((merged ? mergedCard : ownCard) ? [] : [more])]
        .map((part) => part.textContent)
        .filter(Boolean);
      const label = `${parts.join(', ')}, ${count.seen} of ${count.total}${where}`;
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
      button.classList.toggle('cg-selected', placed === selected);
      this.renderCustomCard(element, placed === selected);

      // Not a transform: that would stop cards from covering the stems of other events.
      const at = placed.at - camera.left;
      const { lineAt, cardDepth, barRoom, gap } = place;
      const [left, top] = horizontal ? [at, lineAt] : [lineAt, at];
      button.style.left = `${left.toFixed(2)}px`;
      button.style.top = `${top.toFixed(2)}px`;
      const near = placed.layer * (cardDepth + this.look.card.gap);
      const across =
        placed.side === -1 ? -barRoom - this.look.card.gap - near - cardDepth : gap + near;
      const shift = placed.shown - placed.at;
      setBox(card, horizontal, shift - CARD_OFFSET, across, cardLength, cardDepth);
      const reach = placed.side === -1 ? across + cardDepth : across;
      setBox(stem, horizontal, 0, 0, 1, Math.hypot(reach, shift));
      // It starts at the event and leans towards a card that has moved along.
      const lean = horizontal ? Math.atan2(-shift, reach) : Math.atan2(shift, reach);
      stem.style.transform = lean === 0 ? '' : `rotate(${lean}rad)`;
    });
    for (const [key, { item, custom }] of this.cards) {
      if (seen.has(key)) continue;
      custom?.clear();
      item.remove();
      this.cards.delete(key);
    }
    // Zooming can merge the focused card into another, or split it.
    if (focused && !this.list.contains(this.stage.ownerDocument.activeElement)) {
      if (selected) this.focusSelected();
      else this.stage.focus({ preventScroll: true });
    }
  }

  /** Names what matters most in a merged card, in the order it happened. */
  private mainTitles(members: readonly number[]): string {
    const { events, importance } = this.current.level;
    return [...members]
      .sort((a, b) => importance[b]! - importance[a]! || a - b)
      .slice(0, NAMED)
      .sort((a, b) => a - b)
      .map((index) => events[index]!.title)
      .join(' · ');
  }

  /** Hands a card over to the app's own component, if it has one. */
  private renderCustomCard(element: CardElement, selected: boolean) {
    const { card, mergedCard } = this.options.components ?? {};
    const { events, dateLabel, found, search } = element;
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
        dateLabel,
        color: this.look.shared(events),
        selected,
        matches: search ? found : null,
      });
    } else {
      const { color, icon } = this.look.event(event);
      const match = search ? found > 0 : null;
      (element.custom as Slot<CardProps>).show(card!, { event, color, icon, selected, match });
    }
  }

  private cardFor(key: string): CardElement {
    const existing = this.cards.get(key);
    if (existing) return existing;
    const doc = this.stage.ownerDocument;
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
      mark,
      title,
      date,
      more,
      picture,
      custom: null,
      events: [],
      dateLabel: '',
      found: 0,
      shows: null,
      search: null,
    };
    this.cards.set(key, created);
    return created;
  }
}

/** Adds a timeline to an element of the page. */
export function createTimeline(container: HTMLElement, options: TimelineOptions): Timeline {
  return new Timeline(container, options);
}

/** The address of the image for an event's card, if it has one. */
function pictureOf({ definition: { images } }: TimelineEvent, doc: Document): string | null {
  const first = Array.isArray(images) ? images[0] : undefined;
  return safeUrl(first?.thumbnail ?? first?.src, doc, 'image');
}

/** Finds the first and last moments that the data covers. */
function coveredBy(model: TimelineModel) {
  let first = model.view?.start ?? Infinity;
  // Anything with a length finishes just before its end.
  let last = model.view ? model.view.end - 1 : -Infinity;
  for (const event of model.events) {
    if (event.undated) continue;
    first = Math.min(first, event.start);
    last = Math.max(last, event.span ? event.end - 1 : event.end);
  }
  for (const era of model.eras) {
    first = Math.min(first, era.start);
    last = Math.max(last, era.end - 1);
  }
  return { model, first, last };
}
