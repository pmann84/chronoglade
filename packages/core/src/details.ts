import { Slot, type DetailsProps, type Render } from './components.js';
import type { TimelineEvent } from './data.js';
import { add, addButton, icon, setText } from './dom.js';
import type { DetailsPlace } from './shape.js';
import { addMark, paint, setIcon, type Mark } from './theme.js';
import { addFormatted, addInline, addLink, safeUrl } from './text.js';

export interface DetailsContent {
  /** The event's number in the order, from 1. */
  number: number;
  total: number;
  mark: Mark;
  /** What the theme has for an event without a photo. */
  image: string | null;
  tags: DetailsProps['tags'];
  /** Draws everything under the title, instead of what is built in. */
  custom: Render<DetailsProps> | undefined;
}

/** Shows everything about one event, over the timeline, beside it or in front of it. */
export class Details {
  readonly element: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly body: HTMLElement;
  private readonly custom: Slot<DetailsProps>;
  private readonly count: HTMLElement;
  private readonly previous: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly expander: HTMLButtonElement;
  private readonly top: HTMLElement;
  /** Fills a pane until an event is open. */
  private readonly empty: HTMLElement;
  private readonly introduction: Record<'image' | 'title' | 'about', HTMLElement>;
  /** Covers the timeline behind a dialog. */
  private readonly shade: HTMLElement;
  private place: DetailsPlace = 'panel';
  private open = false;

  constructor(
    /** Where a panel goes. */
    private readonly inside: Element,
    /** Where a pane or a dialog goes. */
    private readonly root: Element,
    onStep: (by: 1 | -1) => void,
    onClose: () => void,
    /** Called when it goes back to its usual size. */
    private readonly onShrink: () => void,
  ) {
    const doc = inside.ownerDocument;
    this.shade = add(root, 'div', 'cg-shade');
    this.shade.hidden = true;
    this.shade.addEventListener('click', onClose);
    this.element = add(inside, 'section', 'cg-details');
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'Event details');
    this.empty = add(this.element, 'div', 'cg-details-empty');
    this.empty.hidden = true;
    this.introduction = {
      image: add(this.empty, 'span', 'cg-heading-image'),
      title: add(this.empty, 'p', 'cg-details-title'),
      about: add(this.empty, 'p'),
    };
    add(this.empty, 'p', '', 'Choose an event to read about it here.');
    const top = add(this.element, 'div', 'cg-details-top');
    this.top = top;
    this.previous = addButton(top, 'Previous event', icon(doc, 'M12 4l-6 6 6 6'), () => onStep(-1));
    this.count = add(top, 'span', 'cg-details-count');
    this.next = addButton(top, 'Next event', icon(doc, 'M8 4l6 6-6 6'), () => onStep(1));
    this.expander = addButton(top, '', '', () => this.expand(!this.expanded));
    this.expander.classList.add('cg-details-expand');
    this.expand(false);
    addButton(top, 'Close details', icon(doc, 'M5 5l10 10M15 5L5 15'), onClose).classList.add(
      'cg-details-close',
    );
    const scroller = add(this.element, 'div', 'cg-details-body');
    this.heading = add(scroller, 'h2');
    // It takes the focus when an event opens, so that a screen reader starts there.
    this.heading.tabIndex = -1;
    this.body = add(scroller, 'div');
    this.custom = new Slot(add(scroller, 'div'));
    this.element.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (this.expanded) this.expand(false);
      else onClose();
    });
  }

  /** True while it covers the whole timeline. */
  get expanded(): boolean {
    return this.element.classList.contains('cg-expanded');
  }

  private expand(on: boolean): void {
    const shrinks = this.expanded && !on;
    this.element.classList.toggle('cg-expanded', on);
    this.expander.setAttribute('aria-label', on ? 'Make details smaller' : 'Make details bigger');
    const { ownerDocument: doc } = this.element;
    this.expander.replaceChildren(
      icon(
        doc,
        on ? 'M17 3l-6 6M11 4v5h5M3 17l6-6M9 16v-5H4' : 'M12 3h5v5M17 3l-6 6M8 17H3v-5M3 17l6-6',
      ),
    );
    if (shrinks) this.onShrink();
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** Says what the timeline is, for a pane without an event. */
  introduce(title: string, about: string, image: string | null): void {
    setText(this.introduction.title, title);
    setText(this.introduction.about, about);
    setIcon(this.introduction.image, image);
  }

  /** Moves the details to where the layout has them, with whatever is open. */
  putIn(place: DetailsPlace, width: number): void {
    (this.root as HTMLElement).style.setProperty('--cg-details-width', `${width}px`);
    if (place === this.place) return;
    this.place = place;
    if (this.expanded) this.expand(false);
    const active = this.element.ownerDocument.activeElement;
    const focused = this.element.contains(active);
    const { scrollTop } = this.scroller;
    // The dialog's shade has to be under it.
    (place === 'panel' ? this.inside : this.root).append(this.element);
    // Previous and next are under the text in a pane, so the keyboard should reach them after it.
    if (place === 'pane') this.element.append(this.top);
    else this.element.prepend(this.top);
    this.element.classList.toggle('cg-pane', place === 'pane');
    this.element.classList.toggle('cg-dialog', place === 'dialog');
    if (place === 'dialog') this.element.setAttribute('role', 'dialog');
    else this.element.removeAttribute('role');
    this.sync();
    this.scroller.scrollTop = scrollTop;
    if (focused) (active as HTMLElement).focus({ preventScroll: true });
  }

  private get scroller(): HTMLElement {
    return this.body.parentElement!;
  }

  private sync(): void {
    const { open, place } = this;
    const blocked = open && place === 'dialog';
    this.element.hidden = !open && place !== 'pane';
    this.empty.hidden = open;
    this.top.hidden = this.scroller.hidden = !open;
    this.shade.hidden = !blocked;
    for (const other of this.root.children) {
      if (other !== this.element && other !== this.shade) other.toggleAttribute('inert', blocked);
    }
  }

  show(event: TimelineEvent, { number, total, mark, image, tags, custom }: DetailsContent): void {
    this.open = true;
    this.sync();
    paint(this.element, mark.color, '--cg-event-color');
    setText(this.heading, event.title);
    setText(this.count, `${number} of ${total}`);
    // Not disabled, because that would drop the focus on reaching either end.
    this.previous.setAttribute('aria-disabled', String(number <= 1));
    this.next.setAttribute('aria-disabled', String(number >= total));

    this.scroller.scrollTop = 0;
    this.body.replaceChildren();
    this.custom.element.hidden = !custom;
    if (custom) {
      this.custom.show(custom, { event, ...mark, tags });
      return;
    }
    this.custom.clear();
    add(this.body, 'p', 'cg-details-date', event.dateLabel);
    if (image !== null && asList(event.definition.images).length === 0) {
      const drawing = add(this.body, 'figure', 'cg-drawing');
      drawing.setAttribute('aria-hidden', 'true');
      setIcon(drawing, image);
    }
    addContent(this.body, event, tags);
  }

  hide(): void {
    this.open = false;
    this.sync();
    this.expand(false);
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
  for (const { src, alt, caption } of asList(definition.images)) {
    const url = safeUrl(src, doc, 'image');
    if (url === null) continue;
    const figure = add(parent, 'figure');
    const image = add(figure, 'img');
    image.alt = alt ?? '';
    image.loading = 'lazy';
    // A gap where the image should be says nothing. Its description stays.
    image.addEventListener('error', () => figure.classList.add('cg-broken'), { once: true });
    image.src = url;
    if (typeof caption === 'string') addInline(add(figure, 'figcaption'), caption);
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
      // The label says which tag it is, so the colour only has to tint it.
      if (tag.color) paint(item, tag.color);
      addMark(item, { color: null, icon: tag.icon });
      item.append(tag.label);
    }
  }
}

function asList<T>(value: T[] | undefined): T[] {
  return Array.isArray(value) ? value : [];
}
