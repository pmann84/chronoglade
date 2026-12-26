import { createTimeline, type Timeline as CoreTimeline, type TimelineOptions } from 'chronoglade';
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type Ref,
} from 'react';

export interface TimelineProps extends TimelineOptions {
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
export function Timeline({ className, style, ref, ...options }: TimelineProps) {
  const container = useRef<HTMLDivElement>(null);
  const timeline = useRef<CoreTimeline | null>(null);
  const { data, theme, direction, controls } = options;
  const { zoom, search, options: choices, tracks, overview, details } = controls ?? {};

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

  useEffect(() => {
    timeline.current?.update({
      data,
      theme,
      direction,
      controls: { zoom, search, options: choices, tracks, overview, details },
    });
    // Each control on its own, so that writing `controls={{ ... }}` in place doesn't count as a change.
  }, [data, theme, direction, zoom, search, choices, tracks, overview, details]);

  useImperativeHandle(ref, () => timeline.current!, []);

  return <div ref={container} className={className} style={{ height: '100%', ...style }} />;
}

export type * from 'chronoglade';
