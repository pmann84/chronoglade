import {
  Timeline,
  type Components,
  type Direction,
  type Display,
  type LayoutChoice,
  type Theme,
  type TimelineDefinition,
} from 'chronoglade-react';
import { useEffect, useRef, useState, type ComponentRef, type CSSProperties } from 'react';
import egypt from './data/ancient-egypt.json';
import apollo from './data/apollo-11.json';
import middleEarth from './data/middle-earth.json';
import worldWar2 from './data/world-war-2.json';
import { stressTest } from './data/stress-test';
import { layouts as egyptLayouts } from './egypt/layouts';
import { egypt as egyptTheme } from './egypt/theme';
import { layouts as middleEarthLayouts } from './middle-earth/layouts';
import { middleEarth as middleEarthTheme } from './middle-earth/theme';
import { MissionCard } from './mission-card';
import night from './themes/night.json';
import { layouts as warLayouts } from './war/layouts';
import { war as warTheme } from './war/theme';

/** The demo opens on the first one. */
const timelines: {
  id: string;
  label: string;
  data: TimelineDefinition;
  theme: Theme;
  layouts?: readonly LayoutChoice[];
  display?: Display;
  quickFilter?: string;
  components?: Components;
}[] = [
  {
    id: 'ancient-egypt',
    label: 'Ancient Egypt',
    data: egypt,
    theme: egyptTheme,
    layouts: egyptLayouts,
  },
  {
    id: 'middle-earth',
    label: 'Middle-earth',
    data: middleEarth,
    theme: middleEarthTheme,
    layouts: middleEarthLayouts,
  },
  {
    id: 'world-war-2',
    label: 'World War 2',
    data: worldWar2,
    theme: warTheme,
    layouts: warLayouts,
    quickFilter: 'theatre',
  },
  {
    id: 'apollo-11',
    label: 'Apollo 11',
    data: apollo,
    theme: night,
    components: { card: MissionCard },
  },
  {
    id: 'stress-test',
    label: 'Stress test (10,000 events)',
    data: stressTest(10_000),
    theme: {},
  },
];

const views: readonly { id: Display; label: string }[] = [
  { id: 'groups', label: 'Periods' },
  { id: 'events', label: 'Events' },
];

/** For timelines without layouts of their own. */
const usual: readonly LayoutChoice[] = [
  { when: { maxWidth: 480 }, direction: 'vertical' },
  { when: { shape: 'tall' }, direction: 'vertical' },
];

/** Gives the rest of the page the colours of the timeline's theme. */
function pageStyle({ background, buttons, colors = {}, dark, fonts = {} }: Theme): CSSProperties {
  return {
    colorScheme: dark ? 'dark' : 'light',
    '--page': colors.background,
    '--picture': background,
    '--title-font': fonts.heading ?? fonts.title,
    '--title-weight': fonts.heading ? 400 : fonts.titleWeight,
    fontFamily: fonts.body,
    '--surface': colors.surface,
    '--text': colors.text,
    '--line': colors.line,
    '--corners': buttons?.corners === undefined ? undefined : `${buttons.corners}px`,
  } as CSSProperties;
}

export function App() {
  const [timeline, setTimeline] = useState(timelines[0]!);
  const [chosen, setChosen] = useState<Direction | null>(null);
  const { theme } = timeline;
  // On a phone the choices are folded away behind a button. Wider screens always show them.
  const [choosing, setChoosing] = useState(false);
  const chooser = useRef<HTMLButtonElement>(null);
  const fold = () => {
    if (!choosing) return;
    setChoosing(false);
    // The list that was in use is about to disappear.
    chooser.current?.focus();
  };
  // Shows the timeline partway down a page of text, instead of filling the screen.
  const [inPage, setInPage] = useState(false);
  // Follows the screen until someone picks a direction. Pages scroll up and down, so a timeline
  // in one goes left to right.
  const direction = chosen ?? (inPage ? 'horizontal' : undefined);
  const layouts = (timeline.layouts ?? usual).map((layout) =>
    direction ? { ...layout, direction } : layout,
  );
  // Carries over to the next timeline.
  const [reading, setReading] = useState(false);
  // The page has its own switch beside the title. In a page, the timeline shows the one it has.
  const handle = useRef<ComponentRef<typeof Timeline>>(null);
  const [display, setDisplay] = useState<Display>('groups');
  // The layout can choose one before anyone else does.
  useEffect(() => {
    if (handle.current) setDisplay(handle.current.state.display);
  }, [timeline]);
  const hasSwitch = !inPage && !reading && (timeline.data.eras?.length ?? 0) > 0;
  const view = (
    <Timeline
      key={timeline.id}
      ref={handle}
      data={timeline.data}
      theme={theme}
      components={timeline.components}
      direction={direction}
      layouts={inPage ? undefined : layouts}
      display={timeline.display}
      quickFilter={timeline.quickFilter}
      embedded={inPage}
      reading={reading}
      controls={{ display: inPage }}
      onStateChange={(state) => {
        setReading(state.reading);
        setDisplay(state.display);
      }}
    />
  );

  return (
    <div className={inPage ? 'app in-page' : 'app'} style={pageStyle(theme)}>
      <header
        onKeyDown={(e) => {
          if (e.key === 'Escape') fold();
        }}
        onBlur={(e) => {
          // The open choices would cover whatever has the focus next.
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setChoosing(false);
        }}
      >
        <h1>Chronoglade</h1>
        <button
          ref={chooser}
          type="button"
          className="chooser"
          aria-expanded={choosing}
          aria-controls="choices"
          onClick={() => setChoosing(!choosing)}
        >
          <span>{timeline.label}</span>
        </button>
        {hasSwitch && (
          <div className="switch" role="group" aria-label="Show">
            {views.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === display}
                onClick={() => handle.current?.setDisplay(id)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div id="choices" className={choosing ? 'open' : undefined}>
          <label>
            Timeline
            <select
              value={timeline.id}
              onChange={(e) => {
                setTimeline(timelines.find((t) => t.id === e.target.value)!);
                fold();
              }}
            >
              {timelines.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Direction
            <select
              value={chosen ?? 'auto'}
              onChange={(e) => {
                const { value } = e.target;
                setChosen(value === 'auto' ? null : (value as Direction));
                fold();
              }}
            >
              <option value="auto">To suit the screen</option>
              <option value="horizontal">Left to right</option>
              <option value="vertical">Top to bottom</option>
            </select>
          </label>
          <label>
            Layout
            <select
              value={inPage ? 'page' : 'screen'}
              onChange={(e) => {
                setInPage(e.target.value === 'page');
                fold();
              }}
            >
              <option value="screen">Whole screen</option>
              <option value="page">In a page</option>
            </select>
          </label>
        </div>
      </header>
      <main onPointerDownCapture={() => setChoosing(false)}>
        {inPage ? (
          <article>
            <h2>A timeline in a page</h2>
            <p>
              This is how a timeline fits into an article. Scroll down with a finger or the mouse
              wheel, and the page keeps moving when you pass over the timeline.
            </p>
            <p>
              To move along the timeline, drag or swipe it sideways. To zoom, pinch it, use the
              buttons, or hold Ctrl (Cmd on a Mac) and turn the mouse wheel.
            </p>
            <div className="frame">{view}</div>
            <h2>After the timeline</h2>
            <p>
              The app decides how tall the timeline is, and the text carries on underneath. A page
              can have more than one.
            </p>
            <p>
              You can still open events, search and filter. All of it stays inside the frame, so the
              rest of the page doesn’t move.
            </p>
            <p>
              Try the other timelines from the list at the top. The page takes its colours from each
              one’s theme, too.
            </p>
          </article>
        ) : (
          view
        )}
      </main>
    </div>
  );
}
