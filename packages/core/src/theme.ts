import type { TimelineEra, TimelineEvent, TimelineModel } from './data.js';
import { add } from './dom.js';
import { safeUrl } from './text.js';

/** How one tag, event or era looks. */
export interface Style {
  /** Any CSS colour. */
  color?: string;
  /** An emoji or a few letters, or the address of an image. */
  icon?: string;
}

/**
 * How a timeline looks. It is plain JSON, and everything in it is optional.
 * Whatever it leaves out comes from the default theme.
 */
export interface Theme {
  /** Any CSS colours. */
  colors?: {
    background?: string;
    /** Behind cards, panels and buttons. */
    surface?: string;
    text?: string;
    /** For dates and other quieter text. */
    muted?: string;
    /** Lines and borders. */
    line?: string;
    /** Dots, bars and whatever is selected or in focus. */
    accent?: string;
    /** Whatever a search has found. */
    match?: string;
    /** The marks in the overview strip. The same as `accent`, or `line` for an area. */
    overview?: string;
    /** Taken in turn by the eras that don't have their own colour. */
    eras?: string[];
  };
  /**
   * Goes over the background colour: anything that CSS allows as a `background-image`, such as
   * a gradient or `url(stone.png)`, or several with commas between them.
   */
  background?: string;
  /** The line that the events are on. */
  line?: {
    /** From 1 to 16 pixels. */
    width?: number;
    color?: string;
    /** A thin edge along both sides. */
    edge?: string;
    /** Bends it from side to side, `size` pixels each way, once in every `length` pixels. */
    wave?: { size: number; length: number };
    /** Dashes along the middle, `dash` pixels long with `gap` pixels between them. */
    stripe?: { color: string; width?: number; dash?: number; gap?: number };
  };
  /** Every event has a dot that is filled in, or each card has a ring, a diamond or a pin. */
  dots?: 'solid' | 'ring' | 'diamond' | 'pin';
  /** The edge of the panels and of the floating bar. `"double"` adds a second line inside it. */
  frame?: 'single' | 'double';
  /** What goes with the name of the group that is open. */
  heading?: {
    /** The address of an image, for above the name. */
    image?: string;
  };
  /** How the cards for whole eras look: like other cards, or straight on the background when the
   * timeline goes from top to bottom. From left to right, lines to other cards can cross them. */
  groups?: 'card' | 'plain';
  /** The strip that shows the whole timeline: a bar for each date, or one filled shape. */
  overview?: 'bars' | 'area';
  /** Tells the browser that the background is dark, for its own lists and scroll bars. */
  dark?: boolean;
  /** CSS font families, such as "Georgia, serif". The page has to load any web fonts. */
  fonts?: {
    body?: string;
    /** For titles. The same as `body` if it is left out. */
    title?: string;
    /** How bold titles are, from 1 to 1000, for a font that isn't made in bold. */
    titleWeight?: number;
    /** For the big names: of an open group, a whole era, a pane. The same as `title` without it. */
    heading?: string;
    /** For dates. The same as `body` if it is left out. */
    dates?: string;
  };
  /** The size and shape of the cards, in pixels. */
  cards?: {
    width?: number;
    height?: number;
    /** The least space between two cards. */
    gap?: number;
    /** How round the corners are. */
    corners?: number;
    /** Where a card has the colour of its event: in a bar inside its "side", or along its "top". */
    color?: 'side' | 'top';
  };
  buttons?: {
    /** How round the corners of buttons and fields are, in pixels. They are 44 pixels high. */
    corners?: number;
    /** Puts the main buttons on a bar of their own, with space around it. */
    floating?: boolean;
    /** The colours of that bar. */
    background?: string;
    text?: string;
  };
  /** By tag id. These win over the timeline's own colours and icons. */
  tags?: Record<string, Style>;
  /** By event id. */
  events?: Record<
    string,
    Style & {
      /** The address of an image for its card. The details have it too, if there are no photos. */
      image?: string;
    }
  >;
  /** By era id. */
  eras?: Record<
    string,
    Style & {
      /** The address of an image for the card for the whole era. It is wider than the icon. */
      image?: string;
    }
  >;
}

/** Bends the line, as the theme says. */
export interface Wave {
  size: number;
  length: number;
}

/** Dashes along the middle of the line. */
export interface Stripe {
  width: number;
  dash: number;
  gap: number;
}

export interface CardSize {
  width: number;
  height: number;
  gap: number;
}

const COLORS = [
  'background',
  'surface',
  'text',
  'muted',
  'line',
  'accent',
  'match',
  'overview',
] as const;
const PROPERTIES = [
  ...COLORS,
  ...[
    'font',
    'title-font',
    'title-weight',
    'heading-font',
    'date-font',
    'corners',
    'button-corners',
    'image',
    'line-color',
    'line-edge',
    'stripe',
  ],
  ...['bar', 'bar-text'],
].map((name) => `--cg-${name}`);
/** Classes that change the shape of something, instead of a colour or a size. */
const SHAPES = [
  'cg-textured',
  'cg-rings',
  'cg-diamonds',
  'cg-pins',
  'cg-top-colors',
  'cg-plain-groups',
  'cg-floating',
  'cg-double',
];
const DEFAULT_LINE = 2;
const DEFAULT_CARD: CardSize = { width: 200, height: 66, gap: 10 };
/** Smaller cards can't hold a title and a date, and bigger ones don't fit on a phone. */
const LIMITS = { width: [80, 400], height: [44, 200], gap: [2, 60], corners: [0, 40] } as const;

/** Returns a colour if the browser understands it, so that a mistake falls back to the default. */
function readColor(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  // Outside a browser there is no way to check.
  if (typeof CSS === 'undefined' || !CSS.supports) return value;
  return CSS.supports('color', value) ? value : null;
}

const readIcon = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null);

/** Looks up an entry without finding what every object has, such as "constructor". */
const own = <T>(entries: Record<string, T> | undefined, id: string): T | undefined =>
  entries && Object.hasOwn(entries, id) ? entries[id] : undefined;

/** A colour and an icon, once the theme and the data have been taken into account. */
export interface Mark {
  color: string | null;
  icon: string | null;
}

/** Works out how everything looks, from the theme first and then from the timeline's own data. */
export class Look {
  readonly card: CardSize;
  /** The thickness of the line, in pixels. */
  readonly line: number;
  /** Without bends, `size` is 0 and `length` is how often the stripe repeats. */
  readonly wave: Wave | null;
  readonly stripe: Stripe | null;
  readonly heading: string | null;
  readonly area: boolean;
  /** Whether each card has a mark on the line, instead of each event. */
  readonly rings: boolean;
  /** Whether whole eras go straight on the background, where the direction allows it. */
  readonly plain: boolean;
  /** How far along the screen the bends in the line have moved, in pixels. */
  phase = 0;
  private seen = { left: 0, scale: 0 };
  private readonly tags: Map<string, Mark>;
  private readonly events = new Map<TimelineEvent, Mark>();

  constructor(
    model: TimelineModel,
    private readonly theme: Theme = {},
  ) {
    const { cards } = theme;
    for (const [name, [least, most]] of Object.entries(LIMITS)) {
      const value = cards?.[name as keyof typeof LIMITS];
      if (value === undefined) continue;
      checkRange(`cards.${name}`, value, least, most);
    }
    const round = theme.buttons?.corners;
    if (round !== undefined) checkRange('buttons.corners', round, ...LIMITS.corners);
    const { width = DEFAULT_LINE, wave, stripe } = theme.line ?? {};
    checkRange('line.width', width, 1, 16);
    if (wave) {
      checkRange('line.wave.size', wave.size, 0, 12);
      checkRange('line.wave.length', wave.length, 80, 2000);
    }
    this.line = width;
    this.stripe = stripe ? { width: 1, dash: 7, gap: 6, ...stripe } : null;
    if (this.stripe) {
      checkRange('line.stripe.width', this.stripe.width, 0.5, 16);
      checkRange('line.stripe.dash', this.stripe.dash, 1, 200);
      checkRange('line.stripe.gap', this.stripe.gap, 0, 200);
    }
    this.wave =
      wave ?? (this.stripe ? { size: 0, length: this.stripe.dash + this.stripe.gap } : null);
    this.heading = readIcon(theme.heading?.image);
    this.area = theme.overview === 'area';
    this.rings = theme.dots !== undefined && theme.dots !== 'solid';
    this.plain = theme.groups === 'plain';
    this.card = {
      width: cards?.width ?? DEFAULT_CARD.width,
      height: cards?.height ?? DEFAULT_CARD.height,
      gap: cards?.gap ?? DEFAULT_CARD.gap,
    };
    this.tags = new Map(
      model.tags.map(({ id, color, icon }) => {
        const style = own(theme.tags, id);
        return [
          id,
          {
            color: readColor(style?.color) ?? readColor(color),
            icon: readIcon(style?.icon) ?? readIcon(icon),
          },
        ];
      }),
    );
  }

  /** Puts the theme's colours, fonts and shapes on the timeline's outer element. */
  apply(root: HTMLElement): void {
    const { colors, fonts, cards, buttons, dark } = this.theme;
    removeTheme(root);
    const set = (name: string, value: string | null | undefined) => {
      if (value) root.style.setProperty(`--cg-${name}`, value);
    };
    for (const name of COLORS) set(name, readColor(colors?.[name]));
    set('font', fonts?.body);
    set('title-font', fonts?.title);
    set('heading-font', fonts?.heading);
    set('date-font', fonts?.dates);
    if (fonts?.titleWeight !== undefined) {
      checkRange('fonts.titleWeight', fonts.titleWeight, 1, 1000);
      set('title-weight', String(fonts.titleWeight));
    }
    if (cards?.corners !== undefined) set('corners', `${cards.corners}px`);
    if (buttons?.corners !== undefined) set('button-corners', `${buttons.corners}px`);
    set('image', this.theme.background);
    set('line-color', readColor(this.theme.line?.color));
    set('line-edge', readColor(this.theme.line?.edge));
    set('stripe', readColor(this.theme.line?.stripe?.color));
    set('bar', readColor(buttons?.background));
    set('bar-text', readColor(buttons?.text));
    const { background, dots, frame, groups } = this.theme;
    const shapes = [
      Boolean(background),
      dots === 'ring',
      dots === 'diamond',
      dots === 'pin',
      cards?.color === 'top',
      groups === 'plain',
      buttons?.floating,
      frame === 'double',
    ];
    SHAPES.forEach((name, i) => root.classList.toggle(name, shapes[i] === true));
    root.style.colorScheme = dark === undefined ? '' : dark ? 'dark' : 'light';
  }

  tag(id: string): Mark {
    return this.tags.get(id) ?? { color: null, icon: null };
  }

  /** An event's own colour and icon, or those of its first tag that has one. */
  event(event: TimelineEvent): Mark {
    let mark = this.events.get(event);
    if (!mark) {
      const { definition, id, tags } = event;
      const style = own(this.theme.events, id);
      const fromTags = (part: keyof Mark) =>
        tags.map((tag) => this.tag(tag)[part]).find((value) => value !== null) ?? null;
      mark = {
        color: readColor(style?.color) ?? readColor(definition.color) ?? fromTags('color'),
        icon: readIcon(style?.icon) ?? readIcon(definition.icon) ?? fromTags('icon'),
      };
      this.events.set(event, mark);
    }
    return mark;
  }

  /** The colour that some events share, or null if they differ. */
  shared(events: readonly TimelineEvent[]): string | null {
    const color = this.event(events[0]!).color;
    return events.every((event) => this.event(event).color === color) ? color : null;
  }

  /** An event's own image from the theme, instead of its first photo. */
  image(event: TimelineEvent): string | null {
    return readIcon(own(this.theme.events, event.id)?.image);
  }

  /** What goes on the card for a whole era. */
  eraMark(id: string | null): Mark & { image: string | null } {
    const style = id === null ? undefined : own(this.theme.eras, id);
    const image = readIcon(style?.image);
    return { color: readColor(style?.color), icon: readIcon(style?.icon), image };
  }

  /** Moves the bends in the line along with everything else, but leaves them alone during a zoom. */
  follow(left: number, scale: number): void {
    const { wave, seen } = this;
    if (!wave) return;
    if (scale === seen.scale) this.phase = (this.phase + left - seen.left) % wave.length;
    this.seen = { left, scale };
  }

  /** How far the line is from its place, at a distance along the screen. */
  bend(along: number): number {
    const { wave } = this;
    return wave ? wave.size * Math.sin(((along + this.phase) / wave.length) * 2 * Math.PI) : 0;
  }

  /** An era's colour. Null means the default, which depends on its place in the order. */
  era(era: TimelineEra, index: number): string | null {
    const turns = this.theme.colors?.eras;
    return (
      readColor(own(this.theme.eras, era.id)?.color) ??
      readColor(era.definition.color) ??
      (turns?.length ? readColor(turns[index % turns.length]) : null)
    );
  }
}

/** Takes away whatever a theme put on the timeline's outer element. */
export function removeTheme(root: HTMLElement): void {
  for (const property of PROPERTIES) root.style.removeProperty(property);
  root.classList.remove(...SHAPES);
  root.style.colorScheme = '';
}

function checkRange(name: string, value: unknown, least: number, most: number) {
  if (typeof value !== 'number' || !(value >= least && value <= most)) {
    throw new RangeError(`The theme's ${name} must be from ${least} to ${most}.`);
  }
}

/** Gives an element a colour of its own, or takes it away. */
export function paint(node: HTMLElement | SVGElement, color: string | null, name = '--cg-color') {
  if (node.style.getPropertyValue(name) === (color ?? '')) return;
  if (color) node.style.setProperty(name, color);
  else node.style.removeProperty(name);
}

export const isImage = (icon: string): boolean =>
  /^(https?:|data:image\/|blob:|\.{0,2}\/)|\.(svg|png|webp|avif|gif|jpe?g)$/i.test(icon);

/** Shows an icon in an element that is only for that. It is decoration, so it has no text. */
export function setIcon(holder: HTMLElement, value: string | null): void {
  holder.hidden = value === null;
  holder.replaceChildren();
  if (value === null) return;
  if (!isImage(value)) {
    holder.textContent = value;
    return;
  }
  const url = safeUrl(value, holder.ownerDocument, 'image');
  if (url === null) {
    holder.hidden = true;
    return;
  }
  const image = add(holder, 'img');
  image.alt = '';
  image.draggable = false;
  image.src = url;
}

/** Adds the colour and icon of a tag, to go in front of its name. */
export function addMark(parent: Element, { color, icon }: Mark): void {
  if (color) paint(add(parent, 'span', 'cg-swatch'), color);
  if (icon) {
    const holder = add(parent, 'span', 'cg-mark');
    holder.setAttribute('aria-hidden', 'true');
    setIcon(holder, icon);
  }
}
