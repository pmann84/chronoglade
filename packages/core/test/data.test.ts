import { describe, expect, it } from 'vitest';
import apollo from '../../../apps/demo/src/data/apollo-11.json';
import egypt from '../../../apps/demo/src/data/ancient-egypt.json';
import middleEarth from '../../../apps/demo/src/data/middle-earth.json';
import worldWar2 from '../../../apps/demo/src/data/world-war-2.json';
import { parseTimeline, TimelineDataError, type TimelineDefinition } from '../src/data';

function problemsIn(definition: unknown) {
  try {
    parseTimeline(definition as TimelineDefinition);
  } catch (error) {
    if (error instanceof TimelineDataError) return error.problems.map((p) => p.path);
    throw error;
  }
  return [];
}

describe('parseTimeline', () => {
  it('needs only titles and dates', () => {
    const model = parseTimeline({
      title: 'War',
      events: [
        { title: 'Second', date: '1945' },
        { title: 'First', date: '1944-06-06' },
      ],
    });
    expect(model.events.map((e) => [e.title, e.dateLabel])).toEqual([
      ['First', '6 June 1944'],
      ['Second', '1945'],
    ]);
    expect(model.warnings).toEqual([]);
  });

  it('reads spans and imprecise dates', () => {
    const { events } = parseTimeline({
      title: 'Egypt',
      events: [
        { title: 'Pyramid', date: { earliest: '2580 BC', latest: '2560 BC', label: 'c. 2570 BC' } },
        { title: 'Reign', date: '1332 BC', end: '1323 BC' },
      ],
    });
    expect(events[0]).toMatchObject({ dateLabel: 'c. 2570 BC', span: false });
    expect(events[0]!.end).toBeGreaterThan(events[0]!.start);
    expect(events[0]!.at).toBe((events[0]!.start + events[0]!.end) / 2);
    expect(events[1]).toMatchObject({ dateLabel: '1332 BC – 1323 BC', span: true });
  });

  it('only shortens time that is empty', () => {
    const events = [
      { title: 'A', date: '1' },
      { title: 'B', date: '500' },
      { title: 'C', date: '1000', end: '1500' },
    ];
    const gaps = (...pairs: [string, string][]) =>
      problemsIn({ title: 'T', events, gaps: pairs.map(([start, end]) => ({ start, end })) });
    // The dates at each end are outside the gap, and a span can cross one.
    expect(gaps(['1', '500'], ['500', '1000'], ['1100', '1400'])).toEqual([]);
    expect(gaps(['1', '1000'])).toEqual(['gaps[0]']);
    expect(gaps(['500', '1'], ['1', '2'])).toEqual(['gaps[0]', 'gaps[1]']);
    expect(gaps(['1100', '1300'], ['1200', '1400'])).toEqual(['gaps[1]']);
    expect(gaps(['1', 'x'])).toEqual(['gaps[0].end']);
  });

  it('puts undated events in their places, even through other undated events', () => {
    const { events, stretches } = parseTimeline({
      title: 'T',
      events: [
        { title: 'Last', position: 'end' },
        { title: 'Before lamps', position: { before: 'lamps' } },
        { title: 'Lamps', id: 'lamps', position: { before: 'trees' } },
        { title: 'Sun', date: '3' },
        { title: 'Trees', id: 'trees', date: '2' },
        { title: 'After trees', position: { after: 'trees' } },
        { title: 'Music', position: 'start' },
        { title: 'After era', position: { after: 'age' } },
      ],
      eras: [{ title: 'Age', id: 'age', start: '1', end: '2' }],
    });
    expect(events.map((e) => e.title)).toEqual([
      ...['Music', 'Before lamps', 'Lamps', 'Trees', 'After trees', 'After era', 'Sun', 'Last'],
    ]);
    expect(events.map((e) => e.stretch)).toEqual([0, 1, 1, null, 2, 3, null, 4]);
    expect(stretches).toHaveLength(5);
  });

  it('refuses positions that lead nowhere', () => {
    expect(
      problemsIn({
        title: 'T',
        events: [
          { title: 'A', id: 'a', position: { after: 'b' } },
          { title: 'B', id: 'b', position: { after: 'a' } },
          { title: 'C', position: { after: 'missing' } },
          { title: 'D', position: { before: 'a', after: 'b' } },
          { title: 'E', position: 'middle' },
        ],
      }),
    ).toEqual([2, 3, 4, 0, 1].map((i) => `events[${i}].position`));
  });

  it('reports every problem at once, with its place', () => {
    expect(
      problemsIn({
        events: [
          { date: '1944' },
          { title: 'No date' },
          { title: 'Both', date: '1944', position: 'end' },
          { title: 'Backwards', date: '1945', end: '1944' },
          { title: 'A', id: 'same', date: '1944' },
          { title: 'B', id: 'same', date: '1944-02-31' },
          'text',
        ],
        view: { start: '1945', end: '1944' },
      }),
    ).toEqual([
      'title',
      'events[0].title',
      'events[1]',
      'events[2]',
      'events[3].end',
      'events[5].id',
      'events[5].date',
      'events[6]',
      'view.end',
    ]);
    expect(problemsIn(null)).toEqual(['']);
    expect(problemsIn({ title: 'T' })).toEqual(['events']);
  });

  it('refuses values of the wrong kind', () => {
    const event = { title: 'A', date: '1944' };
    const problems = (extra: object) => problemsIn({ title: 'T', events: [event], ...extra });
    expect(problems({ eras: 'Age' })).toEqual(['eras']);
    expect(problems({ calendar: 'gregorian' })).toEqual(['calendar']);
    expect(problems({ events: [{ title: 'A', date: 1944 }] })).toEqual(['events[0].date']);
    expect(problems({ calendar: { epochs: [] } })).toEqual(['calendar.epochs']);
    expect(problems({ view: 'all' })).toEqual(['view']);
    expect(problems({ eras: ['Age'], gaps: ['Gap'] })).toEqual(['eras[0]', 'gaps[0]']);
    expect(problems({ events: [{ ...event, tags: 'war', importance: 'high' }] })).toEqual([
      'events[0].tags',
      'events[0].importance',
    ]);
    const date = { earliest: '1945', latest: '1944' };
    expect(problems({ events: [{ title: 'A', date }] })).toEqual(['events[0].date']);
  });

  it('allows a view without any dated events', () => {
    const view = { start: '1900', end: '1950' };
    const events = [{ title: 'A', position: 'start' as const }];
    const model = parseTimeline({ title: 'T', events, view });
    expect(model.start).toBeLessThan(model.end);
  });

  it('warns about fields it does not know', () => {
    const event = { title: 'A', date: '1944', sumary: 'typo' };
    expect(parseTimeline({ title: 'T', events: [event] }).warnings[0]!.path).toBe(
      'events[0].sumary',
    );
  });

  it('accepts the demo data without warnings', () => {
    for (const data of [middleEarth, egypt, worldWar2, apollo] as TimelineDefinition[]) {
      expect(parseTimeline(data).warnings).toEqual([]);
    }
  });
});

it('gives events without an id one that nothing else uses', () => {
  const { events } = parseTimeline({
    title: 'Test',
    events: [
      { title: 'First', date: '1000', id: '#2' },
      { title: 'Second', date: '2000' },
    ],
  });
  expect(new Set(events.map((event) => event.id)).size).toBe(2);
});
