import type { Part, TimelineModel } from './data.js';
import { add, addButton, icon, setText } from './dom.js';
import { withoutTag } from './tags.js';
import { addMark, type Look, type Mark } from './theme.js';

/** The search box, with how many events it found and buttons to step through them. */
export class SearchBar {
  readonly element: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly steps: HTMLButtonElement[];

  constructor(
    parent: Element,
    onQuery: (query: string) => void,
    onStep: (by: 1 | -1) => void,
    onClose: () => void,
  ) {
    const doc = parent.ownerDocument;
    this.element = add(parent, 'div', 'cg-search');
    this.element.hidden = true;
    this.element.setAttribute('role', 'search');
    this.input = add(this.element, 'input');
    this.input.type = 'search';
    this.input.placeholder = 'Search events';
    this.input.setAttribute('aria-label', 'Search events');
    this.input.autocomplete = 'off';
    this.input.enterKeyHint = 'search';
    this.input.addEventListener('input', () => onQuery(this.input.value));
    this.status = add(this.element, 'span', 'cg-search-status');
    this.status.setAttribute('role', 'status');
    this.steps = [
      addButton(this.element, 'Previous match', icon(doc, 'M12 4l-6 6 6 6'), () => onStep(-1)),
      addButton(this.element, 'Next match', icon(doc, 'M8 4l6 6-6 6'), () => onStep(1)),
    ];
    addButton(this.element, 'Close search', icon(doc, 'M5 5l10 10M15 5L5 15'), onClose);
    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'Enter' && event.target === this.input && !event.isComposing) {
        event.preventDefault();
        onStep(event.shiftKey ? -1 : 1);
      }
    });
  }

  sync(query: string, status: string, canStep: boolean): void {
    if (this.input.value !== query) this.input.value = query;
    setText(this.status, status);
    for (const button of this.steps) button.disabled = !canStep;
  }

  focus(): void {
    this.input.focus({ preventScroll: true });
    this.input.select();
  }
}

/** A row of buttons that each show only the events with one tag of a group. */
export class QuickFilter {
  readonly element: HTMLElement;
  /** By the id of the tag, or null for the one that shows everything. */
  private readonly buttons = new Map<string | null, HTMLButtonElement>();
  private ids: string[] = [];

  constructor(
    parent: Element,
    /** Is given every id in the group, and which of them to hide. */
    private readonly onHidden: (ids: readonly string[], hidden: readonly string[]) => void,
  ) {
    this.element = add(parent, 'div', 'cg-quick');
    this.element.setAttribute('role', 'group');
    this.element.hidden = true;
  }

  build(model: TimelineModel, look: Look, group: string | undefined): void {
    this.buttons.clear();
    this.element.replaceChildren();
    const found = model.tagGroups.find(({ id }) => id === group);
    this.element.hidden = !found;
    if (!found) return;
    this.element.setAttribute('aria-label', found.label);
    const tags = model.tags.filter((tag) => tag.group === found.id);
    this.ids = [...tags.map(({ id }) => id), withoutTag(found.id)];
    this.addChoice(null, 'All', null);
    for (const tag of tags) this.addChoice(tag.id, tag.label, look.tag(tag.id));
  }

  private addChoice(id: string | null, label: string, mark: Mark | null) {
    const button = addButton(this.element, label, '', () => {
      // Pressing the one that is on goes back to everything.
      const only = button.getAttribute('aria-pressed') === 'true' ? null : id;
      this.onHidden(this.ids, only === null ? [] : this.ids.filter((i) => i !== only));
    });
    if (mark) addMark(button, mark);
    button.append(label);
    this.buttons.set(id, button);
  }

  sync(hidden: ReadonlySet<string>): void {
    if (this.element.hidden) return;
    const shown = this.ids.filter((id) => !hidden.has(id));
    const only = shown.length === 1 ? shown[0]! : null;
    for (const [id, button] of this.buttons) {
      const on = id === null ? shown.length === this.ids.length : id === only;
      const pressed = String(on);
      if (button.getAttribute('aria-pressed') === pressed) continue;
      button.setAttribute('aria-pressed', pressed);
      // Only along the row, because scrolling to it could move the page too.
      if (on) this.element.scrollLeft = button.offsetLeft - this.element.offsetLeft - 16;
    }
  }
}

export interface OptionsState {
  /** The ids of hidden tags. */
  hidden: ReadonlySet<string>;
  splitBy: string | null;
  off: ReadonlySet<Part>;
}

export interface OptionsActions {
  onHidden(hidden: Set<string>): void;
  onSplit(group: string | null): void;
  onPart(part: Part, shown: boolean): void;
  onRead(): void;
  onClose(): void;
}

/** What the buttons that turn the timeline into a list say. */
export const READ = 'Read as a list';

const PART_LABELS: Record<Part, string> = {
  eras: 'Eras',
  spans: 'Bars for spans',
  overview: 'Overview strip',
};

/** A box to tick for each tag, in a section for each group. */
export class TagFilters {
  private readonly boxes = new Map<string, HTMLInputElement>();

  constructor(
    private readonly parent: HTMLElement,
    private readonly onHidden: (hidden: Set<string>) => void,
  ) {}

  /** Without a look, the tags have no colours or icons. */
  build(model: TimelineModel, look?: Look): void {
    this.parent.replaceChildren();
    this.boxes.clear();
    const groups = [
      ...model.tagGroups.map((group) => ({ ...group, key: group.id })),
      { id: null, key: null, label: model.tagGroups.length > 0 ? 'Other tags' : 'Tags' },
    ];
    for (const { key, label } of groups) {
      const tags = model.tags.filter((tag) => tag.group === key);
      if (tags.length === 0) continue;
      const ids = tags.map((tag) => tag.id);
      const own = new Set(ids);
      const some = model.events.some((event) => !event.tags.some((id) => own.has(id)));
      if (some) ids.push(withoutTag(key));
      const set = addSection(this.parent, label);
      const all = add(set, 'div', 'cg-options-all');
      const setAll = (hide: boolean) => () => {
        const hidden = this.hiddenNow();
        for (const id of ids) {
          if (hide) hidden.add(id);
          else hidden.delete(id);
        }
        this.onHidden(hidden);
      };
      addButton(all, `All ${label}`, 'All', setAll(false));
      addButton(all, `None of ${label}`, 'None', setAll(true));
      for (const tag of tags) {
        this.boxes.set(tag.id, addBox(set, tag.label, look?.tag(tag.id)));
      }
      // The same name as the track that these events go in.
      if (some) this.boxes.set(withoutTag(key), addBox(set, 'Other'));
    }
    for (const box of this.boxes.values()) {
      box.addEventListener('change', () => this.onHidden(this.hiddenNow()));
    }
  }

  sync(hidden: ReadonlySet<string>): void {
    for (const [id, box] of this.boxes) box.checked = !hidden.has(id);
  }

  private hiddenNow(): Set<string> {
    return new Set([...this.boxes].filter(([, box]) => !box.checked).map(([id]) => id));
  }
}

function addSection(parent: Element, label: string): HTMLFieldSetElement {
  const set = add(parent, 'fieldset');
  add(set, 'legend', '', label);
  return set;
}

function addBox(parent: Element, text: string, mark?: Mark): HTMLInputElement {
  const label = add(parent, 'label');
  const input = add(label, 'input');
  input.type = 'checkbox';
  if (mark) addMark(label, mark);
  label.append(text);
  return input;
}

/** The panel for choosing which tags and parts are shown, and how to split into tracks. */
export class Options {
  readonly element: HTMLElement;
  private readonly content: HTMLElement;
  private readonly splitPlace: HTMLElement;
  private readonly partPlace: HTMLElement;
  private readonly read: HTMLButtonElement;
  private readonly tagFilters: TagFilters;
  private readonly partBoxes = new Map<Part, HTMLInputElement>();
  private split: HTMLSelectElement | null = null;

  constructor(
    parent: Element,
    private readonly actions: OptionsActions,
  ) {
    this.element = add(parent, 'section', 'cg-options');
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'View options');
    const top = add(this.element, 'div', 'cg-options-top');
    add(top, 'h2', '', 'View options');
    const close = icon(parent.ownerDocument, 'M5 5l10 10M15 5L5 15');
    addButton(top, 'Close view options', close, () => actions.onClose());
    this.content = add(this.element, 'div', 'cg-options-body');
    this.splitPlace = add(this.content, 'div');
    this.tagFilters = new TagFilters(add(this.content, 'div'), (hidden) =>
      actions.onHidden(hidden),
    );
    this.partPlace = add(this.content, 'div');
    this.read = addButton(this.content, READ, READ, () => actions.onRead());
    this.element.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      actions.onClose();
    });
  }

  /** Lists what there is to choose from. Returns false if there is nothing. */
  build(
    model: TimelineModel,
    look: Look,
    { parts, tracks, reading }: { parts: readonly Part[]; tracks: boolean; reading: boolean },
  ): boolean {
    this.splitPlace.replaceChildren();
    this.partPlace.replaceChildren();
    this.read.hidden = !reading;
    this.partBoxes.clear();
    this.split = null;

    if (tracks && model.tagGroups.length > 0) {
      const label = add(this.splitPlace, 'label', 'cg-options-split', 'Split into tracks');
      this.split = add(label, 'select');
      add(this.split, 'option', '', 'One timeline').value = '';
      for (const group of model.tagGroups) {
        add(this.split, 'option', '', `By ${group.label}`).value = group.id;
      }
      this.split.addEventListener('change', () => this.actions.onSplit(this.split!.value || null));
    }

    this.tagFilters.build(model, look);

    if (parts.length > 0) {
      const set = addSection(this.partPlace, 'Show');
      for (const part of parts) {
        const box = addBox(set, PART_LABELS[part]);
        box.addEventListener('change', () => this.actions.onPart(part, box.checked));
        this.partBoxes.set(part, box);
      }
    }
    const split = this.split !== null;
    return split || model.tags.length > 0 || parts.length > 0 || reading;
  }

  sync({ hidden, splitBy, off }: OptionsState): void {
    this.tagFilters.sync(hidden);
    for (const [part, box] of this.partBoxes) box.checked = !off.has(part);
    if (this.split) this.split.value = splitBy ?? '';
  }

  focus(): void {
    this.element
      .querySelector<HTMLElement>('select, input, button')
      ?.focus({ preventScroll: true });
  }
}
