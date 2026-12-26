import {
  Timeline,
  type Direction,
  type TimelineDefinition,
  type TimelineEvent,
} from 'chronoglade-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import apollo from './data/apollo-11.json';
import middleEarth from './data/middle-earth.json';
import { stressTest } from './data/stress-test';

const timelines: { id: string; label: string; data: TimelineDefinition }[] = [
  { id: 'middle-earth', label: 'Middle-earth', data: middleEarth },
  { id: 'apollo-11', label: 'Apollo 11', data: apollo },
  { id: 'stress-test', label: 'Stress test (10,000 events)', data: stressTest(10_000) },
];

const portrait = window.matchMedia('(orientation: portrait)');

function watchPortrait(onChange: () => void) {
  portrait.addEventListener('change', onChange);
  return () => portrait.removeEventListener('change', onChange);
}

export function App() {
  const [timeline, setTimeline] = useState(timelines[0]!);
  const [chosen, setChosen] = useState<Direction | null>(null);
  const [opened, setOpened] = useState<TimelineEvent | null>(null);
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
    <div className="app">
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
                setOpened(null);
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
        </div>
      </header>
      <main onPointerDownCapture={() => setChoosing(false)}>
        <Timeline
          key={timeline.id}
          data={timeline.data}
          direction={direction}
          onEventOpen={setOpened}
        />
      </main>
      <footer aria-live="polite">
        {opened ? (
          <>
            <strong>{opened.title}</strong> ({opened.dateLabel}). {opened.definition.summary}
          </>
        ) : (
          'Drag to move, scroll or pinch to zoom, and tap an event to open it.'
        )}
      </footer>
    </div>
  );
}
