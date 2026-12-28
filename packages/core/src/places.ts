import type { TimelineEra, TimelineEvent } from './data.js';
import { placeBars } from './layout.js';
import { LINE, type Scene } from './scene.js';
import type { Track } from './tags.js';
import type { Look } from './theme.js';

/** Where one track goes, across the direction of time. */
export interface TrackPlace {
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

export interface BarPlace {
  event: TimelineEvent;
  from: number;
  to: number;
  row: number;
}

export interface EraPlace {
  era: TimelineEra;
  from: number;
  to: number;
  /** The row for its name, or -1 without room for it. */
  row: number;
  tint: number;
  color: string | null;
}

export interface Places {
  tracks: TrackPlace[];
  /** Where the line with the dates goes. */
  lineAt: number;
  /** How far the date labels are before the line, or 0 if they are after it. */
  datesBefore: number;
  /** Where the tracks start. */
  start: number;
  /** How far the tracks are scrolled, and how far they can be. */
  across: number;
  acrossLimit: number;
}

/** Room around the line for the date labels. */
const BAND = { horizontal: 30, vertical: 70 };
/** Room for the date labels before the line, when all the cards are after it. */
const DATES_BEFORE = 66;
const MAX_LAYERS = 6;
export const ERA_ROW = 22;
const MAX_ERA_ROWS = 3;
export const BAR_ROW = 9;
const MAX_BAR_ROWS = 3;
/** Things closer together than this look the same as one. */
export const DOT_GAP = 3;
const TRACK_LABEL = 24;
/** The same when its name is beside it. */
const TRACK_TOP = 12;
/** The least room for cards in a track. Beyond that, the tracks scroll. */
const TRACK_CARD_WIDTH = 156;
/** Cards are never lower than this, or thinner when time runs down the page. */
const LEAST_DEPTH = 40;
/** With cards on one side of a thin vertical timeline, they fill the room up to this width. */
const MOST_FILL = 560;

/** The room around the line for the date labels. */
export function bandOf(horizontal: boolean): number {
  return horizontal ? BAND.horizontal : BAND.vertical;
}

/** True when a vertical timeline is too thin for cards on both sides of the line. */
export function needsOneColumn(width: number, { card }: Look): boolean {
  const side = (width - ERA_ROW - BAND.vertical) / 2;
  return width > 0 && side < card.width + card.gap;
}

/** True when a horizontal timeline is too low for cards on both sides of the line. */
export function needsOneSide(height: number, { card }: Look): boolean {
  const side = (height - BAND.horizontal) / 2 - ERA_ROW;
  return height > 0 && side < LEAST_DEPTH + card.gap * 2;
}

/**
 * Works out where the line and each track go. The eras' names take up the room before
 * `gutter`, and `across` is how far the tracks are scrolled.
 */
export function placeTracks(scene: Scene, gutter: number, across: number): Places {
  const { horizontal, breadth, look, oneColumn } = scene;
  const { tracks } = scene.open;
  const band = bandOf(horizontal);
  const depth = horizontal ? look.card.height : look.card.width;
  const layersIn = (room: number) =>
    Math.min(Math.max(Math.floor(room / (depth + look.card.gap)), 1), MAX_LAYERS);
  // A narrow vertical timeline has thinner cards rather than none.
  const depthIn = (room: number, layers: number, widest = depth) =>
    Math.max(Math.min(widest, room / layers - look.card.gap), LEAST_DEPTH);

  if (!scene.split) {
    const track = tracks[0]!;
    const { bars, room: barRoom } = placeSpans(scene, track);
    // The bars sit just before the line, and the date labels just after it.
    let lineAt = Math.round((breadth + gutter + barRoom - band) / 2);
    let room = lineAt - gutter - barRoom - look.card.gap;
    let layers = layersIn(room);
    let sides: 1 | 2 = 2;
    let widest = depth;
    let gap = band - LINE / 2;
    let datesBefore = 0;
    // With no room for cards on both sides, they all go after the line.
    if (horizontal && room < LEAST_DEPTH + look.card.gap) {
      sides = 1;
      lineAt = gutter + barRoom + 8;
      room = breadth - lineAt - band;
      const fits = Math.floor(room / (LEAST_DEPTH + look.card.gap));
      layers = Math.max(Math.min(fits, 2), layersIn(room));
    }
    // Two thin columns of cards have no room for their text, so there is one wide column instead.
    if (oneColumn) {
      sides = 1;
      layers = 1;
      gap = 16;
      datesBefore = barRoom + 8;
      lineAt = gutter + DATES_BEFORE + barRoom;
      // The card keeps its distance from the far edge too.
      room = breadth - lineAt - gap;
      widest = Math.max(depth, MOST_FILL);
    }
    const cardDepth = depthIn(room, layers, widest);
    const place = { track, from: 0, size: breadth, lineAt, sides, layers, cardDepth, gap };
    return {
      tracks: [{ ...place, bars, barRoom }],
      lineAt,
      datesBefore,
      start: 0,
      across: 0,
      acrossLimit: 0,
    };
  }

  // The dates stay in place along one edge, and the tracks share the rest.
  const lineAt = gutter + 10;
  const start = lineAt + band;
  const room = Math.max(breadth - start, 0);
  const before = horizontal ? (scene.namesBeside ? TRACK_TOP : TRACK_LABEL) : 6;
  const spans = tracks.map((track) => placeSpans(scene, track));
  const least =
    (horizontal ? depth : Math.min(depth, TRACK_CARD_WIDTH)) + before + look.card.gap * 2;
  const sizes = spans.map((span) => Math.max(room / tracks.length, least + span.room));
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const over = Math.max(total - room, 0);
  // Less than a pixel over is only rounding.
  const acrossLimit = over < 1 ? 0 : over;
  const scrolled = Math.min(across, acrossLimit);
  let from = -scrolled;
  const places = tracks.map((track, i) => {
    const { bars, room: barRoom } = spans[i]!;
    const size = sizes[i]!;
    const cards = size - before - barRoom - look.card.gap;
    const layers = layersIn(cards);
    const place: TrackPlace = {
      track,
      from,
      size,
      lineAt: from + before + barRoom,
      sides: 1,
      layers,
      cardDepth: depthIn(cards, layers),
      gap: look.card.gap,
      bars,
      barRoom,
    };
    from += size;
    return place;
  });
  return { tracks: places, lineAt, datesBefore: 0, start, across: scrolled, acrossLimit };
}

/** Finds rows for spans and imprecise dates, which are drawn as bars beside the line. */
function placeSpans(scene: Scene, track: Track): { bars: BarPlace[]; room: number } {
  const { axis, length } = scene;
  const { level, camera } = scene.open;
  if (level.ordered || scene.off.has('spans')) return { bars: [], room: 0 };
  let events = level.bars;
  if (scene.split) {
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
          row >= 0 && to - from > DOT_GAP && to > camera.left && from < camera.left + length,
      ),
    room: used * BAR_ROW,
  };
}

/** Works out where the eras on screen go, and how many rows their names need. */
export function placeEras(scene: Scene): { items: EraPlace[]; rows: number } {
  const { axis, length, look } = scene;
  const { level, camera } = scene.open;
  const { eras } = scene.model;
  if (level.ordered || scene.off.has('eras')) return { items: [], rows: 0 };
  const all = eras.map((era) => ({ era, from: axis.at(era.start), to: axis.at(era.end, true) }));
  const rows = placeBars(all, MAX_ERA_ROWS, 0);
  return {
    items: all
      .map((item, i) => ({
        ...item,
        row: rows[i]!,
        tint: i % 2,
        color: look.era(item.era, i),
      }))
      .filter(({ from, to }) => to > camera.left && from < camera.left + length),
    rows: Math.max(...rows, -1) + 1,
  };
}

/** How far to scroll the tracks so that one of them is on screen. */
export function scrollTo({ tracks, across, acrossLimit }: Places, track: number): number {
  const place = tracks[track];
  if (!place || acrossLimit === 0) return across;
  const top = place.from + across;
  const visible = tracks.reduce((sum, { size }) => sum + size, 0) - acrossLimit;
  const least = top + place.size - visible;
  const next = Math.min(Math.max(across, least), Math.max(top, 0));
  return Math.min(Math.max(next, 0), acrossLimit);
}
