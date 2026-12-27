import type { Components } from './components.js';
import type { Part, TimelineDefinition, TimelineEvent } from './data.js';
import type { InputOptions } from './input.js';
import type { Theme } from './theme.js';
import type { View } from './viewport.js';

export type Direction = 'horizontal' | 'vertical';

/**
 * What happens to events that have no room for a card of their own. With
 * "groups" they share a merged card. With "events" the most important ones get
 * cards, and the rest are dots on the line until there is more room.
 */
export type Display = 'groups' | 'events';

export interface TimelineOptions {
  data: TimelineDefinition;
  /** How it looks. Without one, it has the default theme. */
  theme?: Theme;
  /** Your own cards, era bands and details, in place of the built-in ones. */
  components?: Components;
  /** Left to right ("horizontal", the default) or top to bottom ("vertical"). */
  direction?: Direction;
  /**
   * How to start, "groups" (the default) or "events". People can switch this
   * themselves, and `onStateChange` says when they do.
   */
  display?: Display;
  /**
   * Whether a search or a filter switches from groups to events, and back once
   * it is cleared. It does unless this is false.
   */
  eventsOnSearch?: boolean;
  /**
   * Shows the timeline as plain text, in a list that suits a screen reader.
   * People can switch this themselves, and `onStateChange` says when they do.
   */
  reading?: boolean;
  /** Called when someone opens an event, by click, tap or the Enter key. */
  onEventOpen?: (event: TimelineEvent) => void;
  /** Called when the visible stretch of time changes, at most once a frame. */
  onViewChange?: (view: View) => void;
  /** Called when the search, the filters, the tracks, the display or the open event change. */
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
  /** The switch between groups and events. */
  display?: boolean;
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
  display: Display;
  /** Whether the timeline is shown as a list. */
  reading: boolean;
  /** The id of the event that is open in the details panel. */
  open: string | null;
}
