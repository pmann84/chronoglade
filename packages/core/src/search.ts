import type { TimelineEvent, TimelineModel } from './data.js';

/** Makes text easier to match: "Fëanor" and "feanor" become the same. */
function simplify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Finds events by the words in them. */
export class SearchIndex {
  private readonly texts = new Map<string, string>();
  private readonly labels: Map<string, string>;

  constructor(model: TimelineModel) {
    this.labels = new Map(model.tags.map((tag) => [tag.id, tag.label]));
  }

  /** The ids of the events that contain every word of the query, or null if it has no words. */
  find(query: string, events: readonly TimelineEvent[]): Set<string> | null {
    const words = simplify(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return null;
    const found = new Set<string>();
    for (const event of events) {
      const text = this.textOf(event);
      if (words.every((word) => text.includes(word))) found.add(event.id);
    }
    return found;
  }

  private textOf(event: TimelineEvent): string {
    let text = this.texts.get(event.id);
    if (text === undefined) {
      const { summary = '', description = '' } = event.definition;
      const tags = event.tags.map((id) => this.labels.get(id) ?? id);
      // Line breaks keep a word from matching across the end of one part and the start of the next.
      text = simplify([event.title, event.dateLabel, summary, description, ...tags].join('\n'));
      this.texts.set(event.id, text);
    }
    return text;
  }
}
