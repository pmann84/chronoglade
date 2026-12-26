import { Slot, type DetailsProps, type Render } from './components.js';
import type { TimelineEvent } from './data.js';
import { add, addButton, icon, setText } from './dom.js';
import { addMark, type Mark } from './theme.js';
import { addFormatted, addLink, safeUrl } from './text.js';

export interface DetailsPlace {
  /** The event's number in the order, from 1. */
  number: number;
  total: number;
  mark: Mark;
  tags: DetailsProps['tags'];
  /** Draws everything under the title, instead of what is built in. */
  custom: Render<DetailsProps> | undefined;
}

/** The panel that shows everything about one event. */
export class Details {
  readonly element: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly body: HTMLElement;
  private readonly custom: Slot<DetailsProps>;
  private readonly count: HTMLElement;
  private readonly previous: HTMLButtonElement;
  private readonly next: HTMLButtonElement;

  constructor(parent: Element, onStep: (by: 1 | -1) => void, onClose: () => void) {
    const doc = parent.ownerDocument;
    this.element = add(parent, 'section', 'cg-details');
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'Event details');
    const top = add(this.element, 'div', 'cg-details-top');
    this.previous = addButton(top, 'Previous event', icon(doc, 'M12 4l-6 6 6 6'), () => onStep(-1));
    this.count = add(top, 'span', 'cg-details-count');
    this.next = addButton(top, 'Next event', icon(doc, 'M8 4l6 6-6 6'), () => onStep(1));
    addButton(top, 'Close details', icon(doc, 'M5 5l10 10M15 5L5 15'), onClose);
    const scroller = add(this.element, 'div', 'cg-details-body');
    this.heading = add(scroller, 'h2');
    // It takes the focus when an event opens, so that a screen reader starts there.
    this.heading.tabIndex = -1;
    this.body = add(scroller, 'div');
    this.custom = new Slot(add(scroller, 'div'));
    this.element.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    });
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  show(event: TimelineEvent, { number, total, mark, tags, custom }: DetailsPlace): void {
    this.element.hidden = false;
    setText(this.heading, event.title);
    setText(this.count, `${number} of ${total}`);
    // Not disabled, because that would drop the focus on reaching either end.
    this.previous.setAttribute('aria-disabled', String(number <= 1));
    this.next.setAttribute('aria-disabled', String(number >= total));

    this.body.parentElement!.scrollTop = 0;
    this.body.replaceChildren();
    this.custom.element.hidden = !custom;
    if (custom) {
      this.custom.show(custom, { event, ...mark, tags });
      return;
    }
    this.custom.clear();
    add(this.body, 'p', 'cg-details-date', event.dateLabel);
    addContent(this.body, event, tags);
  }

  hide(): void {
    this.element.hidden = true;
    this.custom.clear();
  }

  focus(): void {
    this.heading.focus({ preventScroll: true });
  }
}

/** Adds everything about an event that goes under its title and date. */
export function addContent(
  parent: Element,
  { definition }: TimelineEvent,
  tags: DetailsProps['tags'],
): void {
  const doc = parent.ownerDocument;
  for (const { src, alt } of asList(definition.images)) {
    const url = safeUrl(src, doc, 'image');
    if (url === null) continue;
    const image = add(parent, 'img');
    image.alt = alt ?? '';
    image.loading = 'lazy';
    image.src = url;
  }
  if (definition.summary) add(parent, 'p', 'cg-details-summary', definition.summary);
  if (definition.description) addFormatted(parent, definition.description);
  const links = asList(definition.links);
  if (links.length > 0) {
    const list = add(parent, 'ul', 'cg-details-links');
    for (const { label, url } of links) addLink(add(list, 'li'), label ?? url, url);
  }
  if (tags.length > 0) {
    const list = add(parent, 'ul', 'cg-details-tags');
    list.setAttribute('aria-label', 'Tags');
    for (const tag of tags) {
      const item = add(list, 'li');
      addMark(item, tag);
      item.append(tag.label);
    }
  }
}

function asList<T>(value: T[] | undefined): T[] {
  return Array.isArray(value) ? value : [];
}
