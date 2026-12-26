import {
  Timeline,
  type Components,
  type Direction,
  type Theme,
  type TimelineDefinition,
} from 'chronoglade-react';
import { useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import egypt from './data/ancient-egypt.json';
import apollo from './data/apollo-11.json';
import middleEarth from './data/middle-earth.json';
import { stressTest } from './data/stress-test';
import { MissionCard } from './mission-card';
import lapis from './themes/lapis.json';
import night from './themes/night.json';
import parchment from './themes/parchment.json';

/** The first one is the theme that comes with the library. */
const themes: { id: string; label: string; theme: Theme }[] = [
  { id: 'glade', label: 'Glade', theme: {} },
  { id: 'parchment', label: 'Parchment', theme: parchment },
  { id: 'lapis', label: 'Lapis', theme: lapis },
  { id: 'night', label: 'Night', theme: night },
];

const timelines: {
  id: string;
  label: string;
  data: TimelineDefinition;
  theme: string;
  components?: Components;
}[] = [
  { id: 'middle-earth', label: 'Middle-earth', data: middleEarth, theme: 'parchment' },
  { id: 'ancient-egypt', label: 'Ancient Egypt', data: egypt, theme: 'lapis' },
  {
    id: 'apollo-11',
    label: 'Apollo 11',
    data: apollo,
    theme: 'night',
    components: { card: MissionCard },
  },
  {
    id: 'stress-test',
    label: 'Stress test (10,000 events)',
    data: stressTest(10_000),
    theme: 'glade',
  },
];

const portrait = window.matchMedia('(orientation: portrait)');

function watchPortrait(onChange: () => void) {
  portrait.addEventListener('change', onChange);
  return () => portrait.removeEventListener('change', onChange);
}

/** Gives the rest of the page the colours of the timeline's theme. */
function pageStyle({ colors = {}, dark }: Theme): CSSProperties {
  return {
    colorScheme: dark ? 'dark' : 'light',
    '--page': colors.background,
    '--surface': colors.surface,
    '--text': colors.text,
    '--line': colors.line,
  } as CSSProperties;
}

export function App() {
  const [timeline, setTimeline] = useState(timelines[0]!);
  const [chosen, setChosen] = useState<Direction | null>(null);
  // Each timeline has its own theme until someone picks one.
  const [chosenTheme, setChosenTheme] = useState<string | null>(null);
  const { id: themeId, theme } = themes.find((t) => t.id === (chosenTheme ?? timeline.theme))!;
  // On a phone the choices are folded away behind a button. Wider screens always show them.
  const [choosing, setChoosing] = useState(false);
  const chooser = useRef<HTMLButtonElement>(null);
  const fold = () => {
    if (!choosing) return;
    setChoosing(false);
    // The list that was in use is about to disappear.
    chooser.current?.focus();
  };
  const isPortrait = useSyncExternalStore(watchPortrait, () => portrait.matches);
  // Follows the screen until someone picks a direction.
  const direction = chosen ?? (isPortrait ? 'vertical' : 'horizontal');

  return (
    <div className="app" style={pageStyle(theme)}>
      <header
        onKeyDown={(e) => {
          if (e.key === 'Escape') fold();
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
              value={direction}
              onChange={(e) => {
                setChosen(e.target.value as Direction);
                fold();
              }}
            >
              <option value="horizontal">Left to right</option>
              <option value="vertical">Top to bottom</option>
            </select>
          </label>
          <label>
            Theme
            <select
              value={themeId}
              onChange={(e) => {
                setChosenTheme(e.target.value);
                fold();
              }}
            >
              {themes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <main onPointerDownCapture={() => setChoosing(false)}>
        <Timeline
          key={timeline.id}
          data={timeline.data}
          theme={theme}
          components={timeline.components}
          direction={direction}
        />
      </main>
    </div>
  );
}
