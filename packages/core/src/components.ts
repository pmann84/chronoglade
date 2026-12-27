import type { TimelineEra, TimelineEvent } from './data.js';
import type { Mark } from './theme.js';

/** What a custom card gets. */
export interface CardProps extends Mark {
  event: TimelineEvent;
  selected: boolean;
  /** Whether it matches the search, or null when nobody is searching. */
  match: boolean | null;
}

/** What a custom card for merged events gets. */
export interface MergedCardProps {
  events: readonly TimelineEvent[];
  /** The name of the era, when the card stands for all of one. */
  title: string | null;
  /** The event that matters most, or null when none stands out. */
  main: TimelineEvent | null;
  /** When they happened, such as "June 1944 – August 1944". */
  dateLabel: string;
  /** The colour that all of them share, or null. */
  color: string | null;
  selected: boolean;
  /** How many match the search, or null when nobody is searching. */
  matches: number | null;
}

/** What a custom era band gets. */
export interface EraProps {
  era: TimelineEra;
  color: string | null;
}

/** What custom details get. They go under the event's title. */
export interface DetailsProps extends Mark {
  event: TimelineEvent;
  tags: readonly (Mark & { id: string; label: string })[];
}

/**
 * Fills an element, replacing what it put there before. It is called again, with the same element, when the props
 * change. If it returns a function, that is called before the next time, and
 * when the element goes away.
 */
// So that a function that returns nothing is allowed, as well as one that returns a function.
// eslint-disable-next-line @typescript-eslint/no-invalid-void-type
export type Render<Props> = (element: HTMLElement, props: Props) => void | (() => void);

/** Replacements for parts of the timeline. It still decides where they go and how big they are. */
export interface Components {
  card?: Render<CardProps> | undefined;
  mergedCard?: Render<MergedCardProps> | undefined;
  era?: Render<EraProps> | undefined;
  details?: Render<DetailsProps> | undefined;
}

/** Keeps track of what a custom component last drew in one element. */
export class Slot<Props extends object> {
  private last: Props | null = null;
  private cleanUp: (() => void) | undefined;

  constructor(readonly element: HTMLElement) {}

  show(render: Render<Props>, props: Props): void {
    const { last } = this;
    const keys = Object.keys(props) as (keyof Props)[];
    if (last && keys.every((key) => last[key] === props[key])) return;
    this.finish();
    this.last = props;
    const cleanUp: unknown = render(this.element, props);
    // Without types, a short arrow function can return anything.
    this.cleanUp = typeof cleanUp === 'function' ? (cleanUp as () => void) : undefined;
  }

  clear(): void {
    this.finish();
    this.last = null;
  }

  private finish() {
    const { cleanUp } = this;
    this.cleanUp = undefined;
    cleanUp?.();
  }
}
