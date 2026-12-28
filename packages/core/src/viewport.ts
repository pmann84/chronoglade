import { Axis, scaleToFit, type Level } from './axis.js';

/** The stretch of time on screen, in seconds. */
export interface View {
  start: number;
  end: number;
}

/** What is on screen: how far in it is zoomed, and the distance along the line where it starts. */
export interface Camera {
  scale: number;
  left: number;
}

/** The sizes that decide how a level fits the screen. */
export interface Frame {
  /** The length of the screen in the direction that time runs. */
  length: number;
  /** The room a card needs along the line. */
  cardLength: number;
  /** True when cards can't sit side by side, so that undated events need more room. */
  single?: boolean;
}

const SHORTEST_VIEW = 10;
/** The least room for an era, as a share of a card's, where cards can go beside each other. */
const LEAST_ERA = 0.4;
/** The share of the screen that goes to making eras longer, at most. */
const MOST_LONGER = { single: 0.98, beside: 0.5 };

/** Works out where the camera can go for one level on one size of screen. */
export class Viewport {
  readonly fit: Camera;
  /** The axis when everything fits and is to scale. The overview strip is a smaller copy of it. */
  readonly fitAxis: Axis;
  /** The room before the first event and after the last one, when they fill the screen. */
  readonly before: number;
  private readonly after: number;
  private readonly step: number;
  /** The least room for an era. */
  private readonly least: number;
  private readonly minScale: number;
  private readonly maxScale: number;
  private latest: Axis | null = null;

  constructor(
    readonly level: Level,
    readonly frame: Frame,
  ) {
    const { length, cardLength, single = false } = frame;
    const before = single ? 16 : Math.max(16, length * 0.05);
    // Cards run on past their event, so the end needs more room than the start.
    const after = Math.max(before, Math.min(cardLength, length * 0.25));
    this.before = before;
    this.after = after;
    const room = Math.max(length - before - after, 1);
    const count = level.stretches.reduce((sum, stretch) => sum + stretch.count, 0);
    // Undated events never take more than half the screen unless there is nothing else.
    // Among dated events they can merge, because opening the merged card spreads them out.
    const most = single && level.ordered ? cardLength : cardLength / 2;
    this.step = count ? Math.min(most, (level.ordered ? room : length / 2) / count) : most;

    let toScale = 1;
    if (level.ordered) {
      this.minScale = this.maxScale = 1;
      this.least = 0;
    } else {
      const span = level.end - level.start;
      const dated = Math.max(room - count * this.step, 1);
      const share = dated * MOST_LONGER[single ? 'single' : 'beside'];
      const wanted = single ? cardLength : cardLength * LEAST_ERA;
      this.least = Math.min(wanted, share / Math.max(level.chapters.length, 1));
      toScale = scaleToFit(level, dated);
      this.minScale = this.largest(toScale, room);
      this.maxScale = Math.max(length / Math.min(SHORTEST_VIEW, span), this.minScale);
    }
    this.fitAxis = new Axis(level, toScale, this.step);
    const total = this.fitAxis.length;
    this.fit = {
      scale: this.minScale,
      left: level.ordered ? (total - length) / 2 : -before,
    };
  }

  /** The furthest in that everything still fits, which is further out than to scale when eras are longer. */
  private largest(toScale: number, room: number): number {
    const lengthAt = (scale: number) => new Axis(this.level, scale, this.step, this.least).length;
    if (lengthAt(toScale) <= room + 0.5) return toScale;
    let [low, high] = [toScale / 1000, toScale];
    for (let i = 0; i < 40; i++) {
      const middle = Math.sqrt(low * high);
      if (lengthAt(middle) <= room) low = middle;
      else high = middle;
    }
    return low;
  }

  axis(scale: number): Axis {
    if (this.latest?.scale !== scale)
      this.latest = new Axis(this.level, scale, this.step, this.least);
    return this.latest;
  }

  clamp({ scale, left }: Camera): Camera {
    // Further out than everything, so that the ends can be seen beside an open details panel.
    const next = Math.min(Math.max(scale, this.minScale * 0.7), this.maxScale);
    const { length } = this.frame;
    const spare = length * 0.6;
    const last = this.axis(next).length - length + spare;
    if (last < -spare) return { scale: next, left: (last - spare) / 2 };
    return { scale: next, left: Math.min(Math.max(left, -spare), last) };
  }

  /** Zooms by `factor` (above 1 zooms in), keeping what is at `anchor` pixels still. */
  zoom(camera: Camera, factor: number, anchor: number): Camera {
    const point = this.axis(camera.scale).pointAt(camera.left + anchor);
    const scale = Math.min(Math.max(camera.scale * factor, this.minScale * 0.7), this.maxScale);
    if (scale === camera.scale) return camera;
    return this.clamp({ scale, left: this.axis(scale).positionOf(point) - anchor });
  }

  /** The camera that shows the time between two moments. */
  show({ start, end }: View): Camera {
    const dated = { ...this.level, stretches: [] };
    const lengthAt = (scale: number) => {
      const axis = new Axis(dated, scale, this.step, this.least);
      return axis.at(end) - axis.at(start);
    };
    const near = this.clamp({ scale: this.solve(lengthAt), left: 0 });
    const spare = (this.frame.length - lengthAt(near.scale)) / 2;
    return this.clamp({ scale: near.scale, left: this.axis(near.scale).at(start) - spare });
  }

  /**
   * The camera that fills the screen with the events from `first` to `last`, by index.
   * Returns null if they stay too close together to tell apart, however far in it goes.
   */
  spread(first: number, last: number): Camera | null {
    const lengthAt = (scale: number) => {
      const axis = new Axis(this.level, scale, this.step, this.least);
      return axis.eventAt(last) - axis.eventAt(first);
    };
    const { length, cardLength } = this.frame;
    const scale = this.solve(lengthAt, Math.max(length - this.before - this.after, 1));
    if (lengthAt(scale) <= cardLength) return null;
    return this.clamp({ scale, left: this.axis(scale).eventAt(first) - this.before });
  }

  /** Where the edges of the screen fall, as distances along {@link fitAxis}. */
  edges(camera: Camera): { from: number; to: number } {
    const axis = this.axis(camera.scale);
    const place = (position: number) => this.fitAxis.positionOf(axis.pointAt(position));
    return { from: place(camera.left), to: place(camera.left + this.frame.length) };
  }

  /** The camera with its start, or its middle, at a distance along {@link fitAxis}. */
  moveAlong(camera: Camera, distance: number, middle = false): Camera {
    const left = this.axis(camera.scale).positionOf(this.fitAxis.pointAt(distance));
    const offset = middle ? this.frame.length / 2 : 0;
    return this.clamp({ scale: camera.scale, left: left - offset });
  }

  /** The camera with its edges at two distances along {@link fitAxis}. */
  cover(camera: Camera, from: number, to: number): Camera {
    const start = this.fitAxis.pointAt(from);
    const end = this.fitAxis.pointAt(to);
    const lengthAt = (scale: number) => {
      const axis = new Axis(this.level, scale, this.step, this.least);
      return axis.positionOf(end) - axis.positionOf(start);
    };
    // Undated stretches don't grow, so zooming can't make one fill the screen.
    if (lengthAt(this.maxScale) < this.frame.length) return this.moveAlong(camera, from);
    const scale = this.solve(lengthAt);
    return this.clamp({ scale, left: this.axis(scale).positionOf(start) });
  }

  /** Finds the zoom that gives something a length, by default the screen's, from its length at each zoom. */
  private solve(lengthAt: (scale: number) => number, length = this.frame.length): number {
    let low = this.minScale * 0.7;
    let high = this.maxScale;
    // Halves the gap between two zooms until they meet. It is in steps because the
    // stretches keep their size while everything around them grows.
    for (let i = 0; i < 50; i++) {
      const middle = Math.sqrt(low * high);
      if (lengthAt(middle) < length) low = middle;
      else high = middle;
    }
    return high;
  }

  /** The camera with the same zoom as before, and a time in the middle. */
  centreOn(scale: number, time: number): Camera {
    const near = this.clamp({ scale, left: 0 });
    return this.clamp({
      scale: near.scale,
      left: this.axis(near.scale).at(time) - this.frame.length / 2,
    });
  }

  view(camera: Camera): View {
    const axis = this.axis(camera.scale);
    return {
      start: axis.timeAt(camera.left),
      end: axis.timeAt(camera.left + this.frame.length),
    };
  }

  /** Part of the way from one camera to another, where `t` goes from 0 to 1. */
  between(from: Camera, to: Camera, t: number): Camera {
    if (t >= 1) return to;
    const scale = 1 / ((1 - t) / from.scale + t / to.scale);
    const start = this.axis(from.scale).pointAt(from.left);
    const end = this.axis(to.scale).pointAt(to.left);
    const axis = this.axis(scale);
    return { scale, left: axis.positionOf(start) * (1 - t) + axis.positionOf(end) * t };
  }

  /** The camera that shows the same thing as `camera` did in an earlier viewport of this level. */
  carryOver(old: Viewport, camera: Camera): Camera {
    const middle = old.axis(camera.scale).pointAt(camera.left + old.frame.length / 2);
    const scale = (camera.scale * this.frame.length) / old.frame.length;
    const near = this.clamp({ scale, left: 0 });
    const left = this.axis(near.scale).positionOf(middle) - this.frame.length / 2;
    return this.clamp({ scale: near.scale, left });
  }
}
