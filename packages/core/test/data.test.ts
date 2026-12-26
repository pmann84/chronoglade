import { describe, expect, it } from 'vitest';
import apollo from '../../../apps/demo/src/data/apollo-11.json';
import middleEarth from '../../../apps/demo/src/data/middle-earth.json';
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
    expect(events[0]).toMatchObject({ dateLabel: 'c. 2570 BC' });
    expect(events[0]!.end).toBeGreaterThan(events[0]!.start);
    expect(events[1]).toMatchObject({ dateLabel: '1332 BC – 1323 BC' });
  });

  it('keeps undated events apart, and checks what they point to', () => {
    const events = [
      { title: 'Music', position: 'start' as const },
      { title: 'Lamps', position: { before: 'trees' } },
      { title: 'Trees', id: 'trees', date: '1' },
    ];
    expect(parseTimeline({ title: 'T', events }).undated.map((e) => e.title)).toEqual([
      'Music',
      'Lamps',
    ]);
    expect(problemsIn({ title: 'T', events: events.slice(0, 2) })).toEqual(['events[1].position']);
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

  it('warns about fields it does not know', () => {
    const event = { title: 'A', date: '1944', sumary: 'typo' };
    expect(parseTimeline({ title: 'T', events: [event] }).warnings[0]!.path).toBe(
      'events[0].sumary',
    );
  });

  it('accepts the demo data without warnings', () => {
    for (const data of [middleEarth, apollo] as TimelineDefinition[]) {
      expect(parseTimeline(data).warnings).toEqual([]);
    }
  });
});
