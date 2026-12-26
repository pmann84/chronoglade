import { Axis, type Level } from './axis.js';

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
}

const SHORTEST_VIEW = 10;

/** Works out where the camera can go for one level on one size of screen. */
export class Viewport {
  readonly fit: Camera;
  private readonly step: number;
  private readonly minScale: number;
  private readonly maxScale: number;
  private latest: Axis | null = null;

  constructor(
    readonly level: Level,
    readonly frame: Frame,
  ) {
    const { length, cardLength } = frame;
    const before = Math.max(16, length * 0.05);
    // Cards run on past their event, so the end needs more room than the start.
    const after = Math.max(before, Math.min(cardLength, length * 0.25));
    const room = Math.max(length - before - after, 1);
    const count = level.stretches.reduce((sum, stretch) => sum + stretch.count, 0);
    // Undated events never take more than half the screen unless there is nothing else.
    this.step = count
      ? Math.min(cardLength / 2, (level.ordered ? room : length / 2) / count)
      : cardLength / 2;

    if (level.ordered) {
      this.minScale = this.maxScale = 1;
    } else {
      const span = level.end - level.start;
      this.minScale = Math.max(room - count * this.step, 1) / span;
      this.maxScale = Math.max(length / Math.min(SHORTEST_VIEW, span), this.minScale);
    }
    const total = this.axis(this.minScale).length;
    this.fit = {
      scale: this.minScale,
      left: level.ordered ? (total - length) / 2 : -before,
    };
  }

  axis(scale: number): Axis {
    if (this.latest?.scale !== scale) this.latest = new Axis(this.level, scale, this.step);
    return this.latest;
  }

  clamp({ scale, left }: Camera): Camera {
    // A little further out than everything, so that the ends are easy to see.
    const next = Math.min(Math.max(scale, this.minScale * 0.7), this.maxScale);
    const { length } = this.frame;
    const spare = length * 0.4;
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
    const scale = this.frame.length / Math.max(end - start, 1);
    const near = this.clamp({ scale, left: 0 });
    const spare = (this.frame.length - (end - start) * near.scale) / 2;
    return this.clamp({ scale: near.scale, left: this.axis(near.scale).at(start) - spare });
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
