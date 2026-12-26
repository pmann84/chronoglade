import type { TimelineEra, TimelineEvent, TimelineModel } from './data.js';
import { addContent } from './details.js';
import { add, setText } from './dom.js';
import { TagFilters } from './panels.js';

/** Some events in a row, under one heading. */
interface Section {
  era: TimelineEra | null;
  heading: string;
  /** Its place in time, for finding where an era with no events of its own goes. */
  at: number;
  events: TimelineEvent[];
}

/**
 * Splits the events into sections by era, in order. Where eras overlap, an
 * event goes in the one that started last. Every era has a heading, even if
 * nothing happens in it.
 */
export function splitIntoSections(model: TimelineModel): Section[] {
  const { events, eras, stretches } = model;
  if (eras.length === 0) return [{ era: null, heading: '', at: 0, events }];
  const sections: Section[] = [];
  const used = new Set<TimelineEra>();
  for (const event of events) {
    let era: TimelineEra | null = null;
    if (!event.undated) {
      for (const other of eras) {
        if (event.at < other.start || event.at >= other.end) continue;
        const later = !era || other.start > era.start;
        if (later || (other.start === era!.start && other.end < era!.end)) era = other;
      }
    }
    const heading = era?.title ?? (event.undated ? 'Undated' : 'Outside the eras');
    let last = sections[sections.length - 1];
    if (last?.era !== era || last.heading !== heading) {
      const at = event.stretch === null ? event.at : stretches[event.stretch]!.time;
      sections.push((last = { era, heading, at, events: [] }));
    }
    last.events.push(event);
    if (era) used.add(era);
  }
  for (const era of eras) {
    if (used.has(era)) continue;
    const next = sections.findIndex(({ at }) => at >= era.start);
    const section = { era, heading: era.title, at: era.start, events: [] };
    sections.splice(next < 0 ? sections.length : next, 0, section);
  }
  return sections;
}

export interface ReaderState {
  query: string;
  /** Whether an event is left after the filters and the search. */
  shows: (event: TimelineEvent) => boolean;
  hidden: ReadonlySet<string>;
  /** Which of the controls are there. */
  search: boolean;
  filters: boolean;
}

/** The whole timeline as plain text: a list of events, with a heading for each era. */
export class Reader {
  readonly element: HTMLElement;
  private readonly searchBox: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly filterBox: HTMLDetailsElement;
  private readonly filters: TagFilters;
  private readonly title: HTMLElement;
  private readonly status: HTMLElement;
  private readonly list: HTMLElement;
  private sections: { element: HTMLElement; section: Section }[] = [];
  private readonly items = new Map<string, HTMLElement>();
  private model: TimelineModel | null = null;

  constructor(
    parent: Element,
    onQuery: (query: string) => void,
    onHidden: (hidden: Set<string>) => void,
  ) {
    this.element = add(parent, 'section', 'cg-reader');
    this.element.hidden = true;
    // So that the arrow keys can scroll it.
    this.element.tabIndex = 0;
    this.title = add(this.element, 'h2');
    this.searchBox = add(this.element, 'div', 'cg-reader-search');
    this.searchBox.setAttribute('role', 'search');
    const label = add(this.searchBox, 'label', '', 'Search events');
    this.input = add(label, 'input');
    this.input.type = 'search';
    this.input.autocomplete = 'off';
    this.input.addEventListener('input', () => onQuery(this.input.value));
    this.filterBox = add(this.element, 'details');
    add(this.filterBox, 'summary', '', 'Filter by tag');
    this.filters = new TagFilters(add(this.filterBox, 'div', 'cg-reader-filters'), onHidden);
    this.status = add(this.element, 'p');
    this.status.setAttribute('role', 'status');
    this.list = add(this.element, 'div');
  }

  /** Writes the list, if it isn't there already, and hides what the search and filters leave out. */
  show(model: TimelineModel, { query, shows, hidden, search, filters }: ReaderState): void {
    if (model !== this.model) this.write(model);
    this.searchBox.hidden = !search;
    this.filterBox.hidden = !filters || model.tags.length === 0;
    if (this.input.value !== query) this.input.value = query;
    this.filters.sync(hidden);
    let count = 0;
    for (const { element, section } of this.sections) {
      let left = 0;
      for (const event of section.events) {
        const shown = shows(event);
        this.items.get(event.id)!.hidden = !shown;
        if (shown) left++;
      }
      count += left;
      // An era without any events is only worth showing in the full list.
      const full = section.events.length === 0 && query.trim() === '' && hidden.size === 0;
      element.hidden = left === 0 && !full;
    }
    const total = model.events.length;
    const events = total === 1 ? 'event' : 'events';
    setText(this.status, count === total ? `${total} ${events}` : `${count} of ${total} ${events}`);
  }

  /** Scrolls to an event. */
  goTo(id: string, focus: boolean): void {
    const item = this.items.get(id);
    item?.scrollIntoView?.({ block: 'nearest' });
    if (focus) item?.focus({ preventScroll: true });
  }

  private write(model: TimelineModel) {
    this.model = model;
    this.items.clear();
    this.list.replaceChildren();
    this.element.setAttribute('aria-label', model.title);
    setText(this.title, model.title);
    this.filters.build(model);
    const labels = new Map(model.tags.map((tag) => [tag.id, tag.label]));
    this.sections = splitIntoSections(model).map((section) => {
      const element = add(this.list, 'section');
      if (section.heading) {
        add(element, 'h3', '', section.heading);
        if (section.era) add(element, 'p', '', section.era.dateLabel);
      }
      if (section.events.length === 0) return { element, section };
      const list = add(element, 'ol');
      // Safari stops calling it a list once its numbers are gone.
      list.setAttribute('role', 'list');
      for (const event of section.events) {
        const item = add(list, 'li', 'cg-reader-event');
        item.tabIndex = -1;
        add(item, 'strong', '', event.title);
        add(item, 'p', '', event.dateLabel);
        // Without colours and icons, which are part of the theme.
        const plain = { color: null, icon: null };
        addContent(
          item,
          event,
          event.tags.map((id) => ({ id, label: labels.get(id) ?? id, ...plain })),
        );
        this.items.set(event.id, item);
      }
      return { element, section };
    });
  }
}
