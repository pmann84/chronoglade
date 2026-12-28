import type { Axis, Level } from './axis.js';
import type { Components } from './components.js';
import type { Display } from './options.js';
import type { Part, TimelineEvent, TimelineModel } from './data.js';
import type { Track } from './tags.js';
import type { Look } from './theme.js';
import type { Camera, View, Viewport } from './viewport.js';

/** A merged card that was opened by zooming in on its events. */
export interface Visit {
  title: string;
  /** The dates of the era it stands for, if it is one. */
  dates?: string | undefined;
  ids: ReadonlySet<string>;
  /** Its first and last events, by index. */
  first: number;
  last: number;
  /** Where the view was when it was opened, and what was selected. */
  before: Pick<OpenLevel, 'camera' | 'fitted' | 'selected' | 'selectedTrack'>;
}

/** A level that is open, and how it was left when a deeper one was opened. */
export interface OpenLevel {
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
  /** The merged cards that were opened here, one inside the other. */
  visits: Visit[];
}

/** Everything that one drawing of the timeline depends on. */
export interface Scene {
  model: TimelineModel;
  look: Look;
  components: Components;
  open: OpenLevel;
  /** The open level's axis, at the zoom of its camera. */
  axis: Axis;
  /** The stretch of time that is on screen and has dates. */
  dates: View;
  horizontal: boolean;
  display: Display;
  /** The size of the stage along the direction of time, and across it. */
  length: number;
  breadth: number;
  /** Whether there is a track for each tag in a group. */
  split: boolean;
  /** Whether the names of the tracks have a column of their own. */
  namesBeside: boolean;
  /** Whether the cards share one wide column, because two would be too thin. */
  oneColumn: boolean;
  off: ReadonlySet<Part>;
  /** The ids of every event that matches the search, or null without one. */
  matches: ReadonlySet<string> | null;
}

/** How far past the edges of the screen things are still drawn. */
export const OFFSCREEN = 40;
/** The thickness of the line. */
export const LINE = 2;

/** Finds the first of some events, given by index, that is at or after a position. */
export function firstEventAfter(axis: Axis, position: number, members: readonly number[]): number {
  let low = 0;
  let high = members.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (axis.eventAt(members[middle]!) < position) low = middle + 1;
    else high = middle;
  }
  return low;
}
