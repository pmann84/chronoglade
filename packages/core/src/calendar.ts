/**
 * Calendars turn written dates such as "1944-06-06" or "3019-03-25 TA" into
 * instants, and instants back into labels.
 *
 * An instant is a number of seconds on a single line that every event sits on.
 * Zero is the start of the first epoch that counts forwards: 1 January AD 1 in
 * the real-world calendar.
 */

export interface MonthDefinition {
  name: string;
  /** Short name for tight spaces. Defaults to the full name. */
  short?: string;
  days: number;
  /**
   * A day or group of days that belongs to no month, such as Mid-year's Day.
   * It is written with its `id` instead of a month number.
   */
  intercalary?: boolean;
  /** How the period is written in dates, such as "yule" in "3019-yule". */
  id?: string;
}

export interface EpochDefinition {
  /** Written after the year in dates, such as "TA" in "3019 TA". */
  id: string;
  name?: string;
  /** How many years it lasts. Every epoch needs this except the first (if it counts down) and the last. */
  years?: number;
  /** Counts down towards the next epoch, as BC does. Only the first epoch can do this. */
  countsDown?: boolean;
  /** The number of the year next to the start (or to the boundary, when counting down). Defaults to 1. */
  firstYear?: number;
  /** Gives this epoch a different year length, and no months. */
  daysPerYear?: number;
}

export interface CalendarDefinition {
  name?: string;
  hoursPerDay?: number;
  minutesPerHour?: number;
  months?: MonthDefinition[];
  /** The year length for a calendar without months. */
  daysPerYear?: number;
  epochs: EpochDefinition[];
}

export type Precision = 'year' | 'month' | 'day' | 'minute' | 'second';

/** A written date covers a stretch of time: "1944" is the whole year. */
export interface ParsedDate {
  start: number;
  end: number;
  precision: Precision;
}

export interface Tick {
  time: number;
  label: string;
  /** Marks the start of a larger unit, such as a new year among months. */
  major: boolean;
}

export interface Calendar {
  readonly name: string;
  parse(text: string): ParsedDate;
  format(time: number, precision: Precision): string;
  /**
   * Describes a stretch of time, only as precisely as its length needs, and no
   * more precisely than `finest`.
   */
  formatRange(start: number, end: number, finest?: Precision): string;
  /** The same in fewer letters, and less precisely. `bare` leaves out the year, or the day. */
  formatShort(start: number, end: number, finest?: Precision, bare?: boolean): string;
  /** True when both are in the same year. */
  sameYear(a: number, b: number): boolean;
  /** Marks for the axis, at least `minGap` seconds apart. */
  ticks(start: number, end: number, minGap: number): Tick[];
}

export class DateError extends Error {
  override name = 'DateError';
}

interface Month {
  name: string;
  short: string;
  days: number;
  /** The month number used in written dates, or null for days outside the months. */
  number: number | null;
  id: string;
}

interface Epoch {
  id: string;
  aliases: string[];
  start: number;
  end: number;
  /** Where year index 0 starts. */
  base: number;
  countsDown: boolean;
  firstYear: number;
  years: YearRules;
  label(year: number): string;
}

/** Year arithmetic, in days from the start of year index 0. Indexes may be negative. */
interface YearRules {
  averageDays: number;
  startDay(index: number): number;
  indexAt(day: number): number;
  months(index: number): readonly Month[];
}

const MINUTE = 60;
/** From the coarsest to the finest. */
export const PRECISIONS: readonly Precision[] = ['year', 'month', 'day', 'minute', 'second'];

function fixedYears(days: number, months: readonly Month[]): YearRules {
  return {
    averageDays: days,
    startDay: (index) => index * days,
    indexAt: (day) => Math.floor(day / days),
    months: () => months,
  };
}

const GREGORIAN_MONTHS: [string, number][] = [
  ['January', 31],
  ['February', 28],
  ['March', 31],
  ['April', 30],
  ['May', 31],
  ['June', 30],
  ['July', 31],
  ['August', 31],
  ['September', 30],
  ['October', 31],
  ['November', 30],
  ['December', 31],
];

function gregorianYears(): YearRules {
  const build = (leap: boolean): Month[] =>
    GREGORIAN_MONTHS.map(([name, days], i) => ({
      name,
      short: name.slice(0, 3),
      days: leap && i === 1 ? 29 : days,
      number: i + 1,
      id: name.toLowerCase(),
    }));
  const common = build(false);
  const leap = build(true);
  // Index 0 is AD 1, so index -1 is 1 BC, which is a leap year.
  const startDay = (index: number) =>
    index * 365 + Math.floor(index / 4) - Math.floor(index / 100) + Math.floor(index / 400);
  return {
    averageDays: 365.2425,
    startDay,
    indexAt(day) {
      let index = Math.floor(day / 365.2425);
      while (startDay(index) > day) index--;
      while (startDay(index + 1) <= day) index++;
      return index;
    },
    months: (index) => (startDay(index + 1) - startDay(index) === 366 ? leap : common),
  };
}

const DATE_BODY =
  /^(\d+)(?:-([\p{L}\d_]+)(?:-(\d+))?)?(?:[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?Z?)?$/u;

class EpochCalendar implements Calendar {
  constructor(
    readonly name: string,
    private readonly epochs: readonly Epoch[],
    private readonly defaultEpoch: Epoch | null,
    private readonly hoursPerDay: number,
    private readonly minutesPerHour: number,
  ) {}

  private get hour() {
    return this.minutesPerHour * MINUTE;
  }

  private get day() {
    return this.hoursPerDay * this.hour;
  }

  parse(text: string): ParsedDate {
    const { epoch, body } = this.splitEpoch(text.trim());
    const match = DATE_BODY.exec(body);
    if (!match) {
      if (/^[-−]\d/.test(body)) {
        const first = this.epochs[0]!;
        const hint = first.countsDown ? ` Write "${body.slice(1)} ${first.id}" instead.` : '';
        throw new DateError(`"${text}" has a negative year.${hint}`);
      }
      throw new DateError(
        `"${text}" is not a date. Write it as year, year-month, year-month-day or year-month-dayThh:mm.`,
      );
    }
    const [, yearText, monthText, dayText, hourText, minuteText, secondText] = match;
    const year = Number(yearText);
    const index = this.yearIndex(epoch, year);
    const yearStart = this.yearStart(epoch, index);
    const yearEnd = this.yearStart(epoch, index + 1);
    if (yearStart < epoch.start || yearStart >= epoch.end) {
      throw new DateError(`"${text}" is outside ${epoch.id}, which has no year ${year}.`);
    }
    if (monthText === undefined) {
      if (hourText !== undefined) throw new DateError(`"${text}" has a time but no day.`);
      return { start: yearStart, end: yearEnd, precision: 'year' };
    }

    const months = epoch.years.months(index);
    let offset = 0;
    let month: Month | undefined;
    for (const candidate of months) {
      if (/^\d+$/.test(monthText)) {
        if (candidate.number === Number(monthText)) month = candidate;
      } else if (matches(monthText, [candidate.id, candidate.name, candidate.short])) {
        month = candidate;
      }
      if (month) break;
      offset += candidate.days;
    }
    if (!month) {
      throw new DateError(
        months.length === 0
          ? `"${text}" has a month, but years in ${epoch.id} have no months.`
          : `"${text}" has no month "${monthText}" in this calendar.`,
      );
    }
    const monthStart = yearStart + offset * this.day;
    if (dayText === undefined) {
      if (hourText !== undefined) throw new DateError(`"${text}" has a time but no day.`);
      return { start: monthStart, end: monthStart + month.days * this.day, precision: 'month' };
    }

    const dayNumber = Number(dayText);
    if (dayNumber < 1 || dayNumber > month.days) {
      throw new DateError(`"${text}" has no day ${dayNumber}: ${month.name} has ${month.days}.`);
    }
    const dayStart = monthStart + (dayNumber - 1) * this.day;
    if (hourText === undefined) {
      return { start: dayStart, end: dayStart + this.day, precision: 'day' };
    }

    const [h, m, s] = [Number(hourText), Number(minuteText), Number(secondText ?? 0)];
    if (h >= this.hoursPerDay || m >= this.minutesPerHour || s >= 60) {
      throw new DateError(`"${text}" has a time that doesn't exist.`);
    }
    const start = dayStart + h * this.hour + m * MINUTE + s;
    return secondText === undefined
      ? { start, end: start + MINUTE, precision: 'minute' }
      : { start, end: start + 1, precision: 'second' };
  }

  format(time: number, precision: Precision): string {
    const p = this.locate(time);
    const year = p.epoch.label(p.year);
    if (precision === 'year') return year;
    let date: string;
    if (!p.month) {
      date = `Day ${p.dayOfYear}, ${year}`;
    } else if (precision === 'month' || (p.month.number === null && p.month.days === 1)) {
      date = `${p.month.name} ${year}`;
    } else {
      date = `${p.dayOfMonth} ${p.month.name} ${year}`;
    }
    if (precision === 'month' || precision === 'day') return date;
    return `${date}, ${this.clock(p.secondOfDay, precision === 'second')}`;
  }

  formatRange(start: number, end: number, finest: Precision = 'second'): string {
    const span = end - start;
    let precision: Precision = 'year';
    if (span < 5 * MINUTE) precision = 'second';
    else if (span < 3 * this.day) precision = 'minute';
    else if (span < 120 * this.day) precision = 'day';
    else if (span < 1500 * this.day) precision = 'month';
    if (PRECISIONS.indexOf(finest) < PRECISIONS.indexOf(precision)) precision = finest;

    // The view can reach past the start of the calendar, where there are no dates.
    const from = Math.max(start, this.epochs[0]!.start);
    const a = this.format(from, precision);
    const b = this.format(end, precision);
    if (a === b) return a;
    const [p, q] = [this.locate(from), this.locate(end)];
    if (p.epoch !== q.epoch || p.year !== q.year || !p.month || !q.month) return `${a} – ${b}`;
    // Within a year or a day, say the part they share only once.
    if (precision === 'month' || precision === 'day') {
      const suffix = ` ${p.epoch.label(p.year)}`;
      return `${a.slice(0, -suffix.length)} – ${b}`;
    }
    const sameDay = p.month === q.month && p.dayOfMonth === q.dayOfMonth;
    return sameDay ? `${a} – ${this.clock(q.secondOfDay, precision === 'second')}` : `${a} – ${b}`;
  }

  sameYear(a: number, b: number): boolean {
    const [p, q] = [this.locate(a), this.locate(b)];
    return p.epoch === q.epoch && p.year === q.year;
  }

  formatShort(start: number, end: number, finest: Precision = 'second', bare = false): string {
    // It can reach past the start of the calendar, where there are no dates.
    const from = Math.max(start, this.epochs[0]!.start);
    const [p, q] = [this.locate(from), this.locate(end)];
    const [a, b] = [p.epoch.label(p.year), q.epoch.label(q.year)];
    // Some days are between two months, and have a name of their own.
    const inMonths = [p, q].every(({ month }) => month && month.number !== null);
    if (end - from > 730 * this.day || finest === 'year' || !inMonths) {
      return a === b ? a : `${a} – ${b}`;
    }
    const [m, n] = [p.month!, q.month!].map((month) => month.short || month.name);
    const year = bare ? '' : ` ${b}`;
    if (end - from > 90 * this.day || finest === 'month') {
      if (a !== b) return `${m} ${a} – ${n} ${b}`;
      return (m === n ? n! : `${m} – ${n}`) + year;
    }
    const day = `${q.dayOfMonth} ${n}${year}`;
    if (a !== b) return `${p.dayOfMonth} ${m} ${a} – ${day}`;
    if (m !== n) return `${p.dayOfMonth} ${m} – ${day}`;
    if (p.dayOfMonth !== q.dayOfMonth) return `${p.dayOfMonth} – ${day}`;
    if (finest === 'day') return day;
    const [t, u] = [p, q].map(({ secondOfDay }) => this.clock(secondOfDay, false));
    const times = t === u ? t! : `${t} – ${u}`;
    return bare ? times : `${times}, ${day}`;
  }

  ticks(start: number, end: number, minGap: number): Tick[] {
    const ticks: Tick[] = [];
    for (const epoch of this.epochs) {
      const from = Math.max(start, epoch.start);
      const to = Math.min(end, epoch.end);
      if (from < to || (from === to && from === epoch.start)) {
        this.epochTicks(epoch, from, to, minGap, ticks);
      }
    }
    // Marks can crowd where units of different lengths meet. The major one stays, or the first.
    const kept: Tick[] = [];
    for (const tick of ticks) {
      const last = kept[kept.length - 1];
      if (last && tick.time - last.time < minGap * 0.7) {
        if (last.major || !tick.major) continue;
        kept.pop();
      }
      kept.push(tick);
    }
    return kept;
  }

  private epochTicks(epoch: Epoch, from: number, to: number, minGap: number, out: Tick[]) {
    const add = (time: number, label: string, major: boolean) => {
      if (time >= from && time <= to && time < epoch.end) out.push({ time, label, major });
    };
    const firstIndex = this.indexAt(epoch, from);
    const lastIndex = this.indexAt(epoch, Math.min(to, epoch.end - 1));
    const hasMonths = epoch.years.months(firstIndex).length > 0;
    const yearLength = epoch.years.averageDays * this.day;
    const monthLength = yearLength / 12;

    const clockStep = this.clockStep(minGap);
    const dayStep = hasMonths
      ? [1, 5, 10].find((n) => n * this.day >= minGap)
      : [1, 10, 50, 100].find((n) => n * this.day >= minGap && n * 3 <= epoch.years.averageDays);
    const monthStep = hasMonths ? [1, 3, 6].find((n) => n * monthLength >= minGap) : undefined;

    if (clockStep === null && dayStep === undefined && monthStep === undefined) {
      const step = roundStep(minGap / yearLength);
      const first = this.yearNumber(epoch, firstIndex);
      const last = this.yearNumber(epoch, lastIndex);
      if (!epoch.countsDown && Number.isFinite(epoch.start)) {
        add(epoch.start, epoch.label(epoch.firstYear), true);
      }
      const [low, high] = first < last ? [first, last] : [last, first];
      const years: number[] = [];
      for (let y = Math.ceil(low / step) * step; y <= high; y += step) years.push(y);
      if (epoch.countsDown) years.reverse();
      for (const year of years) {
        if (year < epoch.firstYear || (year === epoch.firstYear && !epoch.countsDown)) continue;
        add(this.yearStart(epoch, this.yearIndex(epoch, year)), epoch.label(year), false);
      }
      return;
    }

    for (let index = firstIndex; index <= lastIndex; index++) {
      const yearStart = this.yearStart(epoch, index);
      const yearLabel = epoch.label(this.yearNumber(epoch, index));
      const months = epoch.years.months(index);
      const units: Month[] = hasMonths
        ? [...months]
        : [{ name: '', short: '', id: '', number: null, days: epoch.years.averageDays }];
      let unitStart = yearStart;
      units.forEach((month, m) => {
        const thisStart = unitStart;
        const unitEnd = thisStart + month.days * this.day;
        unitStart = unitEnd;
        if (unitEnd < from || thisStart > to) return;
        if (clockStep === null && dayStep === undefined) {
          if (m === 0) add(thisStart, yearLabel, true);
          else if (month.number !== null && (month.number - 1) % (monthStep ?? 1) === 0) {
            add(thisStart, month.short, false);
          }
          return;
        }
        const step = clockStep === null ? dayStep! : 1;
        const firstDay = Math.max(0, Math.floor((from - thisStart) / this.day / step) * step);
        for (let d = firstDay; d < month.days; d += step) {
          const dayStart = thisStart + d * this.day;
          if (dayStart > to) break;
          let label = hasMonths ? `${d + 1} ${month.short}` : `Day ${d + 1}`;
          if (month.number === null && month.days === 1 && hasMonths) label = month.short;
          if (d === 0 && m === 0) label = yearLabel;
          else if (d === 0 && clockStep === null) label = month.short || label;
          add(dayStart, label, clockStep !== null || d === 0);
          if (clockStep === null) continue;
          const firstMark = Math.max(1, Math.floor((from - dayStart) / clockStep));
          for (let n = firstMark; n * clockStep < this.day; n++) {
            const time = dayStart + n * clockStep;
            if (time > to) break;
            add(time, this.clock(n * clockStep, clockStep < MINUTE), false);
          }
        }
      });
    }
  }

  /** The smallest step below a day that keeps marks `minGap` apart, or null. */
  private clockStep(minGap: number): number | null {
    const steps = [
      ...[1, 5, 15, 30],
      ...[1, 5, 15, 30].filter((n) => this.minutesPerHour % n === 0).map((n) => n * MINUTE),
      ...[1, 3, 6, 12].filter((n) => this.hoursPerDay % n === 0).map((n) => n * this.hour),
    ];
    return steps.find((step) => step >= minGap && step < this.day) ?? null;
  }

  private clock(second: number, withSeconds: boolean): string {
    const two = (n: number) => String(n).padStart(2, '0');
    const h = Math.floor(second / this.hour);
    const m = Math.floor((second % this.hour) / MINUTE);
    return `${two(h)}:${two(m)}${withSeconds ? `:${two(Math.floor(second % MINUTE))}` : ''}`;
  }

  private splitEpoch(text: string): { epoch: Epoch; body: string } {
    const before = /^(\p{L}[\p{L}.]*)\s+(.+)$/u.exec(text);
    const after = /^(.*\S)\s+(\p{L}[\p{L}.]*)$/u.exec(text);
    const word = before?.[1] ?? after?.[2];
    if (word !== undefined) {
      const epoch = this.epochs.find((e) => matches(word, [e.id, ...e.aliases]));
      if (!epoch) {
        const known = this.epochs.map((e) => e.id).join(', ');
        throw new DateError(`"${text}" uses "${word}", but this calendar has ${known}.`);
      }
      return { epoch, body: (before?.[2] ?? after?.[1])! };
    }
    if (this.defaultEpoch) return { epoch: this.defaultEpoch, body: text };
    const known = this.epochs.map((e) => e.id).join(', ');
    throw new DateError(`"${text}" needs one of ${known} after the year.`);
  }

  private yearIndex(epoch: Epoch, year: number): number {
    return epoch.countsDown ? -(year - epoch.firstYear + 1) : year - epoch.firstYear;
  }

  private yearNumber(epoch: Epoch, index: number): number {
    return epoch.countsDown ? epoch.firstYear - 1 - index : epoch.firstYear + index;
  }

  private yearStart(epoch: Epoch, index: number): number {
    return epoch.base + epoch.years.startDay(index) * this.day;
  }

  private indexAt(epoch: Epoch, time: number): number {
    return epoch.years.indexAt(Math.floor((time - epoch.base) / this.day));
  }

  private locate(time: number) {
    // Zooming leaves tiny rounding errors, which must not turn midnight into 23:59.
    const t = Math.floor(time + 1e-3);
    const epoch = this.epochs.find((e) => t < e.end) ?? this.epochs[this.epochs.length - 1]!;
    const dayNumber = Math.floor((t - epoch.base) / this.day);
    const index = epoch.years.indexAt(dayNumber);
    const dayOfYear = dayNumber - epoch.years.startDay(index);
    let dayOfMonth = dayOfYear;
    let month: Month | undefined;
    for (const candidate of epoch.years.months(index)) {
      month = candidate;
      if (dayOfMonth < candidate.days) break;
      dayOfMonth -= candidate.days;
    }
    return {
      epoch,
      year: this.yearNumber(epoch, index),
      month,
      dayOfMonth: dayOfMonth + 1,
      dayOfYear: dayOfYear + 1,
      secondOfDay: t - epoch.base - dayNumber * this.day,
    };
  }
}

function matches(word: string, names: readonly string[]): boolean {
  const lower = word.toLowerCase();
  return names.some((name) => name.toLowerCase() === lower);
}

/** Rounds up to 1, 2 or 5 times a power of ten, and never below 1. */
function roundStep(value: number): number {
  if (value <= 1) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((n) => n * power >= value * (1 - 1e-9)) ?? 10;
  return step * power;
}

export function realWorldCalendar(): Calendar {
  const years = gregorianYears();
  const shared = { base: 0, firstYear: 1, years };
  const bc: Epoch = {
    ...shared,
    id: 'BC',
    aliases: ['BCE'],
    start: -Infinity,
    end: 0,
    countsDown: true,
    label: (year) => `${year} BC`,
  };
  const ad: Epoch = {
    ...shared,
    id: 'AD',
    aliases: ['CE'],
    start: 0,
    end: Infinity,
    countsDown: false,
    label: (year) => (year < 1000 ? `AD ${year}` : String(year)),
  };
  return new EpochCalendar('Gregorian', [bc, ad], ad, 24, 60);
}

export interface CalendarProblem {
  path: string;
  message: string;
}

/** Builds a calendar from its definition. Problems are added to `problems`, and then null is returned. */
export function customCalendar(
  definition: CalendarDefinition,
  problems: CalendarProblem[],
): Calendar | null {
  const before = problems.length;
  const problem = (path: string, message: string) => problems.push({ path, message });
  const whole = (value: unknown, path: string, min = 1): value is number => {
    if (Number.isInteger(value) && (value as number) >= min) return true;
    problem(path, `must be a whole number of ${min} or more.`);
    return false;
  };

  const hoursPerDay = definition.hoursPerDay ?? 24;
  const minutesPerHour = definition.minutesPerHour ?? 60;
  whole(hoursPerDay, 'hoursPerDay');
  whole(minutesPerHour, 'minutesPerHour');

  const months: Month[] = [];
  if (definition.months !== undefined && !Array.isArray(definition.months)) {
    problem('months', 'must be a list.');
  } else {
    let number = 0;
    (definition.months ?? []).forEach((month, i) => {
      if (typeof month?.name !== 'string' || !month.name) {
        problem(`months[${i}].name`, 'is required.');
        return;
      }
      whole(month.days, `months[${i}].days`);
      months.push({
        name: month.name,
        short: month.short ?? month.name,
        days: month.days,
        number: month.intercalary ? null : ++number,
        id: month.id ?? month.name,
      });
    });
  }
  if (months.length > 0 && definition.daysPerYear !== undefined) {
    problem('daysPerYear', "can't be set as well as months, which already give the year length.");
  }
  const yearDays = months.length
    ? months.reduce((sum, month) => sum + month.days, 0)
    : (definition.daysPerYear ?? 365);
  if (!months.length) whole(yearDays, 'daysPerYear');

  const list = definition.epochs;
  if (!Array.isArray(list) || list.length === 0) {
    problem('epochs', 'must list at least one epoch, such as { "id": "TA" }.');
    return null;
  }
  const day = hoursPerDay * minutesPerHour * MINUTE;
  const epochs: Epoch[] = [];
  let start = 0;
  list.forEach((entry, i) => {
    const path = `epochs[${i}]`;
    if (typeof entry?.id !== 'string' || !/^\p{L}[\p{L}.]*$/u.test(entry.id)) {
      problem(`${path}.id`, 'must be a single word made of letters, such as "TA".');
      return;
    }
    if (epochs.some((e) => matches(entry.id, [e.id]))) {
      problem(`${path}.id`, `repeats "${entry.id}".`);
    }
    const firstYear = entry.firstYear ?? 1;
    whole(firstYear, `${path}.firstYear`, 0);
    if (entry.daysPerYear !== undefined) whole(entry.daysPerYear, `${path}.daysPerYear`);
    const days = entry.daysPerYear ?? yearDays;
    const years = fixedYears(days, entry.daysPerYear === undefined ? months : []);
    const countsDown = entry.countsDown === true;
    if (countsDown && i > 0) problem(`${path}.countsDown`, 'only works on the first epoch.');
    const open = countsDown || i === list.length - 1;
    if (entry.years !== undefined) whole(entry.years, `${path}.years`);
    else if (!open) problem(`${path}.years`, 'is required, because another epoch follows.');
    const length = entry.years === undefined ? Infinity : entry.years * days * day;
    epochs.push({
      id: entry.id,
      aliases: entry.name ? [entry.name] : [],
      base: start,
      start: countsDown ? start - length : start,
      end: countsDown ? start : start + length,
      countsDown,
      firstYear,
      years,
      label: (year) => `${year} ${entry.id}`,
    });
    if (!countsDown) start += length;
  });
  if (problems.length > before) return null;

  return new EpochCalendar(
    definition.name ?? 'Custom',
    epochs,
    epochs.length === 1 ? epochs[0]! : null,
    hoursPerDay,
    minutesPerHour,
  );
}
