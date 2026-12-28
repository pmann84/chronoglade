import { describe, expect, it } from 'vitest';
import { customCalendar, realWorldCalendar, type CalendarDefinition } from '../src/calendar';

const DAY = 86_400;
const real = realWorldCalendar();

const ages: CalendarDefinition = {
  months: [
    { id: 'yule', name: 'Yule', days: 1, intercalary: true },
    { name: 'First', days: 30 },
    { name: 'Second', days: 30 },
  ],
  epochs: [
    { id: 'YT', years: 10, daysPerYear: 1000 },
    { id: 'SA', name: 'Second Age', years: 100 },
    { id: 'TA' },
  ],
};

function custom(definition: CalendarDefinition) {
  const problems: { path: string; message: string }[] = [];
  return { calendar: customCalendar(definition, problems), problems };
}

describe('real-world calendar', () => {
  // JavaScript's own dates are an independent check on the leap year arithmetic.
  it.each(['0001-01-01', '0004-02-29', '1600-02-29', '1900-03-01', '2000-02-29', '2026-12-31'])(
    'agrees with JavaScript about %s',
    (text) => {
      const epoch = Date.parse('0001-01-01T00:00:00Z') / 1000;
      const { start } = real.parse(text);
      expect(start).toBe(Date.parse(`${text}T00:00:00Z`) / 1000 - epoch);
      expect(real.parse(real.format(start, 'day').split(' ').at(-1)!).precision).toBe('year');
    },
  );

  it('goes straight from 1 BC to AD 1', () => {
    expect(real.parse('1 BC').end).toBe(real.parse('AD 1').start);
    expect(real.format(-1, 'day')).toBe('31 December 1 BC');
    expect(real.format(0, 'day')).toBe('1 January AD 1');
  });

  it('puts leap days in the right BC years', () => {
    expect(real.parse('5-02-29 BC').precision).toBe('day');
    expect(() => real.parse('4-02-29 BC')).toThrow('February has 28');
  });

  it('keeps the precision a date was written with', () => {
    const cases = {
      '2560 BC': 'year',
      '1944-06': 'month',
      '1944-06-06': 'day',
      '1969-07-20T20:17': 'minute',
      '1969-07-20T20:17:40Z': 'second',
    } as const;
    for (const [text, precision] of Object.entries(cases)) {
      expect(real.parse(text).precision).toBe(precision);
    }
    expect(real.format(real.parse('1969-07-20T20:17:40').start, 'second')).toBe(
      '20 July 1969, 20:17:40',
    );
  });

  it.each([
    ['1900-02-29', 'February has 28'],
    ['1944-13-01', 'no month "13"'],
    ['1944-06-06T24:00', "doesn't exist"],
    ['-2560', 'Write "2560 BC" instead'],
    ['0', 'no year 0'],
    ['6th June 1944', 'is not a date'],
    ['3019 TA', 'this calendar has BC, AD'],
    ['1944T10:00', 'no day'],
  ])('explains what is wrong with %s', (text, message) => {
    expect(() => real.parse(text)).toThrow(message);
  });
});

describe('custom calendars', () => {
  const { calendar } = custom(ages);

  it('joins epochs with different year lengths end to end', () => {
    expect(calendar!.parse('10 YT').end).toBe(10 * 1000 * DAY);
    expect(calendar!.parse('1 SA').start).toBe(10 * 1000 * DAY);
    expect(calendar!.parse('100 SA').end).toBe(calendar!.parse('1 TA').start);
  });

  it('reads and writes months and days outside the months', () => {
    const start = calendar!.parse('1 TA').start;
    expect(calendar!.parse('1-yule TA').start).toBe(start);
    expect(calendar!.parse('1-1-1 TA').start).toBe(start + DAY);
    expect(calendar!.parse('TA 1-2').start).toBe(start + 31 * DAY);
    expect(calendar!.format(start, 'day')).toBe('Yule 1 TA');
    expect(calendar!.format(start + 32 * DAY, 'day')).toBe('2 Second 1 TA');
    expect(calendar!.format(5 * DAY, 'day')).toBe('Day 6, 1 YT');
  });

  it('refuses years past the end of an epoch, and dates with no epoch', () => {
    expect(() => calendar!.parse('101 SA')).toThrow('outside SA');
    expect(() => calendar!.parse('5')).toThrow('needs one of YT, SA, TA');
    expect(() => calendar!.parse('5-1 YT')).toThrow('have no months');
  });

  it('describes a view that starts before the calendar does', () => {
    expect(calendar!.formatRange(-5000 * DAY, calendar!.parse('7 YT').start)).toBe('1 YT – 7 YT');
  });

  it('counts down to a year zero', () => {
    const { calendar: starWars } = custom({
      epochs: [
        { id: 'BBY', countsDown: true },
        { id: 'ABY', firstYear: 0 },
      ],
    });
    expect(starWars!.parse('1 BBY').end).toBe(starWars!.parse('0 ABY').start);
    expect(starWars!.format(-1, 'year')).toBe('1 BBY');
    expect(starWars!.format(0, 'year')).toBe('0 ABY');
  });

  it('lists every mistake in a definition', () => {
    const { calendar: broken, problems } = custom({
      hoursPerDay: 0,
      epochs: [{ id: 'A1' }, { id: 'B' }, { id: 'C', countsDown: true }],
    });
    expect(broken).toBeNull();
    expect(problems.map((p) => p.path)).toEqual([
      'hoursPerDay',
      'epochs[0].id',
      'epochs[1].years',
      'epochs[2].countsDown',
    ]);
  });

  it('lists mistakes in the months, and in epochs that repeat', () => {
    const paths = (definition: object) =>
      custom(definition as CalendarDefinition).problems.map((p) => p.path);
    const epochs = [{ id: 'TA' }];
    expect(paths({ epochs, months: 'First' })).toEqual(['months']);
    expect(paths({ epochs, months: [{ days: 30 }, { name: 'Second', days: 0 }] })).toEqual([
      'months[0].name',
      'months[1].days',
    ]);
    expect(paths({ epochs, months: [{ name: 'First', days: 30 }], daysPerYear: 30 })).toEqual([
      'daysPerYear',
    ]);
    expect(paths({})).toEqual(['epochs']);
    expect(paths({ epochs: [{ id: 'TA', years: 10 }, { id: 'ta' }] })).toEqual(['epochs[1].id']);
  });
});

describe('ranges', () => {
  const range = (from: string, to: string, finest?: 'month') =>
    real.formatRange(real.parse(from).start, real.parse(to).start, finest);

  it('says what both ends share only once', () => {
    expect(range('1944-06', '1944-12')).toBe('June – December 1944');
    expect(range('1944-06', '1945-08')).toBe('June 1944 – August 1945');
    expect(range('1944-06-06', '1944-06-20')).toBe('6 June – 20 June 1944');
    expect(range('1969-07-20T20:05', '1969-07-20T21:10')).toBe('20 July 1969, 20:05 – 21:10');
    expect(range('10 BC', '10')).toBe('10 BC – AD 10');
  });

  it('is no more precise than it is asked to be', () => {
    expect(range('1944-06', '1944-06-03', 'month')).toBe('June 1944');
  });
});

describe('short ranges', () => {
  const short = (from: string, to: string, finest?: 'month' | 'day', bare?: boolean) =>
    real.formatShort(real.parse(from).start, real.parse(to).start, finest, bare);

  it('are only as precise as their length asks for', () => {
    expect(short('1937-07-07', '1945-09-02')).toBe('1937 – 1945');
    expect(short('1942-06', '1943-12')).toBe('Jun 1942 – Dec 1943');
    expect(short('1942-01', '1942-12')).toBe('Jan – Dec 1942');
    expect(short('1942-01-20', '1942-04-18')).toBe('20 Jan – 18 Apr 1942');
    expect(short('1942-12-20', '1943-01-08')).toBe('20 Dec 1942 – 8 Jan 1943');
    expect(short('1969-07-16', '1969-07-24')).toBe('16 – 24 Jul 1969');
    expect(short('1969-07-20T20:05', '1969-07-20T21:10')).toBe('20:05 – 21:10, 20 Jul 1969');
    expect(short('1944-06-03', '1944-06-20', 'month')).toBe('Jun 1944');
    expect(short('1944-06-03', '1944-06-03', 'day')).toBe('3 Jun 1944');
  });

  it('can leave out what goes without saying', () => {
    expect(short('1969-07-16', '1969-07-24', undefined, true)).toBe('16 – 24 Jul');
    expect(short('1969-03', '1969-11', undefined, true)).toBe('Mar – Nov');
    expect(short('1969-07-20T20:05', '1969-07-20T21:10', undefined, true)).toBe('20:05 – 21:10');
  });
});

describe('axis marks', () => {
  const labels = (start: string, end: string, gap: number, calendar = real) =>
    calendar
      .ticks(calendar.parse(start).start, calendar.parse(end).start, gap)
      .map((tick) => tick.label);

  it('uses round years across the BC and AD boundary', () => {
    expect(labels('1000 BC', '1000', 365 * DAY * 450)).toEqual([
      '1000 BC',
      '500 BC',
      'AD 1',
      'AD 500',
      '1000',
    ]);
  });

  it('names months, days and times as the view gets shorter', () => {
    expect(labels('1944-05', '1945-02', 28 * DAY)).toContain('Jun');
    expect(labels('1944-12-30', '1945-01-03', DAY)).toEqual([
      '30 Dec',
      '31 Dec',
      '1945',
      '2 Jan',
      '3 Jan',
    ]);
    expect(labels('1969-07-20', '1969-07-21', 6 * 3600)).toEqual([
      '20 Jul',
      '06:00',
      '12:00',
      '18:00',
      '21 Jul',
    ]);
  });

  it('keeps marks in order and apart at every zoom level', () => {
    const { calendar } = custom(ages);
    for (const [cal, from, to] of [
      [real, real.parse('3000 BC').start, real.parse('2026').start],
      [calendar!, 0, calendar!.parse('500 TA').start],
    ] as const) {
      const middle = (from + to) / 2;
      for (let span = to - from; span > 10; span /= 3) {
        const gap = span / 8;
        const ticks = cal.ticks(middle - span / 2, middle + span / 2, gap);
        expect(ticks.length).toBeLessThan(20);
        for (let i = 1; i < ticks.length; i++) {
          const distance = ticks[i]!.time - ticks[i - 1]!.time;
          expect(distance).toBeGreaterThan(gap * 0.5);
        }
      }
    }
  });
});
