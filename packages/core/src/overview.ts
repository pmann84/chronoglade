import type { TimelineEra } from './data.js';
import { add, addSvg } from './dom.js';
import { paint, type Look } from './theme.js';
import type { Camera, Viewport } from './viewport.js';

/** What the overview strip needs from the timeline it belongs to. */
export interface OverviewHost {
  isHorizontal(): boolean;
  viewport(): Viewport;
  camera(): Camera;
  stop(): void;
  moveTo(camera: Camera): void;
  animateTo(camera: Camera): void;
  zoomBy(factor: number): void;
}

export interface OverviewContent {
  look: Look;
  eras: readonly TimelineEra[];
  /** The ids of events to pick out, or null when nobody is searching. */
  matches: ReadonlySet<string> | null;
  /** Says which dates are on screen. */
  label: string;
}

const DEPTH = 36;
/** Room at each end, so that the handles are never cut off. */
/** How many bars' worth of dates each step of the filled shape covers. */
const SMOOTH = 6;
const PAD = 14;
const BIN = 2;
/** The smallest the window is drawn, so that it can always be grabbed. */
const MIN_WINDOW = 16;
const MIN_RANGE = 4;

/**
 * A small copy of the whole timeline, with a window over the part on screen.
 *
 * Dragging the window moves the timeline, and dragging its ends zooms.
 */
export class Overview {
  readonly element: HTMLElement;
  private readonly picture: SVGSVGElement;
  private readonly window: HTMLElement;
  private readonly handles: HTMLElement[];
  private drawn: unknown[] = [];
  private drag: {
    mode: 'start' | 'end' | 'move';
    id: number;
    /** Where it was pressed, and how far that is from what is being dragged. */
    pressed: number;
    offset: number;
    moved: boolean;
  } | null = null;

  constructor(
    parent: Element,
    private readonly host: OverviewHost,
  ) {
    this.element = add(parent, 'div', 'cg-overview');
    this.picture = addSvg(this.element, 'svg', { 'aria-hidden': 'true' });
    this.window = add(this.element, 'div', 'cg-window');
    this.window.tabIndex = 0;
    this.window.setAttribute('role', 'slider');
    this.window.setAttribute('aria-label', 'Part of the timeline on screen');
    this.window.setAttribute('aria-valuemin', '0');
    this.window.setAttribute('aria-valuemax', '100');
    this.handles = ['start', 'end'].map((end) => {
      const handle = add(this.element, 'div', 'cg-handle');
      handle.dataset['end'] = end;
      return handle;
    });
    this.element.addEventListener('pointerdown', this.onDown);
    this.element.addEventListener('pointermove', this.onMove);
    this.element.addEventListener('pointerup', this.onUp);
    this.element.addEventListener('pointercancel', this.onUp);
    this.window.addEventListener('keydown', this.onKey);
  }

  render(content: OverviewContent): void {
    const viewport = this.host.viewport();
    const horizontal = this.host.isHorizontal();
    const key = [viewport, horizontal, content.look, content.matches, ...content.eras];
    if (key.length !== this.drawn.length || key.some((part, i) => part !== this.drawn[i])) {
      this.drawn = key;
      this.draw(content, horizontal);
    }

    const { from, to } = this.windowPlace();
    const place = (node: HTMLElement, start: number, length?: number) => {
      node.style.left = horizontal ? `${start}px` : '0';
      node.style.top = horizontal ? '0' : `${start}px`;
      node.style.width = horizontal && length !== undefined ? `${length}px` : '';
      node.style.height = !horizontal && length !== undefined ? `${length}px` : '';
    };
    place(this.window, from, to - from);
    place(this.handles[0]!, from);
    place(this.handles[1]!, to);
    const { fitAxis } = viewport;
    const edges = viewport.edges(this.host.camera());
    const middle = (edges.from + edges.to) / 2 / fitAxis.length;
    this.window.setAttribute('aria-valuenow', `${Math.round(clamp(middle, 0, 1) * 100)}`);
    this.window.setAttribute('aria-valuetext', content.label);
    this.window.setAttribute('aria-orientation', horizontal ? 'horizontal' : 'vertical');
  }

  /** Pixels on the strip for each pixel of the timeline when everything fits. */
  private get ratio() {
    const { fitAxis, frame } = this.host.viewport();
    return Math.max(frame.length - PAD * 2, 1) / Math.max(fitAxis.length, 1);
  }

  /** Where the window is drawn, in pixels along the strip. */
  private windowPlace(): { from: number; to: number } {
    const viewport = this.host.viewport();
    const edges = viewport.edges(this.host.camera());
    const end = viewport.frame.length - PAD;
    let from = clamp(edges.from * this.ratio + PAD, PAD, end);
    let to = clamp(edges.to * this.ratio + PAD, PAD, end);
    if (to - from < MIN_WINDOW) {
      from = clamp((from + to - MIN_WINDOW) / 2, PAD, end - MIN_WINDOW);
      to = from + MIN_WINDOW;
    }
    return { from, to };
  }

  /** Draws the eras, and a bar for each group of events that shows how many there are. */
  private draw({ eras, matches, look }: OverviewContent, horizontal: boolean) {
    const { fitAxis, level, frame } = this.host.viewport();
    const { ratio } = this;
    const size = horizontal ? [frame.length, DEPTH] : [DEPTH, frame.length];
    this.picture.replaceChildren();
    this.picture.setAttribute('width', `${size[0]}`);
    this.picture.setAttribute('height', `${size[1]}`);

    const end = frame.length - PAD;
    if (!level.ordered) {
      eras.forEach((era, i) => {
        const from = clamp(fitAxis.at(era.start) * ratio + PAD, PAD, end);
        const to = clamp(fitAxis.at(era.end, true) * ratio + PAD, PAD, end);
        if (to <= from) return;
        const box = horizontal
          ? { x: from, y: 0, width: to - from, height: DEPTH }
          : { x: 0, y: from, width: DEPTH, height: to - from };
        const node = addSvg(this.picture, 'rect', { ...box, class: 'cg-overview-era' });
        node.dataset['tint'] = String(i % 2);
        paint(node, look.era(era, i), '--cg-era');
      });
    }

    const bins = new Map<number, { all: number; found: number }>();
    level.events.forEach((event, i) => {
      const at = Math.round((fitAxis.eventAt(i) * ratio) / BIN);
      const bin = bins.get(at) ?? { all: 0, found: 0 };
      bin.all++;
      if (matches?.has(event.id)) bin.found++;
      bins.set(at, bin);
    });
    const most = Math.max(1, ...[...bins.values()].map((bin) => bin.all));
    const across = (depth: number) => (DEPTH - 4 - depth).toFixed(1);
    const at = (along: number, depth: number) =>
      horizontal ? `${along} ${across(depth)}` : `${(4 + depth).toFixed(1)} ${along}`;
    /** One shape over every date, so that it is easy to see where there are more. */
    const area = () => {
      let path = `M${at(PAD, 0)}`;
      const last = Math.ceil((end - PAD) / BIN / SMOOTH);
      for (let step = 0; step <= last; step++) {
        let sum = 0;
        for (let i = 0; i < SMOOTH; i++) sum += bins.get(step * SMOOTH + i)?.all ?? 0;
        const height = 2 + (DEPTH - 14) * Math.sqrt(sum / most / SMOOTH);
        path += `L${at(Math.min(step * SMOOTH * BIN + PAD, end), Math.min(height, DEPTH - 10))}`;
      }
      return `${path}L${at(end, 0)}Z`;
    };
    const bars = (count: (bin: { all: number; found: number }) => number) => {
      let path = '';
      for (const [at, bin] of bins) {
        if (count(bin) === 0) continue;
        // Square roots, so that one event still shows next to hundreds.
        const height = (4 + (DEPTH - 14) * Math.sqrt(count(bin) / most)).toFixed(1);
        const along = at * BIN + PAD;
        path += horizontal ? `M${along} ${DEPTH - 4}v-${height}` : `M4 ${along}h${height}`;
      }
      return path;
    };
    const all = look.area
      ? addSvg(this.picture, 'path', { d: area(), class: 'cg-marks cg-area' })
      : addSvg(this.picture, 'path', { d: bars((bin) => bin.all), class: 'cg-marks' });
    if (matches) {
      all.classList.add('cg-faded');
      addSvg(this.picture, 'path', { d: bars((bin) => bin.found), class: 'cg-marks' });
    }
  }

  private positionOf(event: PointerEvent): number {
    const box = this.element.getBoundingClientRect();
    return this.host.isHorizontal() ? event.clientX - box.left : event.clientY - box.top;
  }

  private readonly onDown = (event: PointerEvent) => {
    if (this.drag || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    this.window.focus({ preventScroll: true });
    this.host.stop();
    const at = this.positionOf(event);
    const { from, to } = this.windowPlace();
    const end = (event.target as HTMLElement).dataset['end'];
    const drag = { id: event.pointerId, pressed: at, moved: false };
    if (end === 'start') this.drag = { ...drag, mode: 'start', offset: at - from };
    else if (end === 'end') this.drag = { ...drag, mode: 'end', offset: at - to };
    else {
      const viewport = this.host.viewport();
      let camera = this.host.camera();
      if (at < from || at > to) {
        camera = viewport.moveAlong(camera, (at - PAD) / this.ratio, true);
        this.host.animateTo(camera);
      }
      const start = viewport.edges(camera).from * this.ratio + PAD;
      this.drag = { ...drag, mode: 'move', offset: at - start };
    }
    this.element.setPointerCapture?.(event.pointerId);
    this.element.classList.add('cg-dragging');
  };

  private readonly onMove = (event: PointerEvent) => {
    if (this.drag?.id !== event.pointerId) return;
    const position = this.positionOf(event);
    if (!this.drag.moved && Math.abs(position - this.drag.pressed) < 3) return;
    this.drag.moved = true;
    this.host.stop();
    const viewport = this.host.viewport();
    const camera = this.host.camera();
    const { ratio } = this;
    const at = (position - this.drag.offset - PAD) / ratio;
    if (this.drag.mode === 'move') {
      this.host.moveTo(viewport.moveAlong(camera, at));
      return;
    }
    const edges = viewport.edges(camera);
    const least = MIN_RANGE / ratio;
    if (this.drag.mode === 'start') {
      this.host.moveTo(viewport.cover(camera, Math.min(at, edges.to - least), edges.to));
    } else {
      this.host.moveTo(viewport.cover(camera, edges.from, Math.max(at, edges.from + least)));
    }
  };

  private readonly onUp = (event: PointerEvent) => {
    if (event.pointerId !== this.drag?.id) return;
    this.drag = null;
    this.element.classList.remove('cg-dragging');
  };

  private readonly onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const viewport = this.host.viewport();
    const camera = this.host.camera();
    const step = viewport.frame.length / 5;
    const pan = (pixels: number) =>
      this.host.moveTo(viewport.clamp({ scale: camera.scale, left: camera.left + pixels }));
    this.host.stop();
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') pan(step);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') pan(-step);
    else if (event.key === 'PageDown') pan(step * 4);
    else if (event.key === 'PageUp') pan(-step * 4);
    else if (event.key === 'Home') pan(-Infinity);
    else if (event.key === 'End') pan(Infinity);
    else if (event.key === '+' || event.key === '=') this.host.zoomBy(1.6);
    else if (event.key === '-' || event.key === '_') this.host.zoomBy(1 / 1.6);
    else return;
    event.preventDefault();
  };
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}
