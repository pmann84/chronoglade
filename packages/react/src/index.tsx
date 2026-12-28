import {
  createTimeline,
  type CardProps,
  type Components as CoreComponents,
  type DetailsProps,
  type EraProps,
  type MergedCardProps,
  type Render,
  type Timeline as CoreTimeline,
  type TimelineOptions,
} from 'chronoglade';
import {
  createElement,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type CSSProperties,
  type ReactPortal,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';

/**
 * Your own components, in place of the built-in ones. Define them outside the
 * component that shows the timeline, because a new one replaces every card.
 */
export interface Components {
  card?: ComponentType<CardProps>;
  mergedCard?: ComponentType<MergedCardProps>;
  era?: ComponentType<EraProps>;
  details?: ComponentType<DetailsProps>;
}

export interface TimelineProps extends Omit<TimelineOptions, 'components'> {
  components?: Components;
  className?: string;
  style?: CSSProperties;
  /** Gives access to commands such as `zoomBy`, `showRange` and `select`. */
  ref?: Ref<CoreTimeline>;
}

/**
 * Shows a timeline. It fills its parent, which decides the height.
 *
 * Pass the same `data` and `theme` objects between renders unless they have
 * changed, because a new object is read from scratch.
 */
export function Timeline({ className, style, ref, components, ...options }: TimelineProps) {
  const container = useRef<HTMLDivElement>(null);
  const timeline = useRef<CoreTimeline | null>(null);
  const {
    data,
    theme,
    direction,
    layouts,
    details: place,
    detailsWidth,
    cards,
    splitBy,
    trackNames,
    quickFilter,
    display,
    eventsOnSearch,
    controls,
    embedded,
    input,
    reading,
  } = options;
  const { drag, pinch, wheel, keyboard } = input ?? {};
  const {
    zoom,
    search,
    options: choices,
    tracks,
    overview,
    details,
    display: displaySwitch,
    reading: readingSwitch,
  } = controls ?? {};

  // Often written in place, so what it says decides whether it has changed.
  const layoutKey = JSON.stringify(layouts);

  // The timeline makes the elements, and these portals fill them. That way the
  // components are part of this tree, and can use its context.
  const [portals] = useState(() => new Portals());
  const drawn = useSyncExternalStore(portals.subscribe, portals.list, portals.list);
  const { card, mergedCard, era, details: detailsBody } = components ?? {};

  // The timeline keeps the first callbacks it is given, and these pass each call to the latest ones.
  const callbacks = useRef(options);
  useLayoutEffect(() => {
    callbacks.current = options;
  });

  useLayoutEffect(() => {
    const created = createTimeline(container.current!, {
      ...callbacks.current,
      onEventOpen: (event) => callbacks.current.onEventOpen?.(event),
      onViewChange: (view) => callbacks.current.onViewChange?.(view),
      onStateChange: (state) => callbacks.current.onStateChange?.(state),
    });
    timeline.current = created;
    return () => {
      created.destroy();
      timeline.current = null;
    };
  }, []);

  // Before the browser paints, so that the built-in cards never show first.
  useLayoutEffect(() => {
    const own: CoreComponents = {
      card: card && portals.render(card),
      mergedCard: mergedCard && portals.render(mergedCard),
      era: era && portals.render(era),
      details: detailsBody && portals.render(detailsBody),
    };
    timeline.current?.update({ components: own });
  }, [portals, card, mergedCard, era, detailsBody]);

  useEffect(() => {
    timeline.current?.update({
      data,
      theme,
      direction,
      layouts: callbacks.current.layouts,
      details: place,
      detailsWidth,
      cards,
      splitBy,
      trackNames,
      quickFilter,
      display,
      eventsOnSearch,
      embedded,
      reading,
      input: { drag, pinch, wheel, keyboard },
      controls: {
        zoom,
        search,
        options: choices,
        tracks,
        overview,
        details,
        display: displaySwitch,
        reading: readingSwitch,
      },
    });
    // Each part on its own, so that writing `controls={{ ... }}` in place doesn't count as a change.
  }, [
    data,
    theme,
    direction,
    layoutKey,
    place,
    detailsWidth,
    cards,
    splitBy,
    trackNames,
    quickFilter,
    display,
    eventsOnSearch,
    embedded,
    drag,
    pinch,
    wheel,
    keyboard,
    zoom,
    search,
    choices,
    tracks,
    overview,
    details,
    reading,
    displaySwitch,
    readingSwitch,
  ]);

  useImperativeHandle(ref, () => timeline.current!, []);

  return (
    <>
      <div ref={container} className={className} style={{ height: '100%', ...style }} />
      {drawn}
    </>
  );
}

/** Keeps a list of what to draw in which of the timeline's elements. */
class Portals {
  private readonly items = new Map<HTMLElement, ReactPortal>();
  private readonly keys = new WeakMap<HTMLElement, string>();
  private readonly listeners = new Set<() => void>();
  private snapshot: ReactPortal[] = [];
  private count = 0;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  readonly list = () => this.snapshot;

  render<Props extends object>(component: ComponentType<Props>): Render<Props> {
    return (element, props) => {
      let key = this.keys.get(element);
      if (!key) this.keys.set(element, (key = String(this.count++)));
      this.items.set(element, createPortal(createElement(component, props), element, key));
      this.changed();
      return () => {
        this.items.delete(element);
        this.changed();
      };
    };
  }

  private changed() {
    this.snapshot = [...this.items.values()];
    for (const listener of this.listeners) listener();
  }
}

export type * from 'chronoglade';
