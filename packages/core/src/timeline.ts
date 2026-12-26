import { connectPointer } from './input.js';
import { placeCards, type Slot } from './layout.js';
import { parseTimeline } from './data.js';
import type { TimelineDefinition, TimelineEvent, TimelineModel } from './data.js';
import { addStyles } from './styles.js';
import { clampView, fitView, limitsFor, zoomView, type Limits, type View } from './viewport.js';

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

interface EventElement {
  item: HTMLLIElement;
  button: HTMLButtonElement;
  stem: HTMLSpanElement;
  card: HTMLSpanElement;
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

/** A timeline inside an element of the page. The element decides its size. */
export class Timeline {
  private model: TimelineModel;
  private options: TimelineOptions;
  private limits: Limits;
  private current: View;
  private selected: string | null = null;

  private readonly root: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly line: HTMLElement;
  private readonly tickLayer: HTMLElement;
  private readonly list: HTMLElement;
  private readonly range: HTMLElement;
  private readonly announcer: HTMLElement;
  private readonly elements = new Map<string, EventElement>();
  private readonly tickElements: HTMLElement[] = [];

  private size = { width: 0, height: 0 };
  private slots = new Map<string, Slot>();
  private slotsKey = '';
  private modelVersion = 0;
  private frame = 0;
  private animation = 0;
  private announceTimer: ReturnType<typeof setTimeout> | undefined;
  private reported: View | null = null;
  private readonly observer: ResizeObserver | null;
  private readonly disconnectPointer: () => void;

  constructor(container: HTMLElement, options: TimelineOptions) {
    // Check the data before touching the page, so that a mistake leaves it as it was.
    this.model = parseTimeline(options.data);
    this.options = { ...options };
    this.limits = this.modelLimits();
    this.current = this.startingView();

    const doc = container.ownerDocument;
    const element = (tag: string, className: string, parent: HTMLElement) => {
      const node = doc.createElement(tag);
      node.className = className;
      parent.append(node);
      return node;
    };
    this.root = element('div', 'chronoglade', container);
    this.stage = element('div', 'cg-stage', this.root);
    this.stage.tabIndex = 0;
    // Arrow keys must reach the timeline when a screen reader is on.
    this.stage.setAttribute('role', 'application');
    this.stage.setAttribute('aria-roledescription', 'timeline');
    this.line = element('div', 'cg-line', this.stage);
    this.tickLayer = element('div', 'cg-ticks', this.stage);
    this.tickLayer.setAttribute('aria-hidden', 'true');
    this.list = element('ul', 'cg-events', this.stage);
    const bar = element('div', 'cg-bar', this.root);
    this.range = element('div', 'cg-range', bar);
    const control = (label: string, text: string, action: () => void) => {
      const button = element('button', '', bar) as HTMLButtonElement;
      button.type = 'button';
      button.textContent = text;
      button.setAttribute('aria-label', label);
      button.addEventListener('click', () => {
        action();
        this.announceRange();
      });
    };
    control('Zoom in', '+', () => this.zoomBy(ZOOM_STEP));
    control('Zoom out', '−', () => this.zoomBy(1 / ZOOM_STEP));
    control('Show the whole timeline', 'Fit', () => this.fit());
    this.announcer = element('div', 'cg-hidden', this.root);
    this.announcer.setAttribute('role', 'status');
    addStyles(this.root);

    this.disconnectPointer = connectPointer(this.stage, {
      isHorizontal: () => this.horizontal,
      panBy: (pixels) => this.panBy(pixels),
      zoomAt: (factor, x, y) => {
        const box = this.stage.getBoundingClientRect();
        const at = this.horizontal ? x - box.left : y - box.top;
        this.setView(zoomView(this.current, factor, at / (this.length || 1), this.limits));
      },
      stop: () => this.stop(),
      release: (velocity) => this.glide(velocity),
    });
    this.stage.addEventListener('keydown', this.onKey);
    this.stage.addEventListener('click', this.onClick);

    this.measure();
    this.observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            this.measure();
            this.render();
          });
    this.observer?.observe(this.stage);
    this.describe();
    this.render();
  }

  /** The stretch of time on screen, in seconds on the timeline's number line. */
  get view(): View {
    return { ...this.current };
  }

  /** The checked data, with every event's place worked out. */
  get data(): TimelineModel {
    return this.model;
  }

  /** Changes any of the options. New data keeps the current view when it still makes sense. */
  update(changes: Partial<TimelineOptions>): void {
    const next = { ...this.options, ...changes };
    if (next.data !== this.options.data) {
      this.model = parseTimeline(next.data);
      this.modelVersion++;
      this.stop();
      this.limits = this.modelLimits();
      const overlaps = this.current.start < this.model.end && this.current.end > this.model.start;
      this.current = overlaps ? clampView(this.current, this.limits) : this.startingView();
      if (!this.model.events.some((event) => event.id === this.selected)) this.selected = null;
      const focused = this.list.contains(this.stage.ownerDocument.activeElement);
      for (const { item } of this.elements.values()) item.remove();
      this.elements.clear();
      this.options = next;
      this.describe();
      this.render();
      if (focused) this.focusSelected();
      return;
    }
    this.options = next;
    this.render();
  }

  /**
   * Zooms in (above 1) or out (below 1), around the selected event if it is on
   * screen and around the middle of the view if not.
   */
  zoomBy(factor: number): void {
    const { start, end } = this.current;
    const selected = this.model.events.find((e) => e.id === this.selected);
    const at = selected ? (selected.start - start) / (end - start) : 0.5;
    this.animateTo(zoomView(this.current, factor, at >= 0 && at <= 1 ? at : 0.5, this.limits));
  }

  /** Shows everything. */
  fit(): void {
    this.animateTo(clampView(fitView(this.model.start, this.model.end), this.limits));
  }

  /** Shows the time between two dates, written as they are in the data. */
  showRange(start: string, end: string): void {
    const from = this.model.calendar.parse(start).start;
    const to = this.model.calendar.parse(end).end;
    if (to <= from) throw new RangeError(`"${end}" is before "${start}".`);
    this.animateTo(clampView({ start: from, end: to }, this.limits));
  }

  /** Highlights an event and brings it into view. Pass null to clear it. */
  select(id: string | null): void {
    const event = this.model.events.find((e) => e.id === id);
    if (id !== null && !event) throw new RangeError(`There is no dated event "${id}".`);
    this.selected = id;
    if (event) this.reveal(event);
    this.render();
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

  private get horizontal() {
    return this.options.direction !== 'vertical';
  }

  /** The size of the stage in the direction that time runs. */
  private get length() {
    return this.horizontal ? this.size.width : this.size.height;
  }

  private modelLimits(): Limits {
    return limitsFor(this.model.start, this.model.end);
  }

  private startingView(): View {
    return clampView(this.model.view ?? fitView(this.model.start, this.model.end), this.limits);
  }

  private measure() {
    this.size = { width: this.stage.clientWidth, height: this.stage.clientHeight };
  }

  private describe() {
    const count = this.model.events.length;
    this.stage.setAttribute(
      'aria-label',
      `${this.model.title}, ${count} ${count === 1 ? 'event' : 'events'}. ` +
        'Use the arrow keys to move between events, and plus and minus to zoom.',
    );
  }

  private panBy(pixels: number) {
    const shift = (-pixels * (this.current.end - this.current.start)) / (this.length || 1);
    const { start, end } = this.current;
    this.setView(clampView({ start: start + shift, end: end + shift }, this.limits));
  }

  private setView(view: View) {
    this.current = view;
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  private stop() {
    cancelAnimationFrame(this.animation);
    this.animation = 0;
  }

  private get reducedMotion() {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  private animateTo(target: View) {
    this.stop();
    if (this.reducedMotion || this.length === 0) {
      this.setView(target);
      return;
    }
    const from = this.current;
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(Math.max((now - began) / 220, 0), 1);
      const eased = 1 - (1 - t) ** 3;
      this.setView({
        start: from.start + (target.start - from.start) * eased,
        end: from.end + (target.end - from.end) * eased,
      });
      this.animation = t < 1 ? requestAnimationFrame(step) : 0;
    };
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

  private reveal(event: TimelineEvent) {
    const span = this.current.end - this.current.start;
    const at = (event.start - this.current.start) / span;
    if (at >= 0.1 && at <= 0.75) return;
    const start = event.start - span / 2;
    this.animateTo(clampView({ start, end: start + span }, this.limits));
  }

  private readonly onClick = (event: MouseEvent) => {
    const button = (event.target as Element).closest<HTMLElement>('.cg-event');
    const id = button?.dataset['id'];
    if (id === undefined) return;
    this.open(id);
  };

  private open(id: string) {
    this.select(id);
    this.focusSelected();
    const event = this.model.events.find((e) => e.id === id);
    if (event) this.options.onEventOpen?.(event);
  }

  private readonly onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { events } = this.model;
    const go = (index: number) => {
      const next = events[Math.min(Math.max(index, 0), events.length - 1)];
      if (!next) return;
      this.select(next.id);
      this.focusSelected();
    };
    const index = events.findIndex((e) => e.id === this.selected);
    // With nothing selected, start from what is on screen.
    const firstVisible = events.findIndex((e) => e.start >= this.current.start);
    const zoom = (factor: number) => {
      this.zoomBy(factor);
      this.announceRange();
    };
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        go(index >= 0 ? index + 1 : firstVisible >= 0 ? firstVisible : events.length - 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        go(index >= 0 ? index - 1 : (firstVisible >= 0 ? firstVisible : events.length) - 1);
        break;
      case 'Home':
        go(0);
        break;
      case 'End':
        go(events.length - 1);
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
        if (this.selected === null) return;
        this.select(null);
        this.stage.focus({ preventScroll: true });
        break;
      case 'Enter':
      case ' ':
        if (this.selected === null) return;
        this.open(this.selected);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  private focusSelected() {
    if (this.selected === null) return;
    this.elements.get(this.selected)?.button.focus({ preventScroll: true });
  }

  /** Reads out the new range once zooming has settled. */
  private announceRange() {
    clearTimeout(this.announceTimer);
    this.announceTimer = setTimeout(() => {
      const { start, end } = this.current;
      this.announcer.textContent = `Showing ${this.model.calendar.formatRange(start, end)}`;
    }, 500);
  }

  private render() {
    if (this.length === 0) return;
    const { calendar } = this.model;
    const { start, end } = this.current;
    const scale = this.length / (end - start);
    const direction = this.horizontal ? 'horizontal' : 'vertical';
    this.root.dataset['direction'] = direction;

    const breadth = this.horizontal ? this.size.height : this.size.width;
    const band = BAND[direction];
    // The line sits at the near edge of the band, and the date labels fill the rest.
    const lineAt = Math.round((breadth - band) / 2);
    setBox(this.line, this.horizontal, 0, lineAt, this.length, LINE);

    this.renderTicks(calendar.ticks(start, end, TICK_GAP[direction] / scale), scale, lineAt, band);
    this.renderEvents(scale, lineAt, band);

    this.range.textContent = calendar.formatRange(start, end);
    if (this.reported?.start !== start || this.reported.end !== end) {
      this.reported = { start, end };
      this.options.onViewChange?.({ start, end });
    }
  }

  private renderTicks(
    ticks: ReturnType<TimelineModel['calendar']['ticks']>,
    scale: number,
    lineAt: number,
    band: number,
  ) {
    ticks.forEach((tick, i) => {
      let node = this.tickElements[i];
      if (!node) {
        node = this.stage.ownerDocument.createElement('div');
        node.append(this.stage.ownerDocument.createElement('span'));
        this.tickElements[i] = node;
        this.tickLayer.append(node);
      }
      const label = node.firstElementChild as HTMLElement;
      const at = (tick.time - this.current.start) * scale;
      node.className = tick.major ? 'cg-tick cg-major' : 'cg-tick';
      node.style.transform = translate(this.horizontal, at, lineAt);
      if (label.textContent !== tick.label) label.textContent = tick.label;
      label.style.transform = this.horizontal
        ? `translate(-50%, ${(band - 16) / 2 + 2}px)`
        : `translate(8px, -50%)`;
    });
    for (const extra of this.tickElements.splice(ticks.length)) extra.remove();
  }

  private renderEvents(scale: number, lineAt: number, band: number) {
    const { events } = this.model;
    const { horizontal } = this;
    const room = lineAt - CARD.gap;
    const depth = horizontal ? CARD.height : CARD.width;
    const fits = Math.floor(room / (depth + CARD.gap));
    const layers = Math.min(Math.max(fits, 1), MAX_LAYERS);
    // A narrow vertical timeline has thinner cards rather than none.
    const cardDepth = Math.max(Math.min(depth, room / layers - CARD.gap), 40);
    const cardWidth = horizontal ? CARD.width : cardDepth;
    const cardHeight = horizontal ? cardDepth : CARD.height;
    const cardLength = horizontal ? cardWidth : cardHeight;

    // Panning keeps the scale, so the layers only need working out again after a zoom.
    const key = [scale.toPrecision(8), layers, cardLength, this.selected, this.modelVersion].join();
    if (key !== this.slotsKey) {
      this.slotsKey = key;
      const items = events.map((e) => ({ id: e.id, at: (e.start - this.model.start) * scale }));
      this.slots = placeCards(items, cardLength + CARD.gap, layers, this.selected);
    }

    const seen = new Set<string>();
    let lastDot = -Infinity;
    const first = firstAtOrAfter(events, this.current.start - (cardLength + OFFSCREEN) / scale);
    const last = this.current.end + OFFSCREEN / scale;
    const visible: TimelineEvent[] = [];
    for (let i = first; i < events.length && events[i]!.start <= last; i++) {
      visible.push(events[i]!);
    }
    // The selected event keeps its element when it is off screen, so it doesn't lose focus.
    const selected = events.find((e) => e.id === this.selected);
    if (selected && !visible.includes(selected)) visible.push(selected);

    for (const event of visible) {
      const at = (event.start - this.current.start) * scale;
      const slot = this.slots.get(event.id);
      if (!slot) {
        // Thousands of dots in the same place look the same as one.
        if (Math.abs(at - lastDot) < 3) continue;
        lastDot = at;
      }
      seen.add(event.id);
      const { button, stem, card } = this.elementFor(event);
      button.setAttribute('aria-pressed', String(event.id === this.selected));
      // Not a transform: that would stop cards from covering the stems of other events.
      const [left, top] = horizontal ? [at, lineAt + LINE / 2] : [lineAt + LINE / 2, at];
      button.style.left = `${left.toFixed(2)}px`;
      button.style.top = `${top.toFixed(2)}px`;
      stem.hidden = card.hidden = !slot;
      if (!slot) continue;
      const near = slot.layer * (cardDepth + CARD.gap) + CARD.gap;
      const across = slot.side === -1 ? -near - cardDepth : band - LINE / 2 + near - CARD.gap;
      setBox(card, horizontal, -CARD_OFFSET, across, cardLength, cardDepth);
      const stemLength = slot.side === -1 ? near : across;
      setBox(stem, horizontal, 0, slot.side === -1 ? -near : 0, 1, stemLength);
    }
    for (const [id, { item }] of this.elements) {
      if (seen.has(id)) continue;
      item.remove();
      this.elements.delete(id);
    }
  }

  private elementFor(event: TimelineEvent): EventElement {
    const existing = this.elements.get(event.id);
    if (existing) return existing;
    const doc = this.stage.ownerDocument;
    const span = (className: string, parent: HTMLElement, text = '') => {
      const node = doc.createElement('span');
      node.className = className;
      node.textContent = text;
      parent.append(node);
      return node;
    };
    const item = doc.createElement('li');
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'cg-event';
    button.tabIndex = -1;
    button.dataset['id'] = event.id;
    const place = this.model.events.indexOf(event) + 1;
    button.setAttribute(
      'aria-label',
      `${event.title}, ${event.dateLabel}, ${place} of ${this.model.events.length}`,
    );
    item.append(button);
    const stem = span('cg-stem', button);
    span('cg-dot', button);
    const card = span('cg-card', button);
    span('cg-title', card, event.title);
    span('cg-date', card, event.dateLabel);
    this.list.append(item);
    const created = { item, button, stem, card };
    this.elements.set(event.id, created);
    return created;
  }
}

/** Adds a timeline to an element of the page. */
export function createTimeline(container: HTMLElement, options: TimelineOptions): Timeline {
  return new Timeline(container, options);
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

function firstAtOrAfter(events: readonly TimelineEvent[], time: number): number {
  let low = 0;
  let high = events.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (events[middle]!.start < time) low = middle + 1;
    else high = middle;
  }
  return low;
}
