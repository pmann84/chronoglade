import {
  customCalendar,
  DateError,
  realWorldCalendar,
  type Calendar,
  type CalendarDefinition,
  type ParsedDate,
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
export type Position = 'start' | 'end' | { before: string } | { after: string };

export interface ImageDefinition {
  src: string;
  alt: string;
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
}

export interface TagDefinition {
  id: string;
  label?: string;
  group?: string;
  color?: string;
  icon?: string;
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
  tags?: TagDefinition[];
  tagGroups?: TagGroupDefinition[];
  /** What to show first. Defaults to the whole timeline. */
  view?: { start: string; end: string };
}

export interface TimelineEvent {
  id: string;
  title: string;
  /** Where the event starts, in seconds. The earliest possible time if the date is imprecise. */
  start: number;
  /** Where the event finishes. The same as `start` unless it is a span or imprecise. */
  end: number;
  dateLabel: string;
  definition: EventDefinition;
}

export interface UndatedEvent {
  id: string;
  title: string;
  position: Position;
  definition: EventDefinition;
}

export interface TimelineModel {
  title: string;
  calendar: Calendar;
  /** In date order. */
  events: TimelineEvent[];
  undated: UndatedEvent[];
  /** The stretch of time the events cover. */
  start: number;
  end: number;
  view: { start: number; end: number } | null;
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
  timeline: ['title', 'calendar', 'events', 'eras', 'tags', 'tagGroups', 'view', '$schema'],
  event: [
    ...['title', 'date', 'position', 'end', 'id', 'summary', 'description', 'images', 'links'],
    ...['tags', 'importance', 'color', 'icon', 'data'],
  ],
  era: ['title', 'start', 'end', 'id', 'color'],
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

  const readDateValue = (value: unknown, path: string) => {
    if (!isObject(value)) {
      const date = readDate(value, path);
      if (!date || !calendar) return null;
      const label = calendar.format(date.start, date.precision);
      return { from: date.start, to: date.start, last: date.end, label };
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
    return { from: earliest.start, to: latest.start, last: latest.end, label };
  };

  const ids = new Set<string>();
  const takeId = (given: unknown, fallback: string, path: string): string => {
    if (given === undefined) return fallback;
    if (!requireText(given, `${path}.id`)) return fallback;
    if (ids.has(given)) problem(`${path}.id`, `repeats "${given}". Every id must be different.`);
    ids.add(given);
    return given;
  };

  const events: TimelineEvent[] = [];
  const undated: UndatedEvent[] = [];
  if (definition.events === undefined) problem('events', 'is required.');
  list(definition.events, 'events').forEach((event, i) => {
    const path = `events[${i}]`;
    if (!isObject(event)) {
      problem(path, 'must be an object.');
      return;
    }
    checkKeys(event, KNOWN_KEYS.event, path);
    requireText(event.title, `${path}.title`);
    const id = takeId(event.id, `#${i + 1}`, path);
    list(event.tags, `${path}.tags`);
    if (event.importance !== undefined && !Number.isFinite(event.importance)) {
      problem(`${path}.importance`, 'must be a number.');
    }

    if (event.date !== undefined && event.position !== undefined) {
      problem(path, 'has both a date and a position. Keep only one.');
      return;
    }
    if (event.position !== undefined) {
      undated.push({ id, title: event.title, position: event.position, definition: event });
      return;
    }
    if (event.date === undefined) {
      problem(path, 'needs a date or a position.');
      return;
    }
    const start = readDateValue(event.date, `${path}.date`);
    if (event.end === undefined) {
      if (!start) return;
      const { from, to, label } = start;
      events.push({
        id,
        title: event.title,
        start: from,
        end: to,
        dateLabel: label,
        definition: event,
      });
      return;
    }
    const end = readDateValue(event.end, `${path}.end`);
    if (!start || !end) return;
    if (end.last <= start.from) {
      problem(`${path}.end`, 'is before the start.');
      return;
    }
    events.push({
      id,
      title: event.title,
      start: start.from,
      end: end.last,
      dateLabel: start.label === end.label ? start.label : `${start.label} – ${end.label}`,
      definition: event,
    });
  });
  // Array.sort is stable, so events on the same date keep the order they were written in.
  events.sort((a, b) => a.start - b.start);

  let start = Infinity;
  let end = -Infinity;
  list(definition.eras, 'eras').forEach((era, i) => {
    const path = `eras[${i}]`;
    if (!isObject(era)) {
      problem(path, 'must be an object.');
      return;
    }
    checkKeys(era, KNOWN_KEYS.era, path);
    requireText(era.title, `${path}.title`);
    takeId(era.id, `era#${i + 1}`, path);
    const from = readDateValue(era.start, `${path}.start`);
    const to = readDateValue(era.end, `${path}.end`);
    if (from && to && to.last <= from.from) problem(`${path}.end`, 'is before the start.');
  });
  list(definition.tags, 'tags').forEach((tag, i) => requireText(tag?.id, `tags[${i}].id`));
  list(definition.tagGroups, 'tagGroups').forEach((group, i) =>
    requireText(group?.id, `tagGroups[${i}].id`),
  );

  for (const [i, event] of (Array.isArray(definition.events) ? definition.events : []).entries()) {
    const position: unknown = isObject(event) ? event.position : undefined;
    if (position === undefined || position === 'start' || position === 'end') continue;
    const path = `events[${i}].position`;
    const target = isObject(position) ? (position['before'] ?? position['after']) : undefined;
    if (typeof target !== 'string') {
      problem(path, 'must be "start", "end", { "before": id } or { "after": id }.');
    } else if (!ids.has(target)) {
      problem(path, `points to "${target}", but no event or era has that id.`);
    }
  }

  let view: TimelineModel['view'] = null;
  if (definition.view !== undefined) {
    const from = readDate(definition.view?.start, 'view.start');
    const to = readDate(definition.view?.end, 'view.end');
    if (from && to) {
      if (to.end <= from.start) problem('view.end', 'is before the start.');
      view = { start: from.start, end: to.end };
    }
  }

  if (problems.length > 0 || !calendar) throw new TimelineDataError(problems);

  for (const event of events) {
    start = Math.min(start, event.start);
    end = Math.max(end, event.end);
  }
  if (events.length === 0) {
    start = view?.start ?? 0;
    end = view?.end ?? 0;
  }
  return { title: definition.title, calendar, events, undated, start, end, view, warnings };
}
