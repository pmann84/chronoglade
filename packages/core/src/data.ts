import {
  customCalendar,
  DateError,
  realWorldCalendar,
  type Calendar,
  type CalendarDefinition,
  type ParsedDate,
  type Precision,
} from './calendar.js';

/** A date that isn't known exactly. */
export interface ImpreciseDate {
  earliest: string;
  latest: string;
  /** What to show instead of the two dates, such as "c. 2560 BC". */
  label?: string;
}

export type DateValue = string | ImpreciseDate;

/** A place in the order, for something that happened outside counted time. */
export type Position =
  | 'start'
  | 'end'
  | { before: string }
  | { after: string }
  // TypeScript reads "start" in an imported JSON file as any text. It is checked when it is used.
  | (string & {});

export interface ImageDefinition {
  src: string;
  alt: string;
  /** A smaller copy for the card. Without it, the card uses `src`. */
  thumbnail?: string;
  /** Shown under the image in the details, such as who made it. It can have links, like `description`. */
  caption?: string;
}

export interface LinkDefinition {
  url: string;
  label: string;
}

export interface EventDefinition {
  title: string;
  /** Every event needs a date or a position. */
  date?: DateValue;
  position?: Position;
  /** Makes the event a span. */
  end?: DateValue;
  id?: string;
  summary?: string;
  description?: string;
  images?: ImageDefinition[];
  links?: LinkDefinition[];
  tags?: string[];
  /** Higher numbers stay visible for longer. Defaults to 0. */
  importance?: number;
  color?: string;
  icon?: string;
  /** Anything else a custom component needs. Chronoglade passes it through untouched. */
  data?: Record<string, unknown>;
}

export interface EraDefinition {
  title: string;
  start: DateValue;
  end: DateValue;
  id?: string;
  color?: string;
  /** Shorter eras inside it, one after the other. They only decide how events are grouped. */
  parts?: EraPartDefinition[];
}

export interface EraPartDefinition {
  title: string;
  start: DateValue;
  end: DateValue;
}

/** Everything between two dates, which stay outside it. No event can happen in between. */
export interface GapDefinition {
  start: string;
  end: string;
}

export interface TagDefinition {
  id: string;
  label?: string;
  group?: string;
  color?: string;
  icon?: string;
  /** What to call several events that all have it, such as "rulers". */
  many?: string;
}

export interface TagGroupDefinition {
  id: string;
  label?: string;
}

export interface TimelineDefinition {
  title: string;
  calendar?: CalendarDefinition;
  events: EventDefinition[];
  eras?: EraDefinition[];
  /** Empty times to shorten, so that they don't squash the rest. */
  gaps?: GapDefinition[];
  tags?: TagDefinition[];
  tagGroups?: TagGroupDefinition[];
  /** How the timeline looks when it opens. */
  view?: ViewDefinition;
}

export interface ViewDefinition {
  /** The dates to show first. Defaults to the whole timeline. */
  start?: string;
  end?: string;
  /** The id of a tag group to split into tracks. */
  splitBy?: string;
  /** Shows only events with these tags. */
  tags?: string[];
  /** What to leave out at first: "eras", "spans" or "overview". */
  hide?: string[];
}

/** The parts of the timeline that people can switch on and off. */
export type Part = 'eras' | 'spans' | 'overview';
export const PARTS: readonly Part[] = ['eras', 'spans', 'overview'];

export interface TimelineEvent {
  id: string;
  title: string;
  /** Where the event is shown, in seconds. The middle of the range if the date is imprecise. */
  at: number;
  /** The earliest it could start, in seconds. */
  start: number;
  /** The latest it could end. The same as `start` for an exact moment. */
  end: number;
  /** For an imprecise date, the latest it could start. Otherwise the same as `start`. */
  startLatest: number;
  /** For an imprecise date, the earliest it could end. Otherwise the same as `end`. */
  endEarliest: number;
  /** True for a span, which has an end as well as a start. */
  span: boolean;
  /** True for an event with a position instead of a date. Its times then mean nothing. */
  undated: boolean;
  /** Which of the model's undated stretches it is in, if any. */
  stretch: number | null;
  /** How precisely the date was written. */
  precision: Precision;
  dateLabel: string;
  /** The ids of its tags. */
  tags: readonly string[];
  definition: EventDefinition;
}

export interface TimelineEra {
  id: string;
  title: string;
  start: number;
  end: number;
  startLatest: number;
  endEarliest: number;
  dateLabel: string;
  definition: EraDefinition;
  /** In order. */
  parts: EraPart[];
}

/** A shorter era inside another. */
export interface EraPart {
  title: string;
  start: number;
  end: number;
  dateLabel: string;
}

export interface TimelineTag {
  id: string;
  label: string;
  /** The id of its group, or null. */
  group: string | null;
  /** What the timeline suggests. The theme can say otherwise. */
  color?: string | undefined;
  icon?: string | undefined;
  many?: string | undefined;
}

/** A place between dates where undated events go. */
export interface StretchPlace {
  /** Minus infinity for the start of the timeline, and infinity for the end. */
  time: number;
  /** Goes before anything dated exactly `time`, not after it. */
  before: boolean;
}

/** Empty time that is drawn as a short break in the line, in seconds. */
export interface TimelineGap {
  start: number;
  end: number;
}

export interface TimelineModel {
  title: string;
  calendar: Calendar;
  /** In order, with undated events in their places. */
  events: TimelineEvent[];
  eras: TimelineEra[];
  stretches: StretchPlace[];
  /** In order, and never overlapping. */
  gaps: TimelineGap[];
  /** The stretch of time that the events and eras cover. */
  start: number;
  end: number;
  tags: TimelineTag[];
  /** The groups that have tags in them. */
  tagGroups: { id: string; label: string }[];
  view: { start: number; end: number } | null;
  /** How the rest of the timeline is set up when it opens. */
  opening: { splitBy: string | null; tags: string[] | null; hide: Part[] };
  /** Things that look like mistakes but don't stop the timeline from working. */
  warnings: Problem[];
}

export interface Problem {
  /** Where the problem is, such as "events[3].date". */
  path: string;
  message: string;
}

/** Thrown when a definition can't be shown. It lists every problem, not only the first. */
export class TimelineDataError extends Error {
  override name = 'TimelineDataError';
  constructor(readonly problems: Problem[]) {
    const lines = problems.map((p) => `  ${p.path ? `${p.path} ` : ''}${p.message}`);
    super(`The timeline definition has ${problems.length} problem(s):\n${lines.join('\n')}`);
  }
}

const KNOWN_KEYS = {
  timeline: ['title', 'calendar', 'events', 'eras', 'gaps', 'tags', 'tagGroups', 'view', '$schema'],
  event: [
    ...['title', 'date', 'position', 'end', 'id', 'summary', 'description', 'images', 'links'],
    ...['tags', 'importance', 'color', 'icon', 'data'],
  ],
  era: ['title', 'start', 'end', 'id', 'color', 'parts'],
  part: ['title', 'start', 'end'],
  gap: ['start', 'end'],
  tag: ['id', 'label', 'group', 'color', 'icon', 'many'],
  tagGroup: ['id', 'label'],
  view: ['start', 'end', 'splitBy', 'tags', 'hide'],
};

type Dictionary = Record<string, unknown>;

const isObject = (value: unknown): value is Dictionary =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Checks a definition and works out where everything goes. Throws {@link TimelineDataError}. */
export function parseTimeline(input: TimelineDefinition): TimelineModel {
  const problems: Problem[] = [];
  const warnings: Problem[] = [];
  const problem = (path: string, message: string) => void problems.push({ path, message });

  if (!isObject(input)) {
    throw new TimelineDataError([{ path: '', message: 'must be an object.' }]);
  }
  const definition = input as TimelineDefinition;

  const checkKeys = (value: object, known: string[], path: string) => {
    for (const key of Object.keys(value)) {
      if (!known.includes(key)) {
        warnings.push({ path: path ? `${path}.${key}` : key, message: 'is not a known field.' });
      }
    }
  };
  checkKeys(definition, KNOWN_KEYS.timeline, '');

  const requireText = (value: unknown, path: string): value is string => {
    if (typeof value === 'string' && value.trim() !== '') return true;
    problem(path, value === undefined ? 'is required.' : 'must be text.');
    return false;
  };
  const list = <T>(value: T[] | undefined, path: string): T[] => {
    if (value === undefined) return [];
    if (Array.isArray(value)) return value;
    problem(path, 'must be a list.');
    return [];
  };

  requireText(definition.title, 'title');

  let calendar: Calendar | null = realWorldCalendar();
  if (definition.calendar !== undefined) {
    if (isObject(definition.calendar)) {
      const found: Problem[] = [];
      calendar = customCalendar(definition.calendar, found);
      for (const p of found) problem(`calendar.${p.path}`, p.message);
    } else {
      calendar = null;
      problem('calendar', 'must be an object.');
    }
  }

  const readDate = (text: unknown, path: string): ParsedDate | null => {
    if (typeof text !== 'string') {
      problem(path, 'must be a date written as text, such as "1944-06-06".');
      return null;
    }
    // Without a calendar no date can be read, and the calendar's own problems say why.
    if (!calendar) return null;
    try {
      return calendar.parse(text);
    } catch (error) {
      if (!(error instanceof DateError)) throw error;
      problem(path, `is wrong. ${error.message}`);
      return null;
    }
  };

  interface DateRange {
    earliest: ParsedDate;
    latest: ParsedDate;
    label: string;
    precision: Precision;
  }
  const readDateValue = (value: unknown, path: string): DateRange | null => {
    if (!isObject(value)) {
      const date = readDate(value, path);
      if (!date || !calendar) return null;
      const label = calendar.format(date.start, date.precision);
      return { earliest: date, latest: date, label, precision: date.precision };
    }
    const earliest = readDate(value['earliest'], `${path}.earliest`);
    const latest = readDate(value['latest'], `${path}.latest`);
    if (!earliest || !latest || !calendar) return null;
    if (latest.end < earliest.end) {
      problem(path, 'has a latest date before its earliest date.');
      return null;
    }
    const label =
      typeof value['label'] === 'string'
        ? value['label']
        : `${calendar.format(earliest.start, earliest.precision)} – ${calendar.format(latest.start, latest.precision)}`;
    return { earliest, latest, label, precision: earliest.precision };
  };
  /** Reads a start and end, and reports an end that comes first. */
  const readSpan = (from: unknown, to: unknown, startPath: string, endPath: string) => {
    const first = readDateValue(from, startPath);
    const last = readDateValue(to, endPath);
    if (!first || !last) return null;
    if (last.latest.end <= first.earliest.start) {
      problem(endPath, 'is before the start.');
      return null;
    }
    return {
      start: first.earliest.start,
      startLatest: first.latest.start,
      endEarliest: Math.max(last.earliest.end, first.earliest.start),
      end: last.latest.end,
      precision: first.precision,
      dateLabel: first.label === last.label ? first.label : `${first.label} – ${last.label}`,
    };
  };

  const ids = new Set<string>();
  const written = new Set<unknown>();
  for (const items of [definition.events, definition.eras]) {
    if (Array.isArray(items)) for (const item of items) if (isObject(item)) written.add(item.id);
  }
  /** An id for something without one, which no other id in the data can match. */
  const spareId = (id: string): string => (written.has(id) ? spareId(`${id}#`) : id);
  const takeId = (given: unknown, fallback: string, path: string): string => {
    if (given === undefined) return fallback;
    if (!requireText(given, `${path}.id`)) return fallback;
    if (ids.has(given)) problem(`${path}.id`, `repeats "${given}". Every id must be different.`);
    ids.add(given);
    return given;
  };

  const dated: TimelineEvent[] = [];
  const undated: { event: TimelineEvent; position: unknown; path: string }[] = [];
  if (definition.events === undefined) problem('events', 'is required.');
  list(definition.events, 'events').forEach((event, i) => {
    const path = `events[${i}]`;
    if (!isObject(event)) {
      problem(path, 'must be an object.');
      return;
    }
    checkKeys(event, KNOWN_KEYS.event, path);
    requireText(event.title, `${path}.title`);
    const id = takeId(event.id, spareId(`#${i + 1}`), path);
    const tags = [...new Set(list(event.tags, `${path}.tags`))];
    if (!tags.every((tag) => typeof tag === 'string' && tag !== '')) {
      problem(`${path}.tags`, 'must be a list of tag ids.');
    }
    if (event.importance !== undefined && !Number.isFinite(event.importance)) {
      problem(`${path}.importance`, 'must be a number.');
    }

    if (event.date !== undefined && event.position !== undefined) {
      problem(path, 'has both a date and a position. Keep only one.');
      return;
    }
    const shared = { id, title: event.title, tags, definition: event, stretch: null };
    if (event.position !== undefined) {
      if (event.end !== undefined) problem(`${path}.end`, 'needs a date to go with it.');
      const none = { at: 0, start: 0, end: 0, startLatest: 0, endEarliest: 0 };
      undated.push({
        event: {
          ...shared,
          ...none,
          span: false,
          undated: true,
          precision: 'year',
          dateLabel: 'Undated',
        },
        position: event.position,
        path: `${path}.position`,
      });
      return;
    }
    if (event.date === undefined) {
      problem(path, 'needs a date or a position.');
      return;
    }
    if (event.end !== undefined) {
      const span = readSpan(event.date, event.end, `${path}.date`, `${path}.end`);
      if (span) {
        const at = (span.start + span.startLatest) / 2;
        dated.push({ ...shared, ...span, at, span: true, undated: false });
      }
      return;
    }
    const date = readDateValue(event.date, `${path}.date`);
    if (!date) return;
    const start = date.earliest.start;
    const end = date.latest.start;
    dated.push({
      ...shared,
      at: (start + end) / 2,
      start,
      end,
      startLatest: end,
      endEarliest: start,
      span: false,
      undated: false,
      precision: date.precision,
      dateLabel: date.label,
    });
  });
  // Array.sort is stable, so events on the same date keep the order they were written in.
  dated.sort((a, b) => a.at - b.at);

  const eras: TimelineEra[] = [];
  list(definition.eras, 'eras').forEach((era, i) => {
    const path = `eras[${i}]`;
    if (!isObject(era)) {
      problem(path, 'must be an object.');
      return;
    }
    checkKeys(era, KNOWN_KEYS.era, path);
    requireText(era.title, `${path}.title`);
    const id = takeId(era.id, spareId(`era#${i + 1}`), path);
    const span = readSpan(era.start, era.end, `${path}.start`, `${path}.end`);
    if (!span) return;
    const parts: EraPart[] = [];
    list(era.parts, `${path}.parts`).forEach((part, n) => {
      const partPath = `${path}.parts[${n}]`;
      if (!isObject(part)) {
        problem(partPath, 'must be an object.');
        return;
      }
      checkKeys(part, KNOWN_KEYS.part, partPath);
      requireText(part.title, `${partPath}.title`);
      const times = readSpan(part.start, part.end, `${partPath}.start`, `${partPath}.end`);
      if (!times) return;
      const { start, end, dateLabel } = times;
      if (start < span.start || end > span.end) problem(partPath, `must be inside "${era.title}".`);
      if (parts.some((other) => other.start < end && start < other.end)) {
        problem(partPath, 'overlaps another part of the same era.');
      }
      parts.push({ title: part.title, start, end, dateLabel });
    });
    parts.sort((a, b) => a.start - b.start);
    eras.push({ ...span, id, title: era.title, definition: era, parts });
  });
  eras.sort((a, b) => a.start - b.start);

  const gaps: (TimelineGap & { path: string })[] = [];
  list(definition.gaps, 'gaps').forEach((gap, i) => {
    const path = `gaps[${i}]`;
    if (!isObject(gap)) {
      problem(path, 'must be an object.');
      return;
    }
    checkKeys(gap, KNOWN_KEYS.gap, path);
    const from = readDate(gap.start, `${path}.start`);
    const to = readDate(gap.end, `${path}.end`);
    if (!from || !to) return;
    if (to.start <= from.end) {
      problem(path, 'needs some time between its start and its end.');
      return;
    }
    const inside = dated.find(({ at }) => at >= from.end && at < to.start);
    if (inside) problem(path, `has "${inside.title}" in it. Only empty time can be shortened.`);
    gaps.push({ start: from.end, end: to.start, path });
  });
  gaps.sort((a, b) => a.start - b.start);
  gaps.forEach(({ start, path }, i) => {
    if (i > 0 && start < gaps[i - 1]!.end) problem(path, 'overlaps another gap.');
  });

  const groupLabels = new Map<string, string>();
  list(definition.tagGroups, 'tagGroups').forEach((group, i) => {
    const path = `tagGroups[${i}]`;
    if (!requireText(group?.id, `${path}.id`)) return;
    checkKeys(group, KNOWN_KEYS.tagGroup, path);
    if (groupLabels.has(group.id)) problem(`${path}.id`, `repeats "${group.id}".`);
    groupLabels.set(group.id, group.label ?? group.id);
  });
  const tags = new Map<string, TimelineTag>();
  list(definition.tags, 'tags').forEach((tag, i) => {
    const path = `tags[${i}]`;
    if (!requireText(tag?.id, `${path}.id`)) return;
    checkKeys(tag, KNOWN_KEYS.tag, path);
    if (tags.has(tag.id)) problem(`${path}.id`, `repeats "${tag.id}".`);
    const group = tag.group ?? null;
    if (group !== null && !groupLabels.has(group)) groupLabels.set(group, group);
    const { id, label = id, color, icon, many } = tag;
    tags.set(id, { id, label, group, color, icon, many });
  });
  // Tags that events use don't have to be described.
  for (const event of [...dated, ...undated.map((entry) => entry.event)]) {
    for (const id of event.tags) if (!tags.has(id)) tags.set(id, { id, label: id, group: null });
  }

  let view: TimelineModel['view'] = null;
  const opening: TimelineModel['opening'] = { splitBy: null, tags: null, hide: [] };
  if (definition.view !== undefined && !isObject(definition.view)) {
    problem('view', 'must be an object.');
  } else if (definition.view) {
    const { start, end, splitBy, tags: shown, hide } = definition.view as ViewDefinition;
    checkKeys(definition.view, KNOWN_KEYS.view, 'view');
    if (start !== undefined || end !== undefined) {
      const from = readDate(start, 'view.start');
      const to = readDate(end, 'view.end');
      if (from && to) {
        if (to.end <= from.start) problem('view.end', 'is before the start.');
        view = { start: from.start, end: to.end };
      }
    }
    if (splitBy !== undefined) {
      if (groupLabels.has(splitBy)) opening.splitBy = splitBy;
      else problem('view.splitBy', 'must be the id of a tag group.');
    }
    if (shown !== undefined) {
      opening.tags = list(shown, 'view.tags');
      for (const id of opening.tags) {
        if (!tags.has(id)) problem('view.tags', `has "${id}", but no event has that tag.`);
      }
    }
    for (const part of list(hide, 'view.hide')) {
      if ((PARTS as readonly string[]).includes(part)) opening.hide.push(part as Part);
      else problem('view.hide', 'can only have "eras", "spans" and "overview" in it.');
    }
  }

  const groups = placeUndated(undated, dated, eras, problem);
  if (problems.length > 0 || !calendar) throw new TimelineDataError(problems);

  const events: TimelineEvent[] = [];
  let next = 0;
  groups.forEach(({ time, before, events: members }, stretch) => {
    while (next < dated.length && (before ? dated[next]!.at < time : dated[next]!.at <= time)) {
      events.push(dated[next++]!);
    }
    for (const event of members) events.push({ ...event, stretch });
  });
  events.push(...dated.slice(next));

  let start = Infinity;
  let end = -Infinity;
  for (const item of [...dated, ...eras]) {
    start = Math.min(start, item.start);
    end = Math.max(end, item.end);
  }
  if (start > end) {
    start = view?.start ?? 0;
    end = view?.end ?? 0;
  }
  return {
    title: definition.title,
    calendar,
    events,
    eras,
    stretches: groups.map(({ time, before }) => ({ time, before })),
    gaps: gaps.map(({ start, end }) => ({ start, end })),
    start,
    end,
    tags: [...tags.values()],
    tagGroups: [...groupLabels]
      .filter(([id]) => [...tags.values()].some((tag) => tag.group === id))
      .map(([id, label]) => ({ id, label })),
    view,
    opening,
    warnings,
  };
}

/** Sorts undated events into the places between dates where they belong. */
function placeUndated(
  undated: { event: TimelineEvent; position: unknown; path: string }[],
  dated: TimelineEvent[],
  eras: TimelineEra[],
  problem: (path: string, message: string) => void,
) {
  const groups: (StretchPlace & { events: TimelineEvent[] })[] = [];
  const groupAt = (time: number, before: boolean) => {
    let group = groups.find((g) => g.time === time && g.before === before);
    if (!group) groups.push((group = { time, before, events: [] }));
    return group.events;
  };

  // Eras and spans finish just before their end, but a single moment happens at its own time.
  const times = new Map<string, { start: number; end: number; moment: boolean }>();
  for (const { id, at, end, span } of dated) {
    times.set(id, { start: at, end: span ? end : at, moment: !span });
  }
  for (const { id, start, end } of eras) times.set(id, { start, end, moment: false });
  const homes = new Map<string, TimelineEvent[]>();
  const undatedIds = new Set(undated.map(({ event }) => event.id));

  // An undated event can point to another one, so go round until nothing more can be placed.
  let waiting = undated;
  while (waiting.length > 0) {
    const later: typeof undated = [];
    for (const entry of waiting) {
      const { event, position, path } = entry;
      let home: TimelineEvent[];
      if (position === 'start' || position === 'end') {
        home = groupAt(position === 'start' ? -Infinity : Infinity, position === 'start');
        home.push(event);
      } else {
        const place = isObject(position) ? position : {};
        const before = place['before'] !== undefined;
        const target = before ? place['before'] : place['after'];
        if (typeof target !== 'string' || (before && place['after'] !== undefined)) {
          problem(path, 'must be "start", "end", { "before": id } or { "after": id }.');
          continue;
        }
        const time = times.get(target);
        const neighbours = homes.get(target);
        if (time) {
          home = groupAt(before ? time.start : time.end, before || !time.moment);
          home.push(event);
        } else if (neighbours) {
          home = neighbours;
          const index = home.findIndex((other) => other.id === target);
          home.splice(before ? index : index + 1, 0, event);
        } else {
          if (undatedIds.has(target)) later.push(entry);
          else problem(path, `points to "${target}", but no event or era has that id.`);
          continue;
        }
      }
      homes.set(event.id, home);
    }
    if (later.length === waiting.length) {
      for (const { path } of later) {
        problem(path, 'never reaches a date, because it only leads to other undated events.');
      }
      break;
    }
    waiting = later;
  }
  return groups.sort((a, b) =>
    a.time === b.time ? Number(b.before) - Number(a.before) : a.time - b.time,
  );
}
