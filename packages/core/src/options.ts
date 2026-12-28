import type { Components } from './components.js';
import type { Part, TimelineDefinition, TimelineEvent } from './data.js';
import type { InputOptions } from './input.js';
import type { DetailsPlace } from './shape.js';
import type { Theme } from './theme.js';
import type { View } from './viewport.js';

export type Direction = 'horizontal' | 'vertical';

/**
 * What happens to events that have no room for a card of their own. With
 * "groups" they share a merged card. With "events" the most important ones get
 * cards, and the rest are dots on the line until there is more room.
 */
export type Display = 'groups' | 'events';

/** How the parts of the timeline are arranged. */
export interface Layout {
  /** Left to right ("horizontal", the default) or top to bottom ("vertical"). */
  direction?: Direction;
  /**
   * Where the details of an event go: in a "panel" that slides over the timeline (the default), in
   * a "pane" that always stays beside it, or in a "dialog" in front of it. Where there isn't room
   * for a pane, they go in a panel.
   */
  details?: DetailsPlace;
  /** The width of a pane or a dialog, or of a panel at the side, from 240 to 900 pixels. */
  detailsWidth?: number;
  /**
   * Whether the cards of a timeline that goes from top to bottom are on "both-sides" of the line
   * where there is room (the default), or in one wide column on "one-side" of it.
   */
  cards?: 'both-sides' | 'one-side';
  /**
   * The id of a tag group to split into tracks, or null for one timeline. Without this, the data
   * says how to start. Once someone picks for themselves, that stays.
   */
  splitBy?: string | null;
  /**
   * Where the names of tracks go when they run from left to right: "above" their cards (the
   * default), or in a column "beside" them.
   */
  trackNames?: 'above' | 'beside';
  /**
   * How to start, "groups" (the default) or "events". People can switch this themselves, and
   * `onStateChange` says when they do. Once they have, a new layout doesn't change it back.
   */
  display?: Display;
}

export interface LayoutChoice extends Layout {
  /** What the timeline's own size must be, in pixels. Without this, the layout always fits. */
  when?: {
    minWidth?: number;
    maxWidth?: number;
    minHeight?: number;
    maxHeight?: number;
    /** Higher than it is wide, or not. */
    shape?: 'tall' | 'wide';
  };
}

export interface TimelineOptions extends Layout {
  data: TimelineDefinition;
  /** How it looks. Without one, it has the default theme. */
  theme?: Theme;
  /** Your own cards, era bands and details, in place of the built-in ones. */
  components?: Components;
  /**
   * Layouts for different sizes. The first one that fits is used, and what it leaves out comes from
   * the options above. When the size changes, the place on the timeline and the open event stay.
   */
  layouts?: readonly LayoutChoice[];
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
  /**
   * The id of a tag group to have a row of buttons for, over the timeline. Each one shows only the
   * events with that tag.
   */
  quickFilter?: string;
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
  /** The switch between periods and events. It is only there when the timeline has periods. */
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
