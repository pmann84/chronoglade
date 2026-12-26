import { PRECISIONS } from './calendar.js';
import { focusLevel, topLevel, type Axis, type Level } from './axis.js';
import { parseTimeline } from './data.js';
import type { TimelineDefinition, TimelineEvent, TimelineModel } from './data.js';
import { connectPointer } from './input.js';
import { placeBars, placeCards, type Placed } from './layout.js';
import { addStyles } from './styles.js';
import { Viewport, type Camera, type View } from './viewport.js';

export type Direction = 'horizontal' | 'vertical';

export interface TimelineOptions {
  data: TimelineDefinition;
  /** Left to right ("horizontal", the default) or top to bottom ("vertical"). */
  direction?: Direction;
  /** Called when someone opens an event, by click, tap or the Enter key. */
  onEventOpen?: (event: TimelineEvent) => void;
  /** Called when the visible stretch of time changes, at most once a frame. */
  onViewChange?: (view: View) => void;
}

/** A level that is open, and how it was left when a deeper one was opened. */
interface OpenLevel {
  level: Level;
  viewport: Viewport;
  camera: Camera;
  /** Nobody has moved the view yet, so it keeps fitting everything as the size changes. */
  fitted: boolean;
  selected: string | null;
}

interface CardElement {
  item: HTMLLIElement;
  button: HTMLButtonElement;
  stem: HTMLSpanElement;
  card: HTMLSpanElement;
  title: HTMLSpanElement;
  date: HTMLSpanElement;
  /** What its text describes. Placing the cards again makes new objects. */
  shows: Placed | null;
}

const CARD = { width: 176, height: 58, gap: 10 };
/** Room around the line for the date labels. */
const BAND = { horizontal: 30, vertical: 70 };
const LINE = 2;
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

/** A timeline inside an element of the page. The element decides its size. */
export class Timeline {
  private model: TimelineModel;
  private options: TimelineOptions;
  /** The whole timeline, then each merged card that has been opened inside it. */
  private levels: OpenLevel[];

  private readonly root: HTMLElement;
  private readonly trail: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly line: HTMLElement;
  private readonly list: HTMLElement;
  private readonly range: HTMLElement;
  private readonly announcer: HTMLElement;
  private readonly cards = new Map<string, CardElement>();
  private readonly pools: Record<'era' | 'stretch' | 'tick' | 'bar' | 'dot', HTMLElement[]> = {
    era: [],
    stretch: [],
    tick: [],
    bar: [],
    dot: [],
  };
  private readonly poolLayers: Record<keyof Timeline['pools'], HTMLElement>;

  private size = { width: 0, height: 0 };
  /** Every card at the current zoom, on screen or not. */
  private placed: Placed[] = [];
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
    this.options = { ...options };

    const doc = container.ownerDocument;
    const element = (tag: string, className: string, parent: HTMLElement) => {
      const node = doc.createElement(tag);
      node.className = className;
      parent.append(node);
      return node;
    };
    const button = (parent: HTMLElement, label: string, text: string, action: () => void) => {
      const node = element('button', '', parent) as HTMLButtonElement;
      node.type = 'button';
      node.textContent = text;
      node.setAttribute('aria-label', label);
      node.addEventListener('click', action);
    };

    this.root = element('div', 'chronoglade', container);
    const trailBar = element('nav', 'cg-trail', this.root);
    trailBar.setAttribute('aria-label', 'Focused view');
    trailBar.hidden = true;
    button(trailBar, 'Back', '‹ Back', () => this.back());
    button(trailBar, 'Back to top', '« Top', () => this.backToTop());
    this.trail = element('ol', '', trailBar);

    this.stage = element('div', 'cg-stage', this.root);
    this.stage.tabIndex = 0;
    // Arrow keys must reach the timeline when a screen reader is on.
    this.stage.setAttribute('role', 'application');
    this.stage.setAttribute('aria-roledescription', 'timeline');
    const layer = () => {
      const node = element('div', '', this.stage);
      node.setAttribute('aria-hidden', 'true');
      return node;
    };
    const era = layer();
    this.line = element('div', 'cg-line', this.stage);
    this.poolLayers = { era, stretch: layer(), tick: layer(), bar: layer(), dot: layer() };
    this.list = element('ul', 'cg-events', this.stage);

    const bar = element('div', 'cg-bar', this.root);
    this.range = element('div', 'cg-range', bar);
    const control = (label: string, text: string, action: () => void) =>
      button(bar, label, text, () => {
        action();
        this.announceRange();
      });
    control('Zoom in', '+', () => this.zoomBy(ZOOM_STEP));
    control('Zoom out', '−', () => this.zoomBy(1 / ZOOM_STEP));
    control('Show everything', 'Fit', () => this.fit());
    this.announcer = element('div', 'cg-hidden', this.root);
    this.announcer.setAttribute('role', 'status');
    addStyles(this.root);

    this.size = this.measure();
    this.levels = [this.startingLevel()];

    this.disconnectPointer = connectPointer(this.stage, {
      isHorizontal: () => this.horizontal,
      panBy: (pixels) => this.panBy(pixels),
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

    this.observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.resize());
    this.observer?.observe(this.stage);
    this.describe();
    this.render();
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
    this.options = next;
    if (model) {
      this.stop();
      this.replaceModel(model);
      this.describe();
    }
    this.resize();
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
    if (id !== null && !this.current.level.events.some((event) => event.id === id)) {
      if (!this.model.events.some((event) => event.id === id)) {
        throw new RangeError(`There is no event "${id}".`);
      }
      // It exists, but not inside the merged card that is open.
      this.backToTop();
    }
    this.current.selected = id;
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
    this.observer?.disconnect();
    this.disconnectPointer();
    this.root.remove();
  }

  private get current(): OpenLevel {
    return this.levels[this.levels.length - 1]!;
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
    return (this.horizontal ? CARD.width : CARD.height) + CARD.gap;
  }

  private measure() {
    return { width: this.stage.clientWidth, height: this.stage.clientHeight };
  }

  private viewportFor(level: Level): Viewport {
    // A hidden timeline has no size. It is worked out again once it has one.
    return new Viewport(level, { length: this.length || 600, cardLength: this.cardLength });
  }

  private openLevel(level: Level): OpenLevel {
    const viewport = this.viewportFor(level);
    return { level, viewport, camera: viewport.fit, fitted: true, selected: null };
  }

  private startingLevel(): OpenLevel {
    const open = this.openLevel(topLevel(this.model));
    if (this.model.view) {
      open.camera = open.viewport.show(this.model.view);
      open.fitted = false;
    }
    return open;
  }

  private resize() {
    if (this.target) {
      const { current, target } = this;
      const { fitted } = current;
      this.stop();
      current.camera = target;
      current.fitted = fitted;
    }
    this.size = this.measure();
    for (const open of this.levels) this.refit(open, this.viewportFor(open.level));
    this.render();
  }

  private refit(open: OpenLevel, viewport: Viewport) {
    const { length, cardLength } = open.viewport.frame;
    if (viewport.level === open.level) {
      if (length === viewport.frame.length && cardLength === viewport.frame.cardLength) return;
      open.camera = open.fitted ? viewport.fit : viewport.carryOver(open.viewport, open.camera);
    }
    open.viewport = viewport;
  }

  /** Moves every open level to new data, as far as its events are still there. */
  private replaceModel(model: TimelineModel) {
    const old = this.levels;
    this.model = model;
    const levels: OpenLevel[] = [];
    for (const open of old) {
      const parent = levels[levels.length - 1];
      let next: OpenLevel;
      if (!parent) {
        next = this.startingLevel();
      } else {
        const ids = new Set(open.level.events.map((event) => event.id));
        const events = parent.level.events.filter((event) => ids.has(event.id));
        if (events.length === 0) break;
        const ordered = open.level.ordered && events.length === parent.level.events.length;
        next = this.openLevel(focusLevel(model, this.rangeOf(events), events, ordered));
      }
      const view = open.viewport.view(open.camera);
      const overlaps = view.start < next.level.end && view.end > next.level.start;
      if (!open.fitted && overlaps && !open.level.ordered && !next.level.ordered) {
        next.camera = next.viewport.show(view);
        next.fitted = false;
      }
      if (next.level.events.some((event) => event.id === open.selected)) {
        next.selected = open.selected;
      }
      levels.push(next);
    }
    this.levels = levels;
    this.clearCards();
  }

  private clearCards() {
    for (const { item } of this.cards.values()) item.remove();
    this.cards.clear();
  }

  private describe() {
    const { title, events } = this.current.level;
    const count = events.length;
    this.stage.setAttribute(
      'aria-label',
      `${title}, ${count} ${count === 1 ? 'event' : 'events'}. ` +
        'Use the arrow keys to move between events, Enter to open one, and plus and minus to zoom.',
    );
    this.root.firstElementChild!.toggleAttribute('hidden', this.depth === 0);
    this.trail.replaceChildren(
      ...this.levels.map((open, i) => {
        const item = this.stage.ownerDocument.createElement('li');
        item.textContent = open.level.title;
        if (i === this.depth) item.setAttribute('aria-current', 'location');
        return item;
      }),
    );
  }

  private panBy(pixels: number) {
    const { scale, left } = this.current.camera;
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

  private reveal(card: Placed) {
    const { viewport, camera } = this.current;
    const at = card.at - camera.left;
    if (at >= CARD_OFFSET && at + this.cardLength <= this.length) return;
    this.animateTo(viewport.clamp({ scale: camera.scale, left: card.at - this.length / 2 }));
  }

  private readonly onClick = (event: MouseEvent) => {
    const target = (event.target as Element).closest<HTMLElement>('[data-event]');
    const id = target?.dataset['event'];
    if (id === undefined) return;
    this.current.selected = id;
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

  private openEvent(id: string) {
    this.select(id);
    this.focusSelected();
    const event = this.model.events.find((e) => e.id === id);
    if (event) this.options.onEventOpen?.(event);
  }

  /** Opens a merged card, which then takes over the whole area. */
  private focusOn(card: Placed) {
    this.stop();
    const { level } = this.current;
    const events = card.members.map((index) => level.events[index]!);
    const title = this.rangeOf(events);
    // Spreading them out by date would only merge them all again.
    const ordered = events.length === level.events.length;
    this.levels.push(this.openLevel(focusLevel(this.model, title, events, ordered)));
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
    this.describe();
    // The trail takes up room when it appears, or when it wraps onto another line.
    this.resize();
  }

  private readonly onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const last = this.placed.length - 1;
    const go = (index: number) => {
      const card = this.placed[Math.min(Math.max(index, 0), last)];
      if (!card) return;
      this.select(this.current.level.events[card.members[0]!]!.id);
      this.focusSelected();
    };
    const index = this.selectedIndex();
    // With nothing selected, start from what is on screen.
    const visible = this.placed.findIndex((card) => card.at >= this.current.camera.left);
    const zoom = (factor: number) => {
      this.zoomBy(factor);
      this.announceRange();
    };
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
      case 'Escape':
        if (this.current.selected !== null) {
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
    const { selected, level } = this.current;
    if (selected === null) return -1;
    const index = level.events.findIndex((event) => event.id === selected);
    return this.placed.findIndex((card) => card.members.includes(index));
  }

  private focusSelected() {
    const card = this.placed[this.selectedIndex()];
    if (card) this.cards.get(this.keyOf(card))?.button.focus({ preventScroll: true });
  }

  private keyOf(card: Placed): string {
    const first = this.current.level.events[card.members[0]!]!.id;
    return card.members.length === 1 ? `event:${first}` : `merged:${first}`;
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
    if (this.length === 0) return;
    const { horizontal } = this;
    const { level, viewport, camera } = this.current;
    const axis = viewport.axis(camera.scale);
    const direction = horizontal ? 'horizontal' : 'vertical';
    this.root.dataset['direction'] = direction;

    const eras = this.placeEras(axis);
    const bars = this.placeSpans(axis);
    const breadth = horizontal ? this.size.height : this.size.width;
    const band = BAND[direction];
    const gutter = eras.rows * ERA_ROW;
    const barRoom = bars.rows * BAR_ROW;
    // The bars sit just before the line, and the date labels just after it.
    const lineAt = Math.round((breadth + gutter + barRoom - band) / 2);
    setBox(this.line, horizontal, 0, lineAt, this.length, LINE);

    this.renderEras(eras.items, breadth);
    this.renderStretches(axis, lineAt, band);
    this.renderTicks(axis, lineAt, band);
    this.renderSpans(bars.items, lineAt);
    this.renderCards(axis, lineAt - gutter - barRoom, lineAt, barRoom, band);
    this.renderDots(axis, lineAt);

    this.range.textContent = this.rangeInView();
    const view = viewport.view(camera);
    if (this.reported?.start !== view.start || this.reported.end !== view.end) {
      this.reported = view;
      if (!level.ordered) this.options.onViewChange?.({ ...view });
    }
  }

  /** Reuses elements between frames. Returns `count` elements of one kind. */
  private pool(kind: keyof Timeline['pools'], count: number): HTMLElement[] {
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
    if (level.ordered) return { items: [], rows: 0 };
    const all = eras.map((era) => ({ era, from: axis.at(era.start), to: axis.at(era.end, true) }));
    const rows = placeBars(all, MAX_ERA_ROWS, 0);
    return {
      items: all
        .map((item, i) => ({ ...item, row: rows[i]!, tint: i % 2 }))
        .filter(({ from, to }) => to > camera.left && from < camera.left + this.length),
      rows: Math.max(...rows, -1) + 1,
    };
  }

  private renderEras(items: ReturnType<Timeline['placeEras']>['items'], breadth: number) {
    const { horizontal } = this;
    const { left } = this.current.camera;
    const axis = this.current.viewport.axis(this.current.camera.scale);
    const nodes = this.pool('era', items.length);
    items.forEach(({ era, from, to, row, tint }, i) => {
      const node = nodes[i]!;
      // Browsers can't draw boxes millions of pixels long, so only the visible part is.
      const start = Math.max(from - left, -OFFSCREEN);
      const end = Math.min(to - left, this.length + OFFSCREEN);
      setBox(node, horizontal, start, 0, end - start, breadth);
      node.dataset['tint'] = String(tint);
      node.style.setProperty('--cg-era', era.definition.color ?? '');
      if (!era.definition.color) node.style.removeProperty('--cg-era');
      const soft = [axis.at(era.startLatest) - left, axis.at(era.endEarliest, true) - left];
      fade(node, horizontal, start, end, soft[0]!, soft[1]!);
      const label = node.firstElementChild as HTMLElement;
      const visible = Math.min(end, this.length) - Math.max(start, 0);
      // The name stays in view for as long as its era does.
      label.hidden = row < 0 || visible < 30;
      setText(label, era.title);
      const along = Math.max(-start, 0);
      setBox(label, horizontal, along, Math.max(row, 0) * ERA_ROW, visible, ERA_ROW);
    });
  }

  private renderStretches(axis: Axis, lineAt: number, band: number) {
    const { level, camera } = this.current;
    const { horizontal } = this;
    // When everything shares one date the order is all there is, and there is no gap to mark.
    const shown = level.ordered && !level.events[0]!.undated ? [] : level.stretches;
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
        : 'translate(14px, -50%)';
    });
  }

  private renderTicks(axis: Axis, lineAt: number, band: number) {
    const { level, camera } = this.current;
    const { horizontal } = this;
    const gap = TICK_GAP[horizontal ? 'horizontal' : 'vertical'];
    const { start, end } = this.datesInView();
    const ticks =
      level.ordered || start === end
        ? []
        : this.model.calendar.ticks(start, end, gap / camera.scale);
    const nodes = this.pool('tick', ticks.length);
    ticks.forEach((tick, i) => {
      const node = nodes[i]!;
      const label = node.firstElementChild as HTMLElement;
      node.classList.toggle('cg-major', tick.major);
      node.style.transform = translate(horizontal, axis.at(tick.time) - camera.left, lineAt);
      setText(label, tick.label);
      label.style.transform = horizontal
        ? `translate(-50%, ${(band - 16) / 2 + 2}px)`
        : 'translate(8px, -50%)';
    });
  }

  /** Finds rows for spans and imprecise dates, which are drawn as bars beside the line. */
  private placeSpans(axis: Axis) {
    const { level, camera } = this.current;
    if (level.ordered) return { items: [], rows: 0 };
    const all = level.bars.map((event) => ({
      event,
      from: axis.at(event.start),
      to: axis.at(event.end, true),
    }));
    const rows = placeBars(all, MAX_BAR_ROWS, 2);
    return {
      items: all
        .map((item, i) => ({ ...item, row: rows[i]! }))
        .filter(
          ({ from, to, row }) =>
            row >= 0 && to - from > DOT_GAP && to > camera.left && from < camera.left + this.length,
        ),
      rows: Math.max(...rows, -1) + 1,
    };
  }

  private renderSpans(items: ReturnType<Timeline['placeSpans']>['items'], lineAt: number) {
    const { horizontal } = this;
    const { camera, viewport, selected } = this.current;
    const axis = viewport.axis(camera.scale);
    const nodes = this.pool('bar', items.length);
    items.forEach(({ event, from, to, row }, i) => {
      const node = nodes[i]!;
      const start = Math.max(from - camera.left, -OFFSCREEN);
      const end = Math.min(to - camera.left, this.length + OFFSCREEN);
      setBox(node, horizontal, start, lineAt - (row + 1) * BAR_ROW, end - start, BAR_ROW - 3);
      node.dataset['event'] = event.id;
      node.classList.toggle('cg-selected', event.id === selected);
      const solidFrom = event.span ? axis.at(event.startLatest) : (from + to) / 2;
      const solidTo = event.span ? axis.at(event.endEarliest, true) : (from + to) / 2;
      fade(node, horizontal, start, end, solidFrom - camera.left, solidTo - camera.left);
    });
  }

  private renderDots(axis: Axis, lineAt: number) {
    const { level, camera } = this.current;
    const spots: number[] = [];
    const first = this.firstEventAfter(axis, camera.left - OFFSCREEN);
    let last = -Infinity;
    for (let i = first; i < level.events.length; i++) {
      const at = axis.eventAt(i) - camera.left;
      if (at > this.length + OFFSCREEN) break;
      if (at - last < DOT_GAP) continue;
      last = at;
      spots.push(at);
    }
    const nodes = this.pool('dot', spots.length);
    spots.forEach((at, i) => {
      nodes[i]!.style.transform = translate(this.horizontal, at, lineAt + LINE / 2);
    });
  }

  private firstEventAfter(axis: Axis, position: number): number {
    let low = 0;
    let high = this.current.level.events.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (axis.eventAt(middle) < position) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  private renderCards(axis: Axis, before: number, lineAt: number, barRoom: number, band: number) {
    const { level, camera, viewport } = this.current;
    const { horizontal } = this;
    const depth = horizontal ? CARD.height : CARD.width;
    const room = before - CARD.gap;
    const layers = Math.min(Math.max(Math.floor(room / (depth + CARD.gap)), 1), MAX_LAYERS);
    // A narrow vertical timeline has thinner cards rather than none.
    const cardDepth = Math.max(Math.min(depth, room / layers - CARD.gap), 40);
    const cardLength = this.cardLength - CARD.gap;

    // Panning keeps the zoom, so the cards only need placing again after a zoom.
    const key = [viewport, camera.scale, layers];
    if (key.some((part, i) => part !== this.placedKey[i])) {
      this.placedKey = key;
      const { events } = level;
      this.placed = placeCards(
        events.map((_, i) => axis.eventAt(i)),
        level.importance,
        this.cardLength,
        layers,
      );
    }

    const focused = this.list.contains(this.stage.ownerDocument.activeElement);
    const selected = this.placed[this.selectedIndex()];
    const from = camera.left - cardLength - OFFSCREEN;
    const to = camera.left + this.length + OFFSCREEN;
    const seen = new Set<string>();
    this.placed.forEach((placed, i) => {
      // The selected card keeps its element when it is off screen, so it doesn't lose focus.
      if ((placed.at < from || placed.at > to) && placed !== selected) return;
      const key = this.keyOf(placed);
      seen.add(key);
      const element = this.cardFor(key);
      const { button, stem, card, title, date } = element;
      const events = placed.members.map((index) => level.events[index]!);
      const merged = events.length > 1;
      if (element.shows !== placed) {
        element.shows = placed;
        button.dataset['event'] = events[0]!.id;
        button.classList.toggle('cg-merged', merged);
        setText(title, merged ? `${events.length} events` : events[0]!.title);
        setText(date, merged ? this.rangeOf(events) : events[0]!.dateLabel);
      }
      const label = `${title.textContent}, ${date.textContent}, ${i + 1} of ${this.placed.length}`;
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
      button.classList.toggle('cg-selected', placed === selected);

      // Not a transform: that would stop cards from covering the stems of other events.
      const at = placed.at - camera.left;
      const [left, top] = horizontal ? [at, lineAt] : [lineAt, at];
      button.style.left = `${left.toFixed(2)}px`;
      button.style.top = `${top.toFixed(2)}px`;
      const near = placed.layer * (cardDepth + CARD.gap);
      const across =
        placed.side === -1 ? -barRoom - CARD.gap - near - cardDepth : band - LINE / 2 + near;
      setBox(card, horizontal, -CARD_OFFSET, across, cardLength, cardDepth);
      const stemFrom = placed.side === -1 ? across + cardDepth : 0;
      setBox(stem, horizontal, 0, stemFrom, 1, placed.side === -1 ? -stemFrom : across);
    });
    for (const [key, { item }] of this.cards) {
      if (seen.has(key)) continue;
      item.remove();
      this.cards.delete(key);
    }
    // Zooming can merge the focused card into another, or split it.
    if (focused && !this.list.contains(this.stage.ownerDocument.activeElement)) {
      if (selected) this.focusSelected();
      else this.stage.focus({ preventScroll: true });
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
    const title = span('cg-title', card);
    const date = span('cg-date', card);
    this.list.append(item);
    const created: CardElement = { item, button, stem, card, title, date, shows: null };
    this.cards.set(key, created);
    return created;
  }
}

/** Adds a timeline to an element of the page. */
export function createTimeline(container: HTMLElement, options: TimelineOptions): Timeline {
  return new Timeline(container, options);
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

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

function translate(horizontal: boolean, along: number, across: number): string {
  const [x, y] = horizontal ? [along, across] : [across, along];
  return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
}

function setBox(
  node: HTMLElement,
  horizontal: boolean,
  along: number,
  across: number,
  length: number,
  depth: number,
) {
  const [left, top, width, height] = horizontal
    ? [along, across, length, depth]
    : [across, along, depth, length];
  Object.assign(node.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
  });
}

/** Fades the ends of a bar, between its edges and where it is certain. */
function fade(
  node: HTMLElement,
  horizontal: boolean,
  start: number,
  end: number,
  solidFrom: number,
  solidTo: number,
) {
  const soft = solidFrom > start + 0.5 || solidTo < end - 0.5;
  const mask = soft
    ? `linear-gradient(to ${horizontal ? 'right' : 'bottom'}, transparent, ` +
      `#000 ${(solidFrom - start).toFixed(1)}px, #000 ${(solidTo - start).toFixed(1)}px, transparent)`
    : '';
  if (node.style.maskImage !== mask) node.style.maskImage = mask;
}
